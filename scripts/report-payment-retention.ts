import postgres from 'postgres'

const date = new Date(process.argv[2] ?? Date.now())
if (!Number.isFinite(date.getTime())) throw new Error('Expected an ISO cutoff')
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
const cutoff = date.toISOString()
const db = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, connection: { TimeZone: 'UTC', statement_timeout: 30000 } })
try {
  const rows = await db.begin('read only', tx => tx`
    with paid as materialized (
      select distinct on (e.provider,e.subscription_id,coalesce(e.properties->>'invoice_id',e.transaction_id,e.provider_event_id))
        e.provider,e.subscription_id,e.product_id,e.account_id,e.occurred_at,e.event_name,
        case when e.provider='stripe' then 'stripe' else coalesce(e.properties->>'store','other') end as store
      from subscription_events e left join users u on u.id=e.account_id
      where e.environment='production' and e.amount>0 and e.subscription_id is not null
        and e.occurred_at<${cutoff}::timestamp and not coalesce(u.analytics_internal,false)
        and coalesce(u.email,'') not ilike '%@mogging.invalid'
        and ((e.provider='stripe' and
          (e.event_name='subscription_renewed' or (e.event_name='invoice_paid' and e.properties->>'billing_reason'='subscription_create')))
          or (e.provider='revenuecat' and e.event_name in ('subscription_started','trial_converted','subscription_renewed')))
      order by e.provider,e.subscription_id,coalesce(e.properties->>'invoice_id',e.transaction_id,e.provider_event_id),e.occurred_at,e.id
    ), numbered as materialized (
      select *,row_number() over(partition by provider,subscription_id order by occurred_at,event_name) as payment
      from paid
    ), started as (
      select *,
        case when product_id ~ '(^|[._])weekly([._]|$)' then interval '1 week'
          when product_id ~ '(^|[._])monthly([._]|$)' then interval '1 month'
          when product_id ~ '(^|[._])yearly([._]|$)' then interval '1 year' end as cadence
      from numbered n
      where payment=1 and (event_name in ('subscription_started','invoice_paid','trial_converted')
        or exists(select 1 from subscription_events trial
          where trial.provider=n.provider and trial.subscription_id=n.subscription_id and trial.environment='production'
            and trial.event_name='trial_started' and trial.occurred_at<=n.occurred_at))
    ), due as (
      select s.*,coalesce(experiment.id,native.id) as experiment_id,coalesce(experiment.arm,native.arm) as experiment_arm,m.payment as milestone,
        s.occurred_at + (m.payment-1)*s.cadence + case when s.cadence=interval '1 week' then interval '2 days' else interval '7 days' end as deadline,
        case when s.account_id is null then 'unknown'
          when exists(select 1 from analytics_events a where a.account_id=s.account_id and a.environment='production'
            and a.event_name='protocol_task_completed' and coalesce(a.properties->>'mode','self')='self'
            and a.occurred_at>=s.occurred_at and a.occurred_at<s.occurred_at+interval '24 hours') then 'completed'
          else 'unobserved' end as first_day_task
      from started s
      left join lateral (
        select a.properties->>'paywall_experiment_id' as id,a.properties->>'paywall_experiment_arm' as arm
        from subscription_events c join analytics_events a on a.session_id=c.properties->>'checkout_session_id'
          and a.event_name='checkout_completed' and a.source='stripe_verified' and a.environment='production'
        where s.provider='stripe' and c.provider=s.provider and c.subscription_id=s.subscription_id
          and c.event_name='checkout_confirmed' and c.environment='production'
          and c.occurred_at between s.occurred_at-interval '1 day' and s.occurred_at+interval '1 day'
          and c.occurred_at<${cutoff}::timestamp and a.occurred_at<${cutoff}::timestamp
          and a.properties->>'paywall_experiment_id' is not null
          and a.properties->>'paywall_experiment_arm' in ('control','treatment')
        order by abs(extract(epoch from (c.occurred_at-s.occurred_at))),a.occurred_at,a.event_id
        limit 1
      ) experiment on true
      left join lateral (
        select a.properties->>'experiment_id' as id, a.properties->>'variant' as arm
        from analytics_events a
        where experiment.id is null and a.environment='production' and a.event_name='paywall_viewed'
          and a.properties->>'experiment_id'='native_report_protocol_v1' and a.properties->>'variant' in ('control','treatment')
          and a.occurred_at between s.occurred_at-interval '24 hours' and s.occurred_at
          and (a.account_id=s.account_id or (a.account_id is null and exists (
            select 1 from analytics_events linked where linked.account_id=s.account_id
              and linked.mobile_install_id=a.mobile_install_id and linked.platform=a.platform
              and linked.environment='production' and linked.event_name='identity_linked'
              and linked.occurred_at>=a.occurred_at and linked.occurred_at<least(${cutoff}::timestamp,s.occurred_at+interval '1 hour')
          )))
          and ((s.store='APP_STORE' and a.platform='ios')
            or (a.platform='android' and (s.store in ('PLAY_STORE','GOOGLE_PLAY') or (s.provider='stripe' and exists (
              select 1 from subscription_events c where c.provider=s.provider and c.subscription_id=s.subscription_id
                and c.environment='production' and c.event_name='checkout_confirmed'
                and c.properties->>'surface'='android_direct_paywall'
                and c.occurred_at between s.occurred_at-interval '1 day' and s.occurred_at+interval '1 day'
                and c.occurred_at<${cutoff}::timestamp
            )))))
        order by a.occurred_at,a.event_id
        limit 1
      ) native on true
      cross join (values (2),(3),(5)) m(payment)
      where s.cadence is not null and s.occurred_at>=${cutoff}::timestamp-interval '18 months'
    ), outcomes as (
      select d.*,n.occurred_at<=d.deadline as reached
      from due d left join numbered n on n.provider=d.provider and n.subscription_id=d.subscription_id and n.payment=d.milestone
      where d.deadline<=${cutoff}::timestamp
    )
    select to_char(occurred_at,'YYYY-MM') as first_paid_month,store,product_id,milestone,
      coalesce(first_day_task,'all') as first_day_task,experiment_id,experiment_arm,count(*)::int as mature,
      count(*) filter(where reached)::int as reached,
      round(100.0*count(*) filter(where reached)/count(*),1)::float as rate_pct
    from outcomes
    group by 1,2,3,4,grouping sets ((first_day_task),(experiment_id,experiment_arm),())
    having grouping(experiment_id)=1 or experiment_id is not null
    order by 1 desc,2,3,4,5,6,7
  `)
  console.log(JSON.stringify({ cutoff, rows }, null, 2))
} finally {
  await db.end()
}

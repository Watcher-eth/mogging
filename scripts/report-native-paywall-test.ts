import postgres from 'postgres'

const date = new Date(process.argv[2] ?? Date.now())
if (!Number.isFinite(date.getTime())) throw new Error('Expected an ISO cutoff')
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
const cutoff = date.toISOString()
const db = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, connection: { TimeZone: 'UTC', statement_timeout: 30000 } })

try {
  const rows = await db.begin('read only', tx => tx`
    with exposed as materialized (
      select distinct on (a.platform,a.mobile_install_id)
        a.platform,a.mobile_install_id,a.session_id,a.occurred_at,a.properties->>'variant' as arm
      from analytics_events a left join users u on u.id=a.account_id
      where a.environment='production' and a.platform in ('ios','android') and a.event_name='paywall_viewed'
        and a.properties->>'experiment_id'='native_report_protocol_v1' and a.properties->>'variant' in ('control','treatment')
        and a.mobile_install_id is not null and a.session_id is not null and not coalesce(u.analytics_internal,false)
        and a.occurred_at<${cutoff}::timestamp
      order by a.platform,a.mobile_install_id,a.occurred_at,a.event_id
    ), outcomes as (
      select e.*, activity.first_session_task,activity.purchase_activated,activity.returned_24h,activity.returned_days_1_to_7
      from exposed e cross join lateral (
        select bool_or(a.session_id=e.session_id and a.event_name='protocol_task_completed'
                and a.occurred_at<e.occurred_at+interval '24 hours') as first_session_task,
          bool_or(a.event_name='purchase_activated' and a.occurred_at<e.occurred_at+interval '24 hours') as purchase_activated,
          bool_or(a.event_name<>'purchase_activated' and a.session_id<>e.session_id
            and a.occurred_at<e.occurred_at+interval '24 hours') as returned_24h,
          bool_or(a.event_name<>'purchase_activated' and a.session_id<>e.session_id and a.occurred_at>=e.occurred_at+interval '24 hours') as returned_days_1_to_7
        from analytics_events a
        where a.mobile_install_id=e.mobile_install_id and a.platform=e.platform and a.environment='production'
          and a.occurred_at>=e.occurred_at and a.occurred_at<least(${cutoff}::timestamp,e.occurred_at+interval '8 days')
          and a.event_name in ('purchase_activated','protocol_task_completed','report_viewed','evaluation_completed','course_lesson_completed','progress_area_viewed')
          and coalesce(a.properties->>'mode','self')='self'
      ) activity
    )
    select platform,arm,count(*)::int as exposed,
      count(*) filter (where occurred_at+interval '24 hours'<=${cutoff}::timestamp)::int as mature_24h,
      count(*) filter (where occurred_at+interval '24 hours'<=${cutoff}::timestamp and first_session_task)::int as first_session_tasks,
      count(*) filter (where occurred_at+interval '24 hours'<=${cutoff}::timestamp and purchase_activated)::int as purchase_activated_24h,
      count(*) filter (where occurred_at+interval '24 hours'<=${cutoff}::timestamp and returned_24h)::int as returned_24h,
      count(*) filter (where occurred_at+interval '8 days'<=${cutoff}::timestamp)::int as mature_days_1_to_7,
      count(*) filter (where occurred_at+interval '8 days'<=${cutoff}::timestamp and returned_days_1_to_7)::int as returned_days_1_to_7
    from outcomes group by platform,arm order by platform,arm
  `)
  console.log(JSON.stringify({ cutoff, rows }, null, 2))
} finally {
  await db.end()
}

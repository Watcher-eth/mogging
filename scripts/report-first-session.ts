import postgres from 'postgres'

// Read-only. The optional UTC watermark makes a cohort comparison reproducible.
const date = new Date(process.argv[2] ?? Date.now())
if (!Number.isFinite(date.getTime())) throw new Error('Expected an ISO date')
const cutoff = date.toISOString()
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
const db = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, connection: { TimeZone: 'UTC', statement_timeout: 60_000 } })

try {
  const [report] = await db.begin('read only', async tx => {
    // The visitor join is over bounded event sets, with no index on browser ID.
    await tx`set local enable_nestloop = off`
    return tx`
    with activity as materialized (
      select e.event_id, e.session_id, e.platform, e.occurred_at, e.event_name, e.properties,
        case when e.platform = 'web' then e.anonymous_id else e.mobile_install_id end as visitor,
        case
          when e.event_name in ('app_first_open','onboarding_started') then 'entry'
          when e.event_name = 'page_viewed' and e.properties->>'path' ~ '^/([a-z]{2}(-[A-Za-z]{2})?/)?analysis/?$' then 'entry'
          when e.event_name = 'onboarding_step_viewed' then 'onboarding'
          when e.event_name in ('photo_selected','photo_validation_failed') then 'photo'
          when e.event_name in ('paywall_viewed','paywall_dismissed') then 'paywall'
          when e.event_name in ('checkout_started','purchase_started','purchase_cancelled','purchase_failed','purchase_activated') then 'purchase'
          when e.event_name in ('evaluation_started','evaluation_completed','evaluation_failed') then 'evaluation'
          when (e.event_name='screen_viewed' and e.properties->>'screen'='web_basic_report')
            or (e.event_name='report_exited' and e.properties->>'surface'='web_basic_report') then 'report_preview'
          when e.event_name in ('report_viewed','report_exited','category_viewed') then 'report'
          when e.event_name = 'protocol_viewed' then 'protocol'
          when e.event_name = 'protocol_next_step_viewed' then 'next_step'
          when e.event_name = 'protocol_task_opened' then 'task_opened'
          when e.event_name = 'protocol_task_completed' then 'task_completed'
        end as stage
      from analytics_events e left join users u on u.id=e.account_id
      where e.environment='production' and e.platform in ('web','ios','android')
        and coalesce(u.analytics_internal,false)=false
        and e.occurred_at>=${cutoff}::timestamptz-interval '56 days'
        and e.occurred_at<${cutoff}::timestamptz
        and e.event_name in (
          'app_first_open','onboarding_started','page_viewed','onboarding_step_viewed','photo_selected','photo_validation_failed',
          'paywall_viewed','paywall_dismissed','checkout_started','purchase_started','purchase_cancelled','purchase_failed','purchase_activated',
          'evaluation_started','evaluation_completed','evaluation_failed','report_viewed','report_exited','category_viewed','protocol_viewed',
          'protocol_next_step_viewed','protocol_task_opened','protocol_task_completed','page_exited','screen_exited','onboarding_step_exited',
          'first_session_feedback','purchase_cancel_feedback','session_started','app_opened','screen_viewed')
        and e.session_id is not null
        and coalesce(e.properties->>'mode','self')='self'
    ), entry as materialized (
      select distinct on (platform, visitor) platform, visitor, occurred_at as started, session_id,
        case when platform <> 'web' then platform
          else coalesce(properties->>'web_surface','web_unknown') end as cohort
      from activity
      where visitor is not null and (stage='entry' or (platform <> 'web' and stage='onboarding'))
      order by platform, visitor, occurred_at, event_id
    ), matured as (
      select * from entry
      where started>=${cutoff}::timestamptz-interval '28 days'
        and started<${cutoff}::timestamptz-interval '24 hours'
    ), events as materialized (
      select m.cohort,m.started,m.session_id as first_session,a.*
      from matured m join activity a using (platform,visitor)
      where a.occurred_at>=m.started and a.occurred_at<m.started+interval '24 hours'
        and (a.stage is not null or a.event_name in (
          'page_exited','screen_exited','onboarding_step_exited','first_session_feedback','purchase_cancel_feedback',
          'session_started','app_opened','page_viewed','screen_viewed'))
    ), people as (
      select cohort, visitor, first_session, started, max(occurred_at) filter(where session_id=first_session) last_session_event,
        bool_or(session_id<>first_session and event_name not in ('page_exited','screen_exited','onboarding_step_exited')) returned_within_24h,
        bool_or(event_name='report_viewed' and session_id=first_session) report,
        bool_or(event_name='protocol_viewed' and session_id=first_session) protocol,
        bool_or(event_name='protocol_next_step_viewed' and session_id=first_session) next_step,
        bool_or(event_name='protocol_task_opened' and session_id=first_session) task_opened,
        bool_or(event_name='protocol_task_completed' and session_id=first_session) task_completed,
        bool_or(event_name in ('page_exited','screen_exited') and properties->>'action' in ('hidden','pagehide','background')
          and session_id=first_session) observed_background
      from events group by cohort, visitor, first_session, started
    ), summary as (
      select cohort,count(*)::int entrants,count(*) filter(where returned_within_24h)::int returned_within_24h,
        count(*) filter(where report)::int report,count(*) filter(where protocol)::int protocol,
        count(*) filter(where next_step)::int next_step,count(*) filter(where task_opened)::int task_opened,
        count(*) filter(where task_completed)::int task_completed,
        count(*) filter(where observed_background)::int observed_background_in_first_session,
        round(percentile_cont(0.5) within group (order by extract(epoch from last_session_event-started))::numeric)::int median_observed_first_session_seconds
      from people group by cohort
    ), last_stage as (
      select distinct on (e.cohort,e.visitor) e.cohort, e.visitor,
        case when e.stage='onboarding' then coalesce(e.properties->>'step',e.stage)
          when e.stage='report' and e.event_name='category_viewed' then coalesce(e.properties->>'category',e.stage)
          else e.stage end as stage
      from events e
      where e.stage is not null and e.session_id=e.first_session
      order by e.cohort,e.visitor,e.occurred_at desc,e.event_id desc
    ), dropoff as (
      select d.cohort,d.stage,count(*)::int people
      from last_stage d join people p using (cohort,visitor)
      where not p.returned_within_24h
      group by d.cohort,d.stage
    ), feedback as (
      select cohort, event_name, coalesce(properties->>'reason_code',properties->>'feedback_reason') reason,
        count(distinct first_session)::int people
      from events where session_id=first_session and event_name in ('first_session_feedback','purchase_cancel_feedback')
        and coalesce(properties->>'reason_code',properties->>'feedback_reason') is not null
      group by 1,2,3
    )
    select coalesce((select json_agg(s order by cohort) from summary s),'[]'::json) as cohorts,
      coalesce((select json_agg(d order by cohort,people desc,stage) from dropoff d),'[]'::json) as last_stage_without_24h_return,
      coalesce((select json_agg(f order by cohort,people desc,reason) from feedback f),'[]'::json) as reported_barriers
    `
  })
  console.log(JSON.stringify({ cutoff, ...report }, null, 2))
} finally {
  await db.end()
}

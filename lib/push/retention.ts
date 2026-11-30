import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import type { PushMessage } from './delivery'
import type { ProtocolDay } from './schedule'

const DAY = 86_400_000

export function retentionRemindersEnabled() {
  return process.env.RETENTION_REMINDERS_ENABLED === 'true'
}
export type RetentionActivity = {
  userId: string
  firstScan: string | null
  lastScan: string | null
  lastTask: string | null
  scanAvailable: boolean
  sentEpisodes?: string[]
  sentDays?: string[]
}
type ReminderKind = 'weekly_scan' | 'protocol_resume' | 'first_report_next_step'
export type RetentionReminder = PushMessage & { kind: ReminderKind; day: string }

const messages: Record<ReminderKind, Pick<PushMessage, 'title' | 'body' | 'target'>> = {
  weekly_scan: { title: 'See what changed this week', body: 'Your free scan is ready. Add a new photo to compare with your last scan.', target: 'scan_reward' },
  protocol_resume: { title: 'Pick up with one small step', body: 'Open today’s Protocol and choose one task to get back into your routine.', target: 'protocol' },
  first_report_next_step: { title: 'Turn your report into a first step', body: 'Your Protocol is ready. Pick one task you can do today.', target: 'protocol' },
}

export function retentionReminder(day: string, now: Date, activity: RetentionActivity, plan: ProtocolDay[], hasProtocolAccess = false): RetentionReminder | null {
  const firstScan = activity.firstScan ? Date.parse(activity.firstScan) : NaN
  const lastScan = activity.lastScan ? Date.parse(activity.lastScan) : NaN
  const lastTask = activity.lastTask ? Date.parse(activity.lastTask) : NaN
  const sinceScan = (now.getTime() - lastScan) / DAY
  const sinceTask = (now.getTime() - lastTask) / DAY
  const sinceFirst = (now.getTime() - firstScan) / DAY
  const today = plan.find(item => item.date === day)
  const canResume = today ? today.tasks.some(task => !task.completed) : hasProtocolAccess
  const reminder = (kind: ReminderKind, anchor: number): RetentionReminder => ({
    ...messages[kind], kind, day, slot: `${day}:${anchor}`,
  })

  if (activity.sentDays?.includes(day)) return null
  const unsent = (kind: ReminderKind, anchor: number) => !activity.sentEpisodes?.includes(`${kind}:${anchor}`)

  if (activity.scanAvailable && sinceScan >= 7 && sinceScan < 14 && unsent('weekly_scan', lastScan)) return reminder('weekly_scan', lastScan)
  if (canResume && !activity.lastTask && sinceFirst >= 1 && sinceFirst < 3 && unsent('first_report_next_step', firstScan)) return reminder('first_report_next_step', firstScan)
  if (canResume && sinceTask >= 3 && sinceTask < 14 && unsent('protocol_resume', lastTask)) return reminder('protocol_resume', lastTask)
  return null
}

export function retentionVariant(userId: string) {
  return createHash('sha256').update(`retention-v1:${userId}`).digest().readUInt32BE(0) % 10 === 0 ? 'holdout' : 'reminder'
}

export function retentionId(userId: string, message: PushMessage) {
  const hex = createHash('sha256').update(JSON.stringify([userId, message.kind, message.slot.split(':').at(-1)])).digest('hex')
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`
}

export async function readRetentionActivity(ids: string[], now: Date) {
  if (!ids.length) return new Map<string, RetentionActivity>()
  const rows = await db.execute<RetentionActivity>(sql`
    select u.id as "userId", scan.first_scan as "firstScan", scan.last_scan as "lastScan",
      task."lastTask", history."sentEpisodes", history."sentDays", exists (
        select 1 from payment_entitlements p where p.user_id=u.id
          and coalesce(p.metadata->>'sandbox','false') <> 'true'
          and coalesce(p.subscription_status,'') not in ('refunded','disputed','revoked')
          and (p.product='mobile_lifetime' and p.subscription_status in ('active','trialing')
            or p.product in ('evaluation','evaluation_pack_3') and p.credit_balance>0 and p.source is distinct from 'web_basic_preview'
              and (p.credit_expires_at is null or p.credit_expires_at>${now.toISOString()}::timestamp)
              and (p.source is distinct from 'subscription_allowance' or exists (
                select 1 from payment_entitlements subscription where subscription.user_id=p.user_id
                  and subscription.subscription_status in ('active','trialing')
                  and subscription.current_period_end>${now.toISOString()}::timestamp
                  and coalesce(subscription.metadata->>'sandbox','false') <> 'true'
              )))
      ) and not exists (select 1 from scan_reservations pending
        where pending.user_id=u.id and pending.status='pending'
          and pending.created_at>${now.toISOString()}::timestamp - interval '1 hour') as "scanAvailable"
    from users u
    cross join lateral (
      select min(a.occurred_at) || 'Z' as first_scan,max(a.occurred_at) || 'Z' as last_scan
      from analytics_events a where a.account_id=u.id and a.environment='production'
        and a.event_name='evaluation_completed' and a.platform in ('ios','android','web','server')
        and coalesce(a.properties->>'mode','self')='self'
    ) scan
    cross join lateral (
      select max(last_done) || 'Z' as "lastTask" from (
        select max(a.occurred_at) as last_done from analytics_events a
        where a.account_id=u.id and a.environment='production' and a.event_name='protocol_task_completed'
          and coalesce(a.properties->>'mode','self')='self'
        union all
        select max(completed_at) as last_done from member_protocol_tasks where user_id=u.id and completed_at is not null
      ) completions
    ) task
    cross join lateral (
      select coalesce(array_agg(kind || ':' || split_part(slot,':',2)),array[]::text[]) as "sentEpisodes",
        coalesce(array_agg(split_part(slot,':',1)),array[]::text[]) as "sentDays"
      from push_deliveries where user_id=u.id and kind in ('weekly_scan','protocol_resume','first_report_next_step')
        and created_at>${now.toISOString()}::timestamptz - interval '15 days'
    ) history
    where u.id in (${sql.join(ids.map(id => sql`${id}`), sql`, `)}) and not u.analytics_internal
      and scan.last_scan is not null
      and exists (
        select 1 from photos p join analyses a on a.photo_id=p.id
        where p.user_id=u.id and p.photo_type='face' and a.status='complete'
          and coalesce(a.metrics->>'presentation', '') <> 'face-study'
      )
  `)
  return new Map(rows.map(row => [row.userId, row]))
}

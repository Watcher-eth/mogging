import { pushDeliveryDay } from './schedule'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import { db, schema } from '@/lib/db'
import { env } from '@/lib/env'
import { siteUrl } from '@/lib/seo'
import { recordServerEvent } from '@/lib/analytics/events'
import { claimRetentionDelivery } from './delivery'
import { readRetentionActivity, retentionId, retentionReminder, retentionVariant } from './retention'

function unsubscribeSignature(account: string) {
  return createHmac('sha256', env.NEXTAUTH_SECRET!).update('retention-email:' + account).digest('base64url')
}

export async function unsubscribeRetentionEmail(token: string) {
  const [account, signature, extra] = token.split('.')
  if (!env.NEXTAUTH_SECRET || !account || !signature || extra) return false
  const expected = unsubscribeSignature(account)
  if (expected.length !== signature.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return false
  const userId = Buffer.from(account, 'base64url').toString()
  await db.update(schema.memberReminderPreferences).set({ emailEnabled: false })
    .where(eq(schema.memberReminderPreferences.userId, userId))
  return true
}

export async function deliverRetentionEmail(now: Date, deadline: number) {
  let sent = 0
  let failed = 0
  if (!env.RESEND_API_KEY || !env.NEXTAUTH_SECRET) return { sent, failed }
  const rows = await db.execute<{ userId: string; email: string; timezone: string; pro: boolean }>(sql`
    select u.id as "userId",u.email,p.timezone,
      coalesce(m.active and m.checked_at>timezone('UTC',now())-interval '24 hours'
        and (m.expires_at is null or m.expires_at>timezone('UTC',now())),false)
      or exists (
        select 1 from payment_entitlements e where e.user_id=u.id
          and coalesce(e.metadata->>'sandbox','false') <> 'true'
          and e.subscription_status in ('active','trialing','complete')
          and (e.product::text='mobile_lifetime'
            or (e.product::text like 'mobile_subscription%' or e.product::text='web_pro_monthly')
              and e.current_period_end>timezone('UTC',now()))
      ) as pro
    from member_reminder_preferences p join users u on u.id=p.user_id left join navigation_memberships m on m.user_id=u.id
    where p.email_enabled and u.email_verified is not null and not u.analytics_internal
      and u.email !~* '\\.(local|invalid)$'
      and not exists(select 1 from push_devices d where d.user_id=u.id and d.session_expires_at>now() and d.environment<>'sandbox')
  `)
  const eligible = rows.flatMap(row => {
    const day = pushDeliveryDay(now, row.timezone)
    return day ? [{ ...row, day }] : []
  })
  const activities = await readRetentionActivity(eligible.map(row => row.userId), now)
  for (const row of eligible) {
    if (Date.now() >= deadline - 5000) break
    const activity = activities.get(row.userId)
    if (!activity) continue
    const reminder = retentionReminder(row.day, now, activity, [], row.pro)
    if (!reminder) continue
    const id = retentionId(row.userId, reminder)
    const variant = retentionVariant(row.userId)
    const properties = { push_id: id, variant, action: reminder.kind, destination: reminder.target }
    await recordServerEvent({ eventId: id, eventName: 'retention_reminder_eligible', accountId: row.userId, source: 'email', properties })
    if (variant === 'holdout') continue
    const preference = await db.query.memberReminderPreferences.findFirst({
      where: and(eq(schema.memberReminderPreferences.userId, row.userId), eq(schema.memberReminderPreferences.emailEnabled, true)),
      columns: { userId: true },
    })
    if (!preference || !await claimRetentionDelivery(row.userId, { ...reminder, retentionDay: row.day })) continue
    const account = Buffer.from(row.userId).toString('base64url')
    const unsubscribe = `${siteUrl}/api/user/retention-unsubscribe?token=${account}.${unsubscribeSignature(account)}`
    const target = new URL('/app/home', siteUrl)
    target.searchParams.set('tab', reminder.kind === 'weekly_scan' ? 'progress' : 'protocol')
    target.searchParams.set('reminder', id)
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(4500),
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `retention-${id}` },
        body: JSON.stringify({ from: env.PAYMENTS_EMAIL_FROM, to: [row.email], subject: reminder.title,
          text: `${reminder.body}\n\n${target.href}\n\nManage email reminders: ${siteUrl}/app/home?tab=evaluation#reminders`,
          headers: { 'List-Unsubscribe': `<${unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } }),
      })
      if (!response.ok) {
        await db.delete(schema.pushDeliveries).where(and(eq(schema.pushDeliveries.userId, row.userId),
          eq(schema.pushDeliveries.kind, reminder.kind), eq(schema.pushDeliveries.slot, reminder.slot)))
        failed++
        continue
      }
      sent++
      await recordServerEvent({ eventName: 'retention_reminder_sent', accountId: row.userId, source: 'email', properties })
    } catch {
      failed++
    }
  }
  return { sent, failed }
}

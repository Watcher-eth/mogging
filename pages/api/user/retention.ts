import { createHash } from 'node:crypto'
import type { NextApiRequest, NextApiResponse } from 'next'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { getRequestUserId } from '@/lib/auth/mobile-session'
import { db, schema } from '@/lib/db'
import { ApiError, handleApiError, json, methodNotAllowed } from '@/lib/api/http'
import { enforceRateLimit } from '@/lib/api/rateLimit'
import { normalizePushTimezone } from '@/lib/push/schedule'
import { readRetentionActivity, retentionRemindersEnabled, retentionVariant } from '@/lib/push/retention'

import { getEntitlementSummary } from '@/lib/payments/entitlements'
import { recordServerEvent } from '@/lib/analytics/events'

const day = 86_400_000
const input = z.object({ emailEnabled: z.boolean(), timezone: z.string().max(100).transform(normalizePushTimezone).pipe(z.string()) })

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  try {
    if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
    const userId = await getRequestUserId(req, res)
    if (!userId) throw new ApiError(401, 'Sign in to manage reminders')
    await enforceRateLimit(req, res, { key: 'member_reminders', limit: 60, windowMs: 60_000 })
    const table = schema.memberReminderPreferences
    const user = await db.query.users.findFirst({ where: eq(schema.users.id, userId), columns: { email: true, emailVerified: true } })
    const emailAvailable = retentionRemindersEnabled() && Boolean(user?.emailVerified && user.email && !/\.(local|invalid)$/i.test(user.email))
    if (req.method === 'POST') {
      const preferences = input.parse(req.body)
      if (preferences.emailEnabled && !emailAvailable) throw new ApiError(400, 'Verify your email before enabling reminders')
      await db.insert(table).values({ userId, ...preferences }).onConflictDoUpdate({ target: table.userId, set: preferences })
      return json(res, 200, { ok: true })
    }
    const [activities, preferences] = await Promise.all([
      readRetentionActivity([userId], new Date()),
      db.query.memberReminderPreferences.findFirst({ where: eq(table.userId, userId) }),
    ])
    const activity = activities.get(userId)
    const scanDue = Boolean(activity?.scanAvailable && activity.lastScan && Date.now() - Date.parse(activity.lastScan) >= 7 * day)
    const firstReport = req.query.entry === 'first_report'
    const canOfferFirstTask = firstReport && activity?.firstScan && activity.firstScan === activity.lastScan
      && !activity.lastTask && Date.now() - Date.parse(activity.firstScan) < day
    const experiment = process.env.WEB_RETENTION_ACTIONS_EXPERIMENT === '1'
    const subscription = experiment && canOfferFirstTask ? (await getEntitlementSummary({ userId })).subscription : null
    const action = firstReport
      ? subscription?.active && subscription.tier === 'pro' ? 'inline_first_protocol' : null
      : scanDue ? 'inline_scan_ready' : null
    const variant = experiment && action ? retentionVariant(userId) : null
    if (variant && action) {
      const key = createHash('sha256').update(`retention-inline:${action}:${userId}:${activity?.lastScan}`).digest('hex')
      const eventId = `${key.slice(0,8)}-${key.slice(8,12)}-5${key.slice(13,16)}-a${key.slice(17,20)}-${key.slice(20,32)}`
      const properties = { push_id: eventId, variant, action }
      await recordServerEvent({ eventId, eventName: 'retention_reminder_eligible', accountId: userId, source: 'web_inline', properties })
    }
    return json(res, 200, { emailAvailable, emailEnabled: preferences?.emailEnabled ?? false,
      scanDue: scanDue && (firstReport ? false : variant !== 'holdout'),
      firstProtocol: firstReport && action === 'inline_first_protocol' && variant === 'reminder' })
  } catch (error) { return handleApiError(error, res) }
}

import { createHash } from 'node:crypto'
import { and, eq, inArray } from 'drizzle-orm'
import type { NextApiRequest, NextApiResponse } from 'next'
import { recordServerEvent } from '@/lib/analytics/events'
import { ApiError, handleApiError, json, methodNotAllowed } from '@/lib/api/http'
import { enforceRateLimit } from '@/lib/api/rateLimit'
import { getRequestUserId } from '@/lib/auth/mobile-session'
import { db, schema } from '@/lib/db'

const experimentId = 'ios_exit_annual_trial_v1'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  res.setHeader('Cache-Control', 'private, no-store')
  const code = process.env.IOS_EXIT_TRIAL_CODE?.trim()
  const endsAt = Date.parse(process.env.IOS_EXIT_TRIAL_ENDS_AT ?? '')
  if (!code || !/^[A-Za-z0-9]{3,32}$/.test(code) || !Number.isFinite(endsAt) || Date.now() >= endsAt) {
    return json(res, 200, { arm: 'disabled' })
  }

  try {
    const accountId = await getRequestUserId(req, res)
    if (!accountId) throw new ApiError(401, 'Sign in to check your offer')
    await enforceRateLimit(req, res, { key: experimentId, identity: accountId, limit: 10, windowMs: 60_000 })
    const previousSubscription = await db.query.subscriptionEvents.findFirst({
      columns: { id: true },
      where: and(
        eq(schema.subscriptionEvents.accountId, accountId),
        eq(schema.subscriptionEvents.environment, 'production'),
        inArray(schema.subscriptionEvents.eventName, ['trial_started', 'subscription_started', 'trial_converted', 'subscription_renewed', 'subscription_reactivated']),
      ),
    })
    if (previousSubscription) return json(res, 200, { arm: 'disabled' })

    const key = createHash('sha256').update(`${experimentId}:${accountId}`).digest('hex')
    const arm = parseInt(key[0], 16) < 8 ? 'control' : 'treatment'
    const eventId = `${key.slice(0, 8)}-${key.slice(8, 12)}-4${key.slice(13, 16)}-8${key.slice(17, 20)}-${key.slice(20, 32)}`
    await recordServerEvent({
      eventId,
      eventName: 'onboarding_interaction',
      accountId,
      source: experimentId,
      properties: { action: 'experiment_entered', surface: 'onboarding_feedback_offer', experiment_id: experimentId, variant: arm },
    })
    if (arm === 'control') return json(res, 200, { arm })

    const params = new URLSearchParams({ ctx: 'offercodes', id: '6771414050', code })
    return json(res, 200, { arm, redemptionUrl: `https://apps.apple.com/redeem?${params}`, endsAt })
  } catch (error) {
    return handleApiError(error, res)
  }
}

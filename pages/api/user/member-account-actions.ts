import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { ApiError, handleApiError, json, methodNotAllowed, parseBody } from '@/lib/api/http'
import { getAuthSession } from '@/lib/auth/session'
import { cancelMemberSubscription, listMemberSubscriptions } from '@/lib/payments/member-billing'
import { deleteUserScanData } from '@/lib/users/service'

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('delete-scan-data'), confirmed: z.literal(true) }).strict(),
  z.object({
    action: z.literal('cancel-subscription'), confirmed: z.literal(true),
    subscriptionId: z.string().regex(/^sub_[a-zA-Z0-9]+$/).max(100),
  }).strict(),
])

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const userId = (await getAuthSession(req, res))?.user?.id
    if (!userId) throw new ApiError(401, 'Sign in to manage your settings.')
    if (req.method === 'GET') return json(res, 200, { subscriptions: await listMemberSubscriptions(userId) })
    if (req.headers['sec-fetch-site'] === 'cross-site' || req.headers['content-type']?.split(';')[0] !== 'application/json') {
      throw new ApiError(403, 'Submit this request from your account settings.')
    }
    const action = parseBody(actionSchema, req.body)
    if (action.action === 'cancel-subscription') {
      return json(res, 200, { subscription: await cancelMemberSubscription(userId, action.subscriptionId) })
    }
    await deleteUserScanData(userId)
    return json(res, 200, { deleted: true })
  } catch (error) {
    return handleApiError(error, res)
  }
}

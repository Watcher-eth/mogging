import type { NextApiRequest, NextApiResponse } from 'next'
import { ApiError, handleApiError, json, methodNotAllowed } from '@/lib/api/http'
import { getAuthSession } from '@/lib/auth/session'
import { getMemberFeature } from '@/lib/users/member-pages'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    const session = await getAuthSession(req, res)
    if (!session?.user?.id) throw new ApiError(401, 'Sign in to continue')
    const { protocol, progress, subscription } = await getMemberFeature(session.user.id, 'all')
    return json(res, 200, { protocol, progress, hasBasic: subscription.tier === 'basic' })
  } catch (error) { return handleApiError(error, res) }
}

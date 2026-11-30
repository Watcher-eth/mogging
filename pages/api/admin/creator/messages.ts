import type { NextApiRequest, NextApiResponse } from 'next'
import { requireCreatorAdmin } from '@/lib/admin/creator-auth'
import { ApiError, handleApiError, json, methodNotAllowed } from '@/lib/api/http'
import { getSubmissionInbox, submissionInboxOffset } from '@/lib/creator/submission-messages'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
    const { session } = await requireCreatorAdmin(req, res)
    if (!session.user.id) throw new ApiError(401, 'Authentication required')
    res.setHeader('Cache-Control', 'private, no-store')
    return json(res, 200, await getSubmissionInbox({ userId: session.user.id, role: 'team' }, submissionInboxOffset(req.query.offset)))
  } catch (error) {
    return handleApiError(error, res)
  }
}

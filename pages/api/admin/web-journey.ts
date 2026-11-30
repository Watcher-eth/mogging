import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { requireCreatorAdmin } from '@/lib/admin/creator-auth'
import { getWebJourneyDetail } from '@/lib/admin/web-journey-query'
import { handleApiError, json, methodNotAllowed } from '@/lib/api/http'
import { enforceAdminReportLimit } from '@/lib/admin/request-limit'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  try {
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
    const { email } = await requireCreatorAdmin(req, res)
    await enforceAdminReportLimit(email, res, 'web-journey')
    return json(res, 200, await getWebJourneyDetail(z.string().uuid().parse(req.query.flowId)))
  } catch (error) { return handleApiError(error, res) }
}

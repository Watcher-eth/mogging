import type { NextApiRequest, NextApiResponse } from 'next'
import { analyticsFilters } from '@/lib/admin/analytics'
import { getPurchaseAttempts } from '@/lib/admin/purchase-attempt-query'
import { requireCreatorAdmin } from '@/lib/admin/creator-auth'
import { ApiError, handleApiError, json, methodNotAllowed } from '@/lib/api/http'
import { enforceAdminReportLimit } from '@/lib/admin/request-limit'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control','private, no-store')
  try {
    if (req.method !== 'GET') return methodNotAllowed(res,['GET'])
    const { email } = await requireCreatorAdmin(req, res)
    await enforceAdminReportLimit(email, res, 'purchase-attempts')
    const filters = analyticsFilters.safeParse(req.query)
    if (!filters.success) throw new ApiError(400,'Choose a supported time range and platform')
    return json(res,200,await getPurchaseAttempts(filters.data))
  } catch (error) { return handleApiError(error,res) }
}

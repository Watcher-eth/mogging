import type { NextApiRequest, NextApiResponse } from 'next'
import { monitorBackend } from '@/lib/reliability/monitor'
import { createAnalyzeHandler } from '@/lib/analysis/handler'
import { analyzeAndSaveMobile, webAnalyzeSchema } from '@/lib/analysis-v2/production'
import { ApiError, handleApiError, json } from '@/lib/api/http'
import { enforceRateLimit } from '@/lib/api/rateLimit'
import { getRequestUserId } from '@/lib/auth/mobile-session'
import { readMobileEvaluation } from '@/lib/payments/entitlements'

export const config = { maxDuration: 120, api: { bodyParser: { sizeLimit: '12mb' } } }
const analyze = monitorBackend('mobile-analyze-v2', createAnalyzeHandler(analyzeAndSaveMobile, webAnalyzeSchema, 'mobile-v2:'))

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return analyze(req, res)
  res.setHeader('Cache-Control', 'private, no-store')
  try {
    const { requestId } = req.query
    if (typeof requestId !== 'string' || !/^[a-z0-9:_-]{1,200}$/i.test(requestId)) throw new ApiError(400, 'Invalid scan request ID')
    const userId = await getRequestUserId(req, res)
    if (!userId) throw new ApiError(401, 'Sign in to check your scan')
    await enforceRateLimit(req, res, { key: 'mobile-report-recovery', identity: userId, limit: 120, windowMs: 5 * 60_000 })
    const reservation = await readMobileEvaluation(userId, requestId)
    if (!reservation?.requestHash) throw new ApiError(404, 'Scan not found')
    if (reservation.status === 'pending') throw new ApiError(409, 'Your scan is still processing', 'evaluation_processing')
    return json(res, 200, reservation.result ?? { analysis: { status: 'failed' } })
  } catch (error) {
    return handleApiError(error, res)
  }
}

import type { NextApiRequest, NextApiResponse } from 'next'
import { z } from 'zod'
import { ApiError, handleApiError, json, methodNotAllowed, parseBody } from '@/lib/api/http'
import { getAuthSession } from '@/lib/auth/session'
import { previewSubmissionTikTokViews } from '@/lib/creator/service'
import { creatorTikTokAnalyticsEnabled } from '@/lib/creator/tiktok-permissions'
import { creatorPostPlatform, creatorPostUrlSchema } from '@/lib/creator/validation'
import { monitorBackend } from '@/lib/reliability/monitor'

const inputSchema = z.object({
  postUrl: creatorPostUrlSchema.refine(url => creatorPostPlatform(url) === 'tiktok', 'Enter a TikTok post URL'),
  socialAccountId: z.string().uuid().nullable().optional(),
})

async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
    const session = await getAuthSession(req, res)
    if (!session?.user?.id) throw new ApiError(401, 'Authentication required')
    if (!creatorTikTokAnalyticsEnabled()) throw new ApiError(404, 'Automatic TikTok verification is unavailable')
    res.setHeader('Cache-Control', 'private, no-store')
    return json(res, 200, await previewSubmissionTikTokViews(session.user.id, parseBody(inputSchema, req.body)))
  } catch (error) {
    return handleApiError(error, res)
  }
}

export default monitorBackend('creator/submission-tiktok-views', handler)

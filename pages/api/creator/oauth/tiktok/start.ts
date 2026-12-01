import { monitorBackend } from '@/lib/reliability/monitor'
import { z } from 'zod'
import { creatorPostPlatform, creatorPostUrlSchema } from '@/lib/creator/validation'
import type { NextApiRequest, NextApiResponse } from 'next'
import { ApiError, handleApiError, json, methodNotAllowed, parseBody } from '@/lib/api/http'
import { getAuthSession } from '@/lib/auth/session'
import { env } from '@/lib/env'
import { creatorTikTokAnalyticsEnabled, creatorTikTokScopes } from '@/lib/creator/tiktok-permissions'
import { createCreatorTikTokState, setCreatorTikTokStateCookie, getCreatorTikTokRedirectUri } from '@/lib/creator/tiktok-oauth'

const inputSchema = z.object({
  destination: z.enum(['setup', 'accounts', 'submission']).optional(),
  socialAccountId: z.string().uuid().nullish(),
  postUrl: creatorPostUrlSchema.optional(),
})

async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (!['GET', 'POST'].includes(req.method || '')) return methodNotAllowed(res, ['GET', 'POST'])
    const session = await getAuthSession(req, res)
    if (!session?.user?.id) throw new ApiError(401, 'Authentication required')
    res.setHeader('Cache-Control', 'no-store')
    // Enable only after approval is confirmed in TikTok's developer portal.
    const available = creatorTikTokAnalyticsEnabled() && Boolean(env.TIKTOK_CLIENT_KEY && env.TIKTOK_CLIENT_SECRET)
    if (req.method === 'GET') return json(res, 200, { available })
    if (!available) throw new ApiError(410, 'Automatic TikTok analytics is not available yet. Your connected handle and submissions still work.')
    const { destination, socialAccountId, postUrl } = parseBody(inputSchema, req.body ?? {})
    let reconnect: { handle: string; videoId: string } | undefined
    if (socialAccountId && postUrl && creatorPostPlatform(postUrl) === 'tiktok') {
      const { getCreatorProfile, verifyCreatorPublishedPost } = await import('@/lib/creator/service')
      const profile = await getCreatorProfile(session.user.id)
      if (!profile || profile.authStatus === 'suspended') throw new ApiError(403, 'Creator access required')
      const { socialAccount, postLink } = await verifyCreatorPublishedPost(profile.id, { socialAccountId, postUrl })
      if (socialAccount?.handle) reconnect = { handle: socialAccount.handle, videoId: postLink.key.slice(7) }
    }
    const state = createCreatorTikTokState(session.user.id, destination, reconnect)
    setCreatorTikTokStateCookie(res, state.cookieValue)
    const url = new URL('https://www.tiktok.com/v2/auth/authorize/')
    url.search = new URLSearchParams({ client_key: env.TIKTOK_CLIENT_KEY!, scope: creatorTikTokScopes(),
      response_type: 'code', redirect_uri: getCreatorTikTokRedirectUri(req), state: state.state }).toString()
    return json(res, 200, { url: url.toString() })
  } catch (error) {
    return handleApiError(error, res)
  }
}

export default monitorBackend('creator/oauth/tiktok/start',handler)

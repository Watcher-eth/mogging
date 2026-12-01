import { CREATOR_INVITER_COOKIE, readCreatorInviter } from '@/lib/creator/creator-referral-cookie'
import { getOrCreateCreatorProfile } from '@/lib/creator/service'
import { monitorBackend, setBackendOutcome } from '@/lib/reliability/monitor'
import { creatorTikTokAnalyticsEnabled, creatorTikTokFields } from '@/lib/creator/tiktok-permissions'
import { hasVideoScope, listTikTokPublicVideoLinks, queryTikTokVideos } from '@/lib/creator/tiktok-video-api'
import type { NextApiRequest, NextApiResponse } from 'next'
import { exchangeTikTokAuthorizationCode, getTikTokUserInfo } from '@/lib/auth/tiktok-api'
import { getAuthSession } from '@/lib/auth/session'
import { addCreatorTikTokOAuthAccount } from '@/lib/creator/service'
import {
  clearCreatorTikTokStateCookie,
  creatorTikTokPublishingHandle,
  type CreatorTikTokDestination,
  CREATOR_TIKTOK_STATE_COOKIE,
  getCreatorAccountsUrl,
  getCreatorTikTokRedirectUri,
  readCreatorTikTokState,
} from '@/lib/creator/tiktok-oauth'
import { env } from '@/lib/env'

const trackedProviderErrors = new Set(['invalid_client', 'invalid_request', 'invalid_scope', 'unauthorized_client', 'server_error', 'temporarily_unavailable'])

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end()
  let destination: CreatorTikTokDestination = 'accounts'
  let stage: 'session' | 'exchange' | 'profile' | 'videos' | 'save' = 'session'
  const redirect = (result: string, accountId?: string, diagnostic?: string) => {
    const failed = result === 'error' || result === 'not_configured'
    setBackendOutcome(res, {
      outcome: result === 'connected' ? 'ok' : failed ? 'failed' : 'rejected',
      code: `tiktok_creator_oauth_${diagnostic ?? (result === 'error' ? stage : result)}`,
      alert: false,
    })
    clearCreatorTikTokStateCookie(res)
    return res.redirect(302, getCreatorAccountsUrl(req, result, accountId, destination))
  }

  try {
    const session = await getAuthSession(req, res)
    if (!session?.user?.id) return redirect('auth_required')
    if (!creatorTikTokAnalyticsEnabled()) return redirect('not_configured')
    if (!env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET) return redirect('not_configured')

    const state = typeof req.query.state === 'string' ? req.query.state : ''
    const code = typeof req.query.code === 'string' ? req.query.code : ''
    const statePayload = readCreatorTikTokState(req.cookies[CREATOR_TIKTOK_STATE_COOKIE], state, session.user.id)
    if (statePayload?.destination) destination = statePayload.destination
    if (statePayload && typeof req.query.error === 'string') {
      if (req.query.error === 'access_denied') return redirect('cancelled')
      const diagnostic = trackedProviderErrors.has(req.query.error) ? req.query.error : 'other'
      return redirect('provider_denied', undefined, `provider_${diagnostic}`)
    }
    if (!code || !statePayload) {
      return redirect('invalid_state')
    }

    stage = 'exchange'
    const tokens = await exchangeTikTokAuthorizationCode({
      clientKey: env.TIKTOK_CLIENT_KEY,
      clientSecret: env.TIKTOK_CLIENT_SECRET,
      code,
      redirectUri: getCreatorTikTokRedirectUri(req),
    })
    if (!hasVideoScope(tokens.scope)) return redirect('video_permission_required')
    stage = 'profile'
    const profile = await getTikTokUserInfo(tokens.access_token, creatorTikTokFields(tokens.scope))
    const user = profile.data?.user
    if (!user) return redirect('error')
    const reconnect = statePayload.reconnect
    stage = 'videos'
    let username = user.username?.replace(/^@/, '').trim().toLowerCase() || null
    if (reconnect) {
      const [video] = await queryTikTokVideos(tokens.access_token, [reconnect.videoId])
      if (!video) return redirect('wrong_account')
      username ??= await creatorTikTokPublishingHandle(video)
      if (username !== reconnect.handle.toLowerCase()) return redirect('wrong_account')
    } else if (!username) {
      const videos = await listTikTokPublicVideoLinks(tokens.access_token)
      const handles = await Promise.all(videos.map(creatorTikTokPublishingHandle))
      username = handles.find(handle => handle !== null) ?? null
      if (!username) return redirect('public_post_required')
    }

    stage = 'save'
    const referralCode = readCreatorInviter(req.cookies[CREATOR_INVITER_COOKIE])
    if (referralCode) await getOrCreateCreatorProfile(session.user.id, referralCode)
    const account = await addCreatorTikTokOAuthAccount(session.user.id, {
      accessToken: tokens.access_token,
      expiresIn: tokens.expires_in,
      openId: user.open_id || tokens.open_id,
      refreshToken: tokens.refresh_token,
      scope: tokens.scope,
      tokenType: tokens.token_type,
      profile: { ...user, username },
    })
    return redirect('connected', account.id)
  } catch {
    return redirect('error')
  }
}

export default monitorBackend('creator/oauth/tiktok/callback',handler)

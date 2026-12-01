import { and, eq } from 'drizzle-orm'
import { db, schema } from '@/lib/db'
import { env } from '@/lib/env'
import { hasVideoScope, queryTikTokVideos, refreshTikTokVideoToken, TikTokVideoError, type TikTokVideo } from './tiktok-video-api'
import { ApiError } from '@/lib/api/http'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

export async function getTikTokVideoAccess(tx: Transaction, tokens: typeof schema.accounts.$inferSelect) {
  if (!tokens.access_token || !hasVideoScope(tokens.scope)) throw new TikTokVideoError('reconnect_required')
  if (tokens.expires_at && tokens.expires_at > Date.now() / 1000 + 120) return tokens.access_token
  if (!tokens.refresh_token || !env.TIKTOK_CLIENT_KEY || !env.TIKTOK_CLIENT_SECRET) throw new TikTokVideoError('reconnect_required')

  const refreshed = await refreshTikTokVideoToken(env.TIKTOK_CLIENT_KEY, env.TIKTOK_CLIENT_SECRET, tokens.refresh_token)
  if (refreshed.open_id !== tokens.providerAccountId || !hasVideoScope(refreshed.scope)) throw new TikTokVideoError('reconnect_required')
  await tx.update(schema.accounts).set({ access_token: refreshed.access_token, refresh_token: refreshed.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + refreshed.expires_in, scope: refreshed.scope.replaceAll(',', ' ') })
    .where(and(eq(schema.accounts.provider, 'tiktok-creator'), eq(schema.accounts.providerAccountId, tokens.providerAccountId), eq(schema.accounts.userId, tokens.userId)))
  return refreshed.access_token
}

export async function fetchSubmittedTikTokVideo(userId: string, account: Pick<typeof schema.creatorSocialAccounts.$inferSelect, 'connectionMethod' | 'providerAccountId'> | null | undefined, postKey: string) {
  if (account?.connectionMethod !== 'oauth' || !account.providerAccountId) {
    throw new ApiError(412, 'Connect the publishing TikTok account to verify views automatically.')
  }
  let videos: TikTokVideo[]
  try {
    const providerAccountId = account.providerAccountId
    const access = await db.transaction(async tx => {
      const [tokens] = await tx.select().from(schema.accounts).where(and(
        eq(schema.accounts.provider, 'tiktok-creator'), eq(schema.accounts.providerAccountId, providerAccountId),
        eq(schema.accounts.userId, userId),
      )).for('update')
      if (!tokens) throw new TikTokVideoError('reconnect_required')
      return getTikTokVideoAccess(tx, tokens)
    })
    videos = await queryTikTokVideos(access, [postKey.replace(/^tiktok:/, '')])
  } catch (error) {
    if (error instanceof TikTokVideoError && error.reason === 'reconnect_required') {
      throw new ApiError(412, 'Reconnect the publishing TikTok account and allow access to public videos.')
    }
    throw new ApiError(503, 'TikTok views could not be checked right now. Try again shortly.')
  }
  const [video] = videos
  if (!video) throw new ApiError(422, 'TikTok did not return this video. Check that it is public and was published by the connected account.')
  if (video.view_count > 2_000_000_000) throw new ApiError(422, 'This video exceeds the supported submission view count.')
  return video
}

export async function saveTikTokObservation(tx: Transaction, submissionId: string, postKey: string, video: TikTokVideo, observedAt = new Date()) {
  await tx.insert(schema.creatorVideoObservations).values({ postKey, source: 'tiktok_api', observedAt,
    measuredAt: new Date(), submissionId, views: video.view_count,
    likes: video.like_count, comments: video.comment_count, shares: video.share_count }).onConflictDoNothing()
}

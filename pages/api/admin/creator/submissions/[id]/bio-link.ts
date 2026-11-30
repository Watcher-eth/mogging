import type { NextApiRequest, NextApiResponse } from 'next'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { requireCreatorAdmin } from '@/lib/admin/creator-auth'
import { ApiError, handleApiError, json, methodNotAllowed } from '@/lib/api/http'
import { checkSubmissionBioLink } from '@/lib/creator/bio-link-checks'
import { publishingTikTokHandle } from '@/lib/creator/tiktok-anchor'
import { db, schema } from '@/lib/db'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  try {
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
    await requireCreatorAdmin(req, res)
    if (typeof req.query.id !== 'string') throw new ApiError(400, 'Invalid submission')

    const post = schema.creatorSubmissions
    const account = schema.creatorSocialAccounts
    const [submission] = await db.select({
      postUrl: post.postUrl,
      check: post.bioLinkCheck,
      account: { id: account.id, creatorProfileId: account.creatorProfileId, platform: account.platform, handle: account.handle },
    }).from(post)
      .leftJoin(account, and(eq(post.socialAccountId, account.id), eq(post.creatorProfileId, account.creatorProfileId)))
      .where(and(eq(post.id, req.query.id), eq(post.isDraft, false)))
    if (!submission) throw new ApiError(404, 'Submission not found')

    const posting = submission.account
    if (!posting?.handle || (posting.platform !== 'tiktok' && posting.platform !== 'instagram')) {
      return json(res, 200, { check: null, unavailable: 'No linked TikTok or Instagram posting account' })
    }
    const tiktokHandle = submission.postUrl && posting.platform === 'tiktok' ? publishingTikTokHandle(submission.postUrl) : null
    if (tiktokHandle && posting.handle.toLowerCase() !== tiktokHandle) {
      return json(res, 200, { check: null, unavailable: 'Linked account differs from the TikTok post handle' })
    }
    if (submission.check?.version === 2 && submission.check.handle === posting.handle && Date.now() - Date.parse(submission.check.checkedAt) < 86_400_000 && req.body?.refresh !== true) {
      return json(res, 200, { check: submission.check })
    }

    const check = await checkSubmissionBioLink(posting)
    if (!check) return json(res, 200, { check: null, unavailable: 'Posting account could not be checked' })
    const [saved] = await db.update(post).set({ bioLinkCheck: check })
      .where(and(eq(post.id, req.query.id), eq(post.socialAccountId, posting.id), eq(post.isDraft, false),
        submission.check ? sql`${post.bioLinkCheck} = ${JSON.stringify(submission.check)}::jsonb` : isNull(post.bioLinkCheck)))
      .returning({ check: post.bioLinkCheck })
    if (saved) return json(res, 200, saved)

    const [current] = await db.select({ check: post.bioLinkCheck }).from(post)
      .where(and(eq(post.id, req.query.id), eq(post.socialAccountId, posting.id), eq(post.isDraft, false)))
    if (!current?.check || current.check.handle !== posting.handle) throw new ApiError(409, 'Posting account changed. Reopen the submission.')
    return json(res, 200, current)
  } catch (error) { return handleApiError(error, res) }
}

import type { NextApiRequest, NextApiResponse } from 'next'
import { eq } from 'drizzle-orm'
import { ApiError, handleApiError, json, methodNotAllowed } from '@/lib/api/http'
import { getAuthSession } from '@/lib/auth/session'
import { db, schema } from '@/lib/db'
import { hasPreferredPayout, preferredPayoutIncrease, preferredPayoutReviewTarget } from '@/lib/creator/preferred-payout'
import { getCreatorProgressImpact } from '@/lib/creator/conversion-service'
import type { CreatorProgressReport } from '@/lib/creator/progress-report'
import { readCreatorScores } from '@/lib/creator/score-data'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  try {
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
    const userId = (await getAuthSession(req, res))?.user?.id
    if (!userId) throw new ApiError(401, 'Authentication required')
    const profile = await db.query.creatorProfiles.findFirst({
      where: eq(schema.creatorProfiles.userId, userId),
      columns: { id: true, authStatus: true },
    })
    if (profile?.authStatus === 'suspended') throw new ApiError(403, 'Creator access required')
    if (!profile) return json<CreatorProgressReport>(res, 200, {
      score: null, preferredPayout: { unlocked: false, increasePercent: preferredPayoutIncrease, reviewTarget: preferredPayoutReviewTarget }, dailyConversions: [], linkClicks: 0, directConversions: 0, referralEarnedCents: 0, analysesDriven: 0,
    })
    const [[score], impact] = await Promise.all([
      readCreatorScores(db, new Date(), profile.id),
      getCreatorProgressImpact(profile.id),
    ])
    return json<CreatorProgressReport>(res, 200, {
      score: score ? {
        total: score.total, assessed: score.assessed, deductions: score.deductions,
        components: score.components.map(({ id, label, points, maximum, status }) => ({ id, label, points, maximum, status })),
      } : null,
      preferredPayout: { unlocked: hasPreferredPayout(profile.id), increasePercent: preferredPayoutIncrease, reviewTarget: preferredPayoutReviewTarget },
      ...impact,
    })
  } catch (error) { return handleApiError(error, res) }
}

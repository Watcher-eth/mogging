import { canSeeCampaign } from './campaign-access'
import { and, asc, desc, eq, gt, inArray, lte } from 'drizzle-orm'
import type { db } from '@/lib/db'
import * as schema from '@/lib/db/schema'
import { ApiError } from '@/lib/api/http'
import { launchCampaign } from './campaign-launch'
import { lockCampaignBudget } from './campaign-budget-service'
import { hasPreferredPayout, withPreferredPayout } from './preferred-payout'
import { rereviewRateCard, sprintReviewItems } from './sprints'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Submission = typeof schema.creatorSubmissions.$inferSelect
type RereviewAssignment = { sprintTerms: NonNullable<Submission['sprintTerms']> } & Partial<Pick<Submission, 'sprintId' | 'formatId' | 'reviewChecklist'>>

// Call with the submission locked, and apply the returned assignment in the same transaction.
export function rereviewAssignment(tx: Transaction, post: Submission, now = new Date()) {
  return assignRereviewCampaign(tx, post, now, true)
}

export function expiredRereviewAssignment(tx: Transaction, post: Submission, now = new Date()) {
  return assignRereviewCampaign(tx, post, now, false)
}

async function assignRereviewCampaign(tx: Transaction, post: Submission, now: Date, refreshActive: boolean): Promise<RereviewAssignment | undefined> {
  if (!post.sprintId || !post.sprintTerms || post.sprintTerms.retainer) return
  const source = await tx.query.creatorSprints.findFirst({ where: eq(schema.creatorSprints.id, post.sprintId) })
  if (!source) return
  if (source.status !== 'ended' && source.endsAt > now) {
    // The first evidence upload still uses the terms accepted at submission.
    if (!refreshActive || !post.analyticsStorageKey || source.status !== 'published' || source.startsAt > now || !canSeeCampaign(source.audience, post.creatorProfileId)) return
    await lockCampaignBudget(tx, source.id)
    const [current] = await tx.select().from(schema.creatorSprints).where(eq(schema.creatorSprints.id, source.id)).for('update')
    if (!current || current.status !== 'published' || current.startsAt > now || current.endsAt <= now || !canSeeCampaign(current.audience, post.creatorProfileId))
      throw new ApiError(409, 'The rereview campaign changed. Please try again.')
    return { sprintTerms: rereviewRateCard(post.sprintTerms, withPreferredPayout(current.terms, hasPreferredPayout(post.creatorProfileId))) }
  }
  const family = launchCampaign(source.terms)
  const key = family?.key ?? 'general-looksmaxxing'
  const active = await tx.query.creatorSprints.findMany({
    where: and(eq(schema.creatorSprints.status, 'published'), lte(schema.creatorSprints.startsAt, now), gt(schema.creatorSprints.endsAt, now)),
    orderBy: [desc(schema.creatorSprints.startsAt), asc(schema.creatorSprints.id)],
  })
  const eligible = active.filter(campaign => launchCampaign(campaign.terms)?.key === key && canSeeCampaign(campaign.audience, post.creatorProfileId))
  const successor = eligible.find(campaign => campaign.audience?.mode === 'selected') ?? eligible[0]
  if (!successor) throw new ApiError(409, `No active ${family?.name ?? 'General Looksmaxxing'} campaign is available for this rereview`)
  const locked = await tx.select().from(schema.creatorSprints).where(inArray(schema.creatorSprints.id, [source.id, successor.id])).orderBy(asc(schema.creatorSprints.id)).for('update')
  const destination = locked.find(campaign => campaign.id === successor.id)
  if (!destination || !canSeeCampaign(destination.audience, post.creatorProfileId) || launchCampaign(destination.terms)?.key !== key || destination.status !== 'published' || destination.startsAt > now || destination.endsAt <= now) throw new ApiError(409, 'The rereview campaign changed. Please try again.')

  if (family) {
    // Refresh only the rate card. The original submission, review rules, and
    // accounting stay tied to the campaign that accepted the post.
    return { sprintTerms: rereviewRateCard(post.sprintTerms, withPreferredPayout(destination.terms, hasPreferredPayout(post.creatorProfileId))) }
  }
  const format = destination.terms.formats.find(format => format.active)
  if (!format) throw new ApiError(409, 'The rereview campaign has no active content requirements')
  const previous = await tx.query.creatorCampaignTransfers.findFirst({ where: eq(schema.creatorCampaignTransfers.submissionId, post.id) })
  if (previous) throw new ApiError(409, 'This post already has a campaign transfer. Its accounting needs review.')
  await tx.insert(schema.creatorCampaignTransfers).values({
    submissionId: post.id, fromSprintId: source.id, toSprintId: destination.id,
    amountCents: post.approvedAmountCents ?? 0,
    reason: 'Expired campaign rereview moved to General Looksmaxxing; preserve prior approved earnings and payments',
  })
  const oldItems = sprintReviewItems(post.sprintTerms, post.formatId || '')
  const reviewChecklist = post.reviewChecklist ? sprintReviewItems(destination.terms, format.id).map(item => {
    const original = oldItems.find(old => old.id === item.id && old.label === item.label)
    const saved = original && post.reviewChecklist?.find(result => result.id === original.id)
    return { id: item.id, met: saved?.met ?? false, note: saved?.note ?? null }
  }) : null
  return { sprintId: destination.id, sprintTerms: destination.terms, formatId: format.id, reviewChecklist }
}

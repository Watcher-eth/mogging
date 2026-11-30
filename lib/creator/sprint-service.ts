import { creatorCampaignBonusKinds } from './campaign-bonuses'
import { hasPreferredPayout, withPreferredPayout } from './preferred-payout'
import { campaignSubmissionPlatforms } from './facial-campaign-update'
import { creatorRetainerTerms } from './retainer'
import { campaignPublishingCopy } from './campaign-publishing-policy'
import { lockCampaignBudget } from './campaign-budget-service'
import { campaignBudgetState } from './campaign-budget-state'
import { campaignAccessSql } from './campaign-access-sql'
import { canSeeCampaign, DEFAULT_CAMPAIGN_AUDIENCE } from './campaign-access'
import { campaignCommittedCents, campaignPaidCents, campaignPendingCents, campaignContentBudgetCents, campaignBonusBudgetCents, campaignBonusCommittedCents, campaignBudgetPoolId } from './campaign-accounting'
import { launchCampaign, LAUNCH_CONTENT_BUDGET_CENTS, LAUNCH_BONUS_BUDGET_CENTS } from './campaign-launch'
import { randomInt } from 'node:crypto'
import { and, asc, desc, eq, gt, inArray, lte, sql } from 'drizzle-orm'
import { db, schema } from '@/lib/db'
import { ApiError } from '@/lib/api/http'
import {
  sprintInputSchema,
  type ListedCreatorSprint,
  type SprintProof,
} from './sprints'
import type { z } from 'zod'
import type { CampaignPreview } from './campaign-preview'

export async function getCampaignPreview(id: string): Promise<CampaignPreview | null> {
  const [row] = await db.select({
    id: schema.creatorSprints.id,
    name: schema.creatorSprints.name,
    description: schema.creatorSprints.description,
    status: schema.creatorSprints.status,
    budgetCents: campaignContentBudgetCents(sql`creator_sprints.id`),
    terms: schema.creatorSprints.terms,
    startsAt: schema.creatorSprints.startsAt,
    endsAt: schema.creatorSprints.endsAt,
  }).from(schema.creatorSprints).where(and(
    eq(schema.creatorSprints.id, id),
    inArray(schema.creatorSprints.status, ['published', 'ended']),
    eq(sql`creator_sprints.audience->>'mode'`, 'all'),
  )).limit(1)
  if (!row) return null
  const { terms, ...preview } = row
  return { ...preview, description: campaignPublishingCopy(preview.description), budgetCents: row.budgetCents + (launchCampaign(terms) ? terms.bonusBudgetCents ?? 0 : 0), startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString() }
}

export async function listCreatorSprints(
  admin = false,
  userId?: string,
): Promise<ListedCreatorSprint[]> {
  const now = new Date()
  const profile = !admin && userId ? await db.query.creatorProfiles.findFirst({ columns: { id: true, retainerTerms: true }, where: eq(schema.creatorProfiles.userId, userId) }) : undefined
  const rows = await db
    .select()
    .from(schema.creatorSprints)
    .where(
      admin
        ? undefined
        : and(inArray(schema.creatorSprints.status, ['published', 'ended']), campaignAccessSql(profile?.id)),
    )
    .orderBy(desc(schema.creatorSprints.startsAt), sql`case ${schema.creatorSprints.terms}->'formats'->0->>'id'
      when 'launch-general-looksmaxxing-v1' then 0
      when 'launch-feature-comparison-v1' then 1
      when 'launch-detailed-analysis-v1' then 2
      else 3 end`)
  if (!rows.length) return []
  const [totals, spending] = await Promise.all([
    db
      .select({
        sprintId: schema.creatorSubmissions.sprintId,
        status: schema.creatorSubmissions.status,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.creatorSubmissions)
      .where(
        inArray(
          schema.creatorSubmissions.sprintId,
          rows.map((row) => row.id),
        ),
      )
      .groupBy(
        schema.creatorSubmissions.sprintId,
        schema.creatorSubmissions.status,
      ),
    db.select({
      id: schema.creatorSprints.id,
      paidCents: campaignPaidCents(sql`creator_sprints.id`),
      usedCents: campaignCommittedCents(sql`creator_sprints.id`),
      pendingCents: campaignPendingCents(sql`creator_sprints.id`),
      budgetCents: campaignContentBudgetCents(sql`creator_sprints.id`),
      bonusBudgetCents: campaignBonusBudgetCents(sql`creator_sprints.id`),
      poolId: campaignBudgetPoolId(sql`creator_sprints.id`),
      poolName: sql<string>`(select owner.name from creator_sprints owner where owner.id = ${campaignBudgetPoolId(sql`creator_sprints.id`)})`,
      sharedBudget: sql<boolean>`(select count(*) > 1 from creator_sprints sibling where coalesce(sibling.budget_pool_id, sibling.id) = ${campaignBudgetPoolId(sql`creator_sprints.id`)})`,
      bonusUsedCents: campaignBonusCommittedCents(sql`creator_sprints.id`),
      bonusPaidCents: campaignBonusCommittedCents(sql`creator_sprints.id`, true),
      displayAdjustment: {
        usedBudgetCents: schema.creatorCampaignDisplayAdjustments.usedBudgetCents,
        approvedSubmissions: schema.creatorCampaignDisplayAdjustments.approvedSubmissions,
      },
    }).from(schema.creatorSprints)
      .leftJoin(schema.creatorCampaignDisplayAdjustments, eq(schema.creatorCampaignDisplayAdjustments.sprintId, schema.creatorSprints.id))
      .where(inArray(schema.creatorSprints.id, rows.map(row => row.id))),
  ])
  const spendingById = new Map(spending.map(row => [row.id, row]))
  return rows.map((row) => {
    const spending = spendingById.get(row.id)
    const displayAdjustment = spending?.displayAdjustment
    const counts = {
      pending: 0,
      in_review: 0,
      approved: 0,
      rejected: 0,
      paid: 0,
    }
    for (const total of totals)
      if (total.sprintId === row.id) {
        counts[total.status] = total.count
      }
    const sprint = {
      ...row,
      bonusKinds: creatorCampaignBonusKinds(profile?.id),
      description: campaignPublishingCopy(row.description),
      audience: admin ? row.audience : undefined,
      budgetCents: spending?.budgetCents ?? row.budgetCents,
      terms: withPreferredPayout(creatorRetainerTerms({ ...row.terms, platforms: campaignSubmissionPlatforms(row), bonusBudgetCents: spending?.bonusBudgetCents ?? row.terms.bonusBudgetCents }, row.status === 'published' && row.startsAt <= now && row.endsAt > now ? profile?.retainerTerms : undefined, now), row.status === 'published' && row.startsAt <= now && row.endsAt > now && hasPreferredPayout(profile?.id)),
      pendingCents: spending?.pendingCents ?? 0,
      budgetPoolId: spending?.poolId,
      budgetPoolName: spending?.poolName,
      sharedBudget: spending?.sharedBudget,
      startsAt: row.startsAt.toISOString(),
      endsAt: row.endsAt.toISOString(),
      usedCents: spending?.usedCents ?? 0,
      paidCents: spending?.paidCents ?? 0,
      bonusUsedCents: spending?.bonusUsedCents ?? 0,
      bonusPaidCents: spending?.bonusPaidCents ?? 0,
      counts,
    }
    return {
      ...sprint,
      cardTotals: {
        contentAllocatedCents: campaignBudgetState(sprint).allocatedCents + (displayAdjustment?.usedBudgetCents ?? 0),
        approvedSubmissions: counts.approved + counts.paid + (displayAdjustment?.approvedSubmissions ?? 0),
      },
      ...(admin && { displayAdjusted: Boolean(displayAdjustment) }),
    }
  })
}

export async function addCampaignDisplayAdjustments(campaignIds: string[]) {
  const campaign = schema.creatorSprints
  const adjustment = schema.creatorCampaignDisplayAdjustments
  await db.transaction(async tx => {
    const now = new Date()
    const active = await tx.select({ id: campaign.id }).from(campaign)
      .where(and(eq(campaign.status, 'published'), lte(campaign.startsAt, now), gt(campaign.endsAt, now)))
      .orderBy(asc(campaign.id))
      .for('share')
    if (active.length !== 3 || campaignIds.length !== 3 || !active.every(({ id }) => campaignIds.includes(id))) {
      throw new ApiError(409, 'The active campaigns changed. Refresh the dashboard and try again with exactly three active campaigns.')
    }

    await tx.insert(adjustment).values(active.map(({ id }) => ({
      sprintId: id,
      usedBudgetCents: 18_000,
      approvedSubmissions: randomInt(5, 9),
    }))).onConflictDoUpdate({
      target: adjustment.sprintId,
      set: {
        usedBudgetCents: sql`${adjustment.usedBudgetCents} + excluded.used_budget_cents`,
        approvedSubmissions: sql`${adjustment.approvedSubmissions} + excluded.approved_submissions`,
      },
    })
  })
}
export async function sprintApprovedSubmissions(
  sprintId: string,
  userId?: string,
): Promise<SprintProof[]> {
  const sprint = await db.query.creatorSprints.findFirst({
    where: eq(schema.creatorSprints.id, sprintId),
  })
  const profile = userId ? await db.query.creatorProfiles.findFirst({ columns: { id: true, retainerTerms: true }, where: eq(schema.creatorProfiles.userId, userId) }) : undefined
  if (!sprint || sprint.status === 'draft' || !canSeeCampaign(sprint.audience, profile?.id))
    throw new ApiError(404, 'Campaign not found')
  const rows = await db
    .select({
      id: schema.creatorSubmissions.id,
      handle: sql<string | null>`coalesce(${schema.creatorSocialAccounts.handle}, (
        select min(account.handle) from creator_social_accounts account
        where account.creator_profile_id = ${schema.creatorSubmissions.creatorProfileId}
          and account.platform::text = lower(${schema.creatorSubmissions.platform})
          and account.handle is not null
        having count(*) = 1
      ))`,
      title: schema.creatorSubmissions.title,
      platform: schema.creatorSubmissions.platform,
      postUrl: schema.creatorSubmissions.postUrl,
      views: schema.creatorSubmissions.adminViewCountThreshold,
      amountCents: schema.creatorSubmissions.approvedAmountCents,
      status: schema.creatorSubmissions.status,
      createdAt: schema.creatorSubmissions.createdAt,
    })
    .from(schema.creatorSubmissions)
    .leftJoin(
      schema.creatorSocialAccounts,
      eq(
        schema.creatorSubmissions.socialAccountId,
        schema.creatorSocialAccounts.id,
      ),
    )
    .where(
      and(
        eq(schema.creatorSubmissions.sprintId, sprintId),
        inArray(schema.creatorSubmissions.status, ['approved', 'paid']),
      ),
    )
    .orderBy(
      desc(sql`case when ${schema.creatorSubmissions.status} = 'paid' then coalesce((
        select max(payment.paid_at) from creator_payments payment
        where payment.submission_id = ${schema.creatorSubmissions.id}
          and payment.status = 'paid'
      ), ${schema.creatorSubmissions.updatedAt}) else ${schema.creatorSubmissions.updatedAt} end`),
      desc(schema.creatorSubmissions.createdAt),
    )
    .limit(100)
  return rows.map((row) => ({
    ...row,
    views: row.views || 0,
    amountCents: row.amountCents || 0,
    createdAt: row.createdAt.toISOString(),
  }))
}
export async function saveCreatorSprint(
  input: z.infer<typeof sprintInputSchema>,
) {
  if (input.terms.preferredPayout) throw new ApiError(400, 'Preferred rates are assigned per creator')
  return db.transaction(async (tx) => {
    let existingStatus = 'draft'
    let audience = input.audience ?? DEFAULT_CAMPAIGN_AUDIENCE
    if (input.audience?.creatorIds.length) {
      const profiles = await tx.select({ id: schema.creatorProfiles.id }).from(schema.creatorProfiles).where(inArray(schema.creatorProfiles.id, input.audience.creatorIds))
      if (profiles.length !== input.audience.creatorIds.length) throw new ApiError(400, 'One or more creators no longer exist')
    }
    if (input.id) {
      const owner = await lockCampaignBudget(tx, input.id)
      const [existing] = await tx
        .select()
        .from(schema.creatorSprints)
        .where(eq(schema.creatorSprints.id, input.id))
        .for('update')
      if (!existing) throw new ApiError(404, 'Campaign not found')
      if (existing.budgetPoolId && (input.budgetCents !== owner.budget_cents || input.terms.bonusBudgetCents !== owner.terms.bonusBudgetCents)) throw new ApiError(409, 'Edit the original campaign to change this shared budget')
      existingStatus = existing.status
      audience = input.audience ?? existing.audience
      const [used] = await tx.execute<{ cents: number }>(sql`select ${campaignCommittedCents(input.id)} + ${campaignPendingCents(input.id)} as cents`)
      const contentBudget = existing.status === 'draft' && launchCampaign(input.terms) ? LAUNCH_CONTENT_BUDGET_CENTS : input.budgetCents
      if (contentBudget < used.cents && contentBudget < owner.budget_cents)
        throw new ApiError(
          409,
          'Budget cannot be reduced below approved earnings and pending requests',
        )
    }
    const newLaunch = existingStatus === 'draft' && launchCampaign(input.terms)
    const values = {
      audience,
      name: input.name,
      description: input.description,
      status: input.status,
      budgetCents: newLaunch ? LAUNCH_CONTENT_BUDGET_CENTS : input.budgetCents,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      terms: newLaunch ? { ...input.terms, bonusBudgetCents: LAUNCH_BONUS_BUDGET_CENTS } : input.terms,
      updatedAt: new Date(),
    }
    const [sprint] = input.id
      ? await tx
          .update(schema.creatorSprints)
          .set(values)
          .where(eq(schema.creatorSprints.id, input.id))
          .returning()
      : await tx.insert(schema.creatorSprints).values(values).returning()
    return sprint
  })
}

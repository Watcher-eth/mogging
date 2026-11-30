import { campaignBudgetState } from './campaign-budget-state'
import { campaignAudienceSchema, type CampaignAudience } from './campaign-access'
import { creatorContentRestriction, SHARED_CONTENT_RESTRICTIONS } from '@/lib/creator/content-policy'
import { z } from 'zod'
import { creatorRetainerSchema } from './retainer'
import { creatorCampaignRule, creatorFormatElement } from './post-guidance'
import type { CreatorSubmissionFormat } from './formats'
import { CAMPAIGN_PUBLISHING_GRACE_RULE, publishingReviewItems, usesReplacementReviewPolicy } from './campaign-publishing-policy'

const paragraph = z.string().trim().min(1).max(2000)
export const sprintTermsSchema = z
  .object({
    retainer: creatorRetainerSchema.optional(),
    preferredPayout: z.literal(true).optional(),
    replacementPolicy: z.literal('nov14-2026').optional(),
    budgetRollover: z.object({ sourceId: z.string().uuid(), activatedAt: z.iso.datetime().optional() }).optional(),
    submitOnPublish: z.boolean().optional(),
    publishingGraceEndsAt: z.iso.datetime().optional(),
    mgcSourceCampaignId: z.string().uuid().optional(),
    bonusBudgetCents: z.number().int().nonnegative().max(100_000_000).optional(),
    milestones: z
      .array(
        z.object({
          views: z.number().int().nonnegative().max(2_000_000_000),
          amountCents: z.number().int().positive().max(10_000_000),
          audienceRates: z
            .array(
              z.object({
                audiencePercent: z.number().min(0).max(100),
                amountCents: z.number().int().nonnegative().max(10_000_000),
              }),
            )
            .min(1)
            .max(41)
            .optional(),
        }),
      )
      .min(1)
      .max(12),
    minimumTier1Percent: z.number().min(0).max(100),
    maximumTier1Percent: z.number().positive().max(100),
    rules: z.array(paragraph).min(1).max(20),
    formats: z
      .array(
        z.object({
          id: z.string().trim().min(1).max(80),
          name: paragraph,
          shortDescription: paragraph,
          active: z.boolean().default(true),
          elements: z
            .array(z.object({ title: paragraph, detail: paragraph }))
            .min(1)
            .max(6),
          requirements: z.array(paragraph).min(1).max(12),
          notAllowed: z.array(paragraph).max(12),
        }),
      )
      .min(1)
      .max(8),
    platforms: z
      .array(z.enum(['tiktok', 'instagram', 'youtube']))
      .min(1)
      .max(3),
  })
  .superRefine((value, ctx) => {
    if (value.retainer) {
      if (value.minimumTier1Percent !== value.retainer.minimumTier1Percent || value.milestones.length !== 1 ||
        value.milestones[0].views !== 0 || value.milestones[0].amountCents !== value.retainer.amountCents ||
        value.milestones[0].audienceRates?.some(rate => rate.amountCents !== value.retainer!.amountCents) ||
        !value.milestones[0].audienceRates?.length || value.bonusBudgetCents) {
        ctx.addIssue({ code: 'custom', message: 'Retainer terms require one fixed payout, no view minimum and no campaign bonuses' })
      }
    } else if (value.milestones.some(milestone => milestone.views === 0)) {
      ctx.addIssue({ code: 'custom', message: 'Only retainer agreements can remove the view minimum' })
    }
    for (const milestone of value.milestones) {
      const rates = milestone.audienceRates
      if (!rates) continue
      if (
        rates[0].audiencePercent !== value.minimumTier1Percent ||
        rates.at(-1)!.audiencePercent !== value.maximumTier1Percent ||
        rates.at(-1)!.amountCents !== milestone.amountCents ||
        rates.some(
          (rate, i) =>
            i > 0 &&
            (rate.audiencePercent <= rates[i - 1].audiencePercent ||
              rate.amountCents < rates[i - 1].amountCents),
        )
      ) {
        ctx.addIssue({
          code: 'custom',
          message:
            'Audience rates must increase from the minimum to maximum audience, ending at the advertised payout',
        })
      }
    }
    if (value.minimumTier1Percent > value.maximumTier1Percent)
      ctx.addIssue({
        code: 'custom',
        message: 'Minimum audience cannot exceed maximum audience',
      })
    if (
      new Set(value.formats.map((item) => item.id)).size !==
      value.formats.length
    )
      ctx.addIssue({ code: 'custom', message: 'Format IDs must be unique' })
    if (new Set(value.platforms).size !== value.platforms.length)
      ctx.addIssue({ code: 'custom', message: 'Platforms must be unique' })
    for (let i = 1; i < value.milestones.length; i++)
      if (
        value.milestones[i].views <= value.milestones[i - 1].views ||
        value.milestones[i].amountCents < value.milestones[i - 1].amountCents
      )
        ctx.addIssue({
          code: 'custom',
          message:
            'Milestones must increase in views and never decrease in payout',
        })
  })
export const sprintInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(120),
    description: paragraph,
    status: z.enum(['draft', 'published', 'ended']),
    budgetCents: z.number().int().positive().max(100_000_000),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    terms: sprintTermsSchema,
    audience: campaignAudienceSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (Date.parse(value.endsAt) <= Date.parse(value.startsAt))
      ctx.addIssue({
        code: 'custom',
        message: 'End date must follow start date',
      })
  })
export type SprintTerms = z.infer<typeof sprintTermsSchema>
export type CreatorSprint = {
  bonusKinds?: readonly import('./campaign-bonuses').CampaignBonusKind[]
  budgetPoolId?: string | null
  budgetPoolName?: string
  sharedBudget?: boolean
  pendingCents?: number
  audience?: CampaignAudience
  id: string
  name: string
  description: string
  status: 'draft' | 'published' | 'ended'
  budgetCents: number
  startsAt: string
  endsAt: string
  terms: SprintTerms
  usedCents: number
  paidCents?: number
  bonusUsedCents?: number
  bonusPaidCents?: number
  counts: {
    pending: number
    in_review: number
    approved: number
    rejected: number
    paid: number
  }
}
export type ListedCreatorSprint = CreatorSprint & {
  cardTotals: {
    contentAllocatedCents: number
    approvedSubmissions: number
  }
  displayAdjusted?: boolean
}
export type SprintProof = {
  id: string
  handle: string | null
  title: string
  platform: string
  postUrl: string | null
  views: number
  amountCents: number
  status: string
  createdAt: string
}
export function sprintPhase(
  sprint: Pick<CreatorSprint, 'status' | 'startsAt' | 'endsAt'>,
  now = Date.now(),
) {
  if (sprint.status === 'draft') return 'draft'
  if (sprint.status === 'ended' || Date.parse(sprint.endsAt) <= now)
    return 'past'
  return Date.parse(sprint.startsAt) > now ? 'scheduled' : 'active'
}
export function creatorCampaignFormats(campaigns: CreatorSprint[], now = Date.now()) {
  const order: Record<string, number> = { 'general-creator-video-v1': 0, 'custom-video-v1': 1 }
  return campaigns
    .filter((campaign) => sprintPhase(campaign, now) === 'active' && !campaignBudgetState(campaign).locked)
    .flatMap((campaign) => sprintFormats(campaign.terms)
      .map((format) => ({ key: `${campaign.id}:${format.id}`, campaignId: campaign.id, campaignName: campaign.name, format })))
    .sort((a, b) => (order[a.format.id] ?? 2) - (order[b.format.id] ?? 2))
}

// Milestones are total payouts, not cumulative awards. Tier-1 shares scale against the advertised maximum.
export function rereviewRateCard(saved: SprintTerms, current: SprintTerms): SprintTerms {
  const { milestones, minimumTier1Percent, maximumTier1Percent, preferredPayout } = current
  return { ...saved, milestones, minimumTier1Percent, maximumTier1Percent, preferredPayout }
}

export type SprintPayoutEvidence = { viewerRatio: number; missingBio: boolean }

export function sprintPayoutCents(
  terms: SprintTerms,
  views: number,
  audiencePercent: number | null,
  evidence?: SprintPayoutEvidence,
) {
  if (
    !Number.isInteger(views) ||
    views < 0 ||
    audiencePercent === null ||
    !Number.isFinite(audiencePercent) ||
    audiencePercent < terms.minimumTier1Percent ||
    audiencePercent > 100
  )
    return 0
  const milestone = terms.milestones.findLast((item) => views >= item.views)
  if (milestone?.audienceRates) {
    const rates = milestone.audienceRates
    const adjusted = evidence && usesReplacementReviewPolicy(terms)
    const payoutAudience = adjusted && evidence.viewerRatio < 0.45
      ? audiencePercent >= 32 ? 22.5 : audiencePercent >= 22.5 ? 15 : -1
      : audiencePercent
    const cents = rates.findLast(rate => payoutAudience >= rate.audiencePercent)?.amountCents ?? 0
    return adjusted && evidence.missingBio ? Math.round(cents * 0.85) : cents
  }
  return milestone
    ? Math.round(
        milestone.amountCents *
          Math.min(audiencePercent / terms.maximumTier1Percent, 1),
      )
    : 0
}
export function sprintFormats(terms: SprintTerms): CreatorSubmissionFormat[] {
  const general = terms.formats.find(format => format.id === 'general-creator-video-v1')
  const shared = general?.notAllowed.length ? general.notAllowed : SHARED_CONTENT_RESTRICTIONS
  return terms.formats.filter(format => format.active).map(format => {
    if (format.id !== 'custom-video-v1') return format
    // Append missing rules so existing restriction IDs and review results stay stable.
    const notAllowed = [...format.notAllowed]
    const seen = new Set(notAllowed.map(creatorContentRestriction))
    for (const rule of shared) {
      const normalized = creatorContentRestriction(rule)
      if (!seen.has(normalized)) { notAllowed.push(rule); seen.add(normalized) }
    }
    return { ...format, notAllowed }
  })
}

export function sprintFormat(terms: SprintTerms, id: string): CreatorSubmissionFormat | undefined {
  return sprintFormats(terms).find(format => format.id === id)
}
const campaignReviewLabels: Record<string, readonly string[]> = {
  'launch-detailed-analysis-v1': [
    'A commenter or celebrity face is clearly introduced',
    'A Mogging mock report is created and shown',
    'Voice-over analyses at least one specific feature or report category',
  ],
  'launch-feature-comparison-v1': [
    'At least one facial feature is analysed or highlighted in detail',
    'The content uses a feature-focused edit, education, analysis or improvement approach',
    'Clear visuals, labels or commentary show what viewers should notice',
  ],
}

export function sprintReviewItems(terms: SprintTerms, id: string, includeRetired = false, submittedAt?: Date | string | null) {
  const format = sprintFormat(terms, id)
  if (!format) return []
  const items = publishingReviewItems([
    ...format.elements.map((item, i) => {
      const element = creatorFormatElement(item)
      return { id: `element-${i + 1}`, label: (terms.submitOnPublish ? undefined : campaignReviewLabels[id]?.[i]) ?? element.title, detail: element.detail }
    }),
    ...format.requirements.map((label, i) => ({
      id: `requirement-${i + 1}`,
      label,
      detail: 'Sprint requirement',
    })),
    ...format.notAllowed.map((restriction, i) => ({
      id: `restriction-${i + 1}`,
      label: `Avoided: ${creatorContentRestriction(restriction)}`,
      detail: 'Sprint restriction',
    })),
    ...terms.rules.map((label, i) => ({
      id: `sprint-rule-${i + 1}`,
      label,
      detail: 'Campaign rule',
    })),
  ].flatMap((item) => {
    if (includeRetired) return [item]
    if (item.label === CAMPAIGN_PUBLISHING_GRACE_RULE) return []
    const label = creatorCampaignRule(item.label)
    return label === null ? [] : [{ ...item, label }]
  }), submittedAt, terms.publishingGraceEndsAt)
  if (!usesReplacementReviewPolicy(terms)) return items
  return items.map(item => item.id === 'publishing-bio-link'
    ? { ...item, detail: 'Required at 1,000 followers. Below 1,000, a missing bio link reduces the payout by 15%.', waived: true }
    : item.id === 'publishing-anchor'
      ? { ...item, detail: 'Required for TikTok posting accounts with at least 1,000 followers.', waived: true }
      : item)
}
export function referralCode(
  link: { slug: string; publicUrl: string } | null | undefined,
) {
  if (!link) return null
  // Public aliases resolve to the same attribution record; keep legacy codes valid.
  try {
    const handle = new URL(link.publicUrl).pathname.match(/^\/r\/([a-z0-9._-]+)$/)?.[1]
    if (handle) return `mogging-${handle}`
  } catch {}
  return link.slug
}
export const sprintMoney = (cents: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(cents / 100)
export const sprintViews = (views: number) =>
  new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(views)

import { CAMPAIGN_ANCHOR_REQUIREMENT, CAMPAIGN_BIO_LINK_REQUIREMENT, withCampaignPublishingRules } from '@/lib/creator/campaign-publishing-policy'
import { LAUNCH_CAMPAIGNS, launchCampaignTerms } from '@/lib/creator/campaign-launch'
import { detailedAnalysisVariantTerms } from '@/lib/creator/detailed-analysis-variant'
import { beforeEach, expect, mock, test } from 'bun:test'
import * as schema from '@/lib/db/schema'
import { getCreatorSubmissionReviewItems, AUDIENCE_MINIMUM_REJECTION } from '@/lib/creator/submission-review'
import { defaultCreatorSprintTerms } from '@/lib/creator/sprint-defaults'
import { rereviewRateCard, sprintReviewItems, sprintPayoutCents } from '@/lib/creator/sprints'
import { TIKTOK_ANCHOR_REQUIREMENT } from '@/lib/creator/post-guidance'

let submission: Record<string, any>
let writes = 0
let messages: object[] = []
let otherPendingCents = 0
let poolBudgetCents = 100000
const priorPayments = [{ status: 'paid', amountCents: 1300 }]
const tx = {
  execute: async () => [{ id: 'budget-owner', budget_cents: poolBudgetCents, terms: {}, cents: submission.approvedAmountCents || 0, amount_cents: 0, other_pending_cents: otherPendingCents }],
  query: { creatorSocialAccounts: { findFirst: async () => ({ followers: { source: 'public', count: 768 } }) }, creatorSubmissions: { findFirst: async () => undefined, findMany: async () => [submission] }, creatorPayments: { findMany: async () => priorPayments.map(payment => ({ submissionId: submission.id, ...payment })), findFirst: async () => undefined }, creatorProfiles: { findFirst: async () => ({ id: 'creator', authStatus: 'pending', paymentOption: 'paypal', paypalEmail: 'creator@example.com', bundledPayouts: false }) } },
  select: (fields?: unknown) => ({ from: (table: unknown) => ({ where: () => fields
    ? Promise.resolve([{ cents: submission.approvedAmountCents || 0 }])
    : { for: async () => table === schema.creatorSprints ? [{ id: 'campaign', budgetCents: 100000 }] : table === schema.creatorProfiles ? [{ id: 'creator', authStatus: 'pending', paymentOption: 'paypal', paypalEmail: 'creator@example.com' }] : [submission] } }) }),
  update: () => ({ set: (values: unknown) => ({ where: () => ({ returning: async () => { writes++; submission = { ...submission, ...values as object }; return [submission] } }) }) }),
  insert: (table: unknown) => ({ values: (values: object) => {
    if (table === schema.creatorSubmissionMessages) messages.push(values)
    return { returning: async () => [{ id: 'payment', ...values }] }
  } }),
}
mock.module('@/lib/db', () => ({ schema, db: {
  query: { creatorSubmissions: { findFirst: async () => submission } },
  transaction: async (fn: (tx: unknown) => unknown) => fn(tx),
} }))
mock.module('@/lib/creator/bonus-service', () => ({ refreshCreatorBonuses: async () => {} }))
const { creatorAdminReviewSchema, reviewCreatorResource, createCreatorPayment } = await import('./creator-service')
const results = () => getCreatorSubmissionReviewItems('custom-video-v1').map(({ id }, i) => ({ id, met: i !== 0, note: i === 0 ? 'Show the CTA within 2–3 seconds.' : null }))
const input = () => {
  const parsed = creatorAdminReviewSchema.parse({ resource: 'submission', id: 'submission', status: 'rejected', adminViewCountThreshold: 40000, adminUsAudiencePercent: 30, reviewChecklist: results() })
  if (parsed.resource !== 'submission') throw new Error('Expected submission input')
  return parsed
}
beforeEach(() => { priorPayments.splice(0, priorPayments.length, { status: 'paid', amountCents: 1300 }); submission = { id: 'submission', creatorProfileId: 'creator', analyticsStorageKey: 'current-evidence', formatId: 'custom-video-v1', status: 'pending', reviewNote: null }; writes = 0; messages = []; otherPendingCents = 0; poolBudgetCents = 100000 })

test('rejection persists only selected failures and their creator-visible feedback', async () => {
  const saved = await reviewCreatorResource(input())
  expect(saved).toMatchObject({ status: 'rejected' })
  expect(saved).toHaveProperty('reviewChecklist', results())
  expect(writes).toBe(1)
})

test('an empty rejection cannot write a review', async () => {
  await expect(reviewCreatorResource({ ...input(), reviewChecklist: results().map(item => ({ ...item, met: true })) })).rejects.toThrow('Select at least one rejection reason')
  expect(writes).toBe(0)
})

test('rejecting a campaign rereview preserves prior approved earnings and paid records', async () => {
  const terms = defaultCreatorSprintTerms()
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, approvedAmountCents: 2600, reviewRequestedAt: new Date() }
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1').map(({ id }, i) => ({ id, met: i !== 0, note: i === 0 ? 'CTA missing.' : null }))
  const saved = await reviewCreatorResource({ ...input(), reviewChecklist })
  expect(saved).toMatchObject({ status: 'rejected', approvedAmountCents: 2600, reviewRequestedAt: null })
  expect(priorPayments).toEqual([{ status: 'paid', amountCents: 1300 }])
})

const approval = (amount: number | null = 2000, note: string | null = 'Reduced payout: the CTA did not follow the campaign rules.') => ({
  ...input(), status: 'approved' as const, approvedAmountCents: amount, reviewNote: note,
  manualAudienceConfirmed: true, audienceEvidenceKey: 'current-evidence',
  reviewChecklist: results().map(item => ({ ...item, met: true, note: null })),
})

test('a reduced legacy payout is saved separately from verified analytics', async () => {
  const saved = await reviewCreatorResource(approval())
  expect(saved).toMatchObject({ approvedAmountCents: 2000, adminViewCountThreshold: 40000, adminUsAudiencePercent: 30 })
})

test('adjusted payouts require a reason and cannot claw back money already sent', async () => {
  await expect(reviewCreatorResource(approval(2000, null))).rejects.toThrow('Explain the payout adjustment')
  await expect(reviewCreatorResource(approval(1200))).rejects.toThrow('cannot be lower than payments already sent')
  expect(writes).toBe(0)
})

test('campaign penalties can reduce unpaid approved earnings without changing paid history', async () => {
  const terms = defaultCreatorSprintTerms()
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, approvedAmountCents: 2600, reviewRequestedAt: new Date(), analyticsScreenshotUrl: 'https://example.com/evidence.png' }
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: true, note: null }))
  const saved = await reviewCreatorResource({ ...approval(), reviewChecklist })
  expect(saved).toMatchObject({ approvedAmountCents: 2000 })
  expect(priorPayments).toEqual([{ status: 'paid', amountCents: 1300 }])
})

test('campaign approval cannot bypass an unreadable audience without manual confirmation', async () => {
  const terms = defaultCreatorSprintTerms()
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, analyticsScreenshotUrl: 'https://example.com/evidence.mp4' }
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: true, note: null }))
  await expect(reviewCreatorResource({ ...approval(), manualAudienceConfirmed: false, reviewChecklist })).rejects.toThrow('Audience needs manual review')
  expect(writes).toBe(0)
})

test('automatic campaign approval uses checked audience and views and records their sources', async () => {
  const terms = defaultCreatorSprintTerms()
  const views = input().adminViewCountThreshold
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, analyticsScreenshotUrl: 'https://example.com/evidence.mp4',
    audienceCheck: { version: 1, status: 'verified', storageKey: 'current-evidence', percent: 60, minimumPercent: 59.95, maximumPercent: 90,
      metrics: { totalViews: views, totalViewsExact: true, totalViewers: null, averageWatchTimeSeconds: null, age: [] },
      metricsVerified: { totalViews: true, totalViewsExact: true } } }
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: true, note: null }))
  const saved = await reviewCreatorResource({ ...approval(), adminUsAudiencePercent: 60, manualAudienceConfirmed: false, reviewChecklist }, 'reviewer')
  expect(saved).toMatchObject({ adminUsAudiencePercent: 60, adminViewCountThreshold: views,
    audienceCheck: { review: { source: 'automatic', percent: 60, views, viewsSource: 'automatic', reviewerId: 'reviewer' } } })
})

test('even an explicit manual override cannot approve a replaced recording', async () => {
  const terms = defaultCreatorSprintTerms()
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, analyticsScreenshotUrl: 'https://example.com/evidence.mp4' }
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: true, note: null }))
  await expect(reviewCreatorResource({ ...approval(), audienceEvidenceKey: 'old-evidence', reviewChecklist })).rejects.toThrow('recording changed')
  expect(writes).toBe(0)
})

test('displayed-country approval calculates the saved Tier C rate without allocating Other', async () => {
  const terms = defaultCreatorSprintTerms()
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, analyticsScreenshotUrl: 'https://example.com/evidence.mp4',
    audienceCheck: { version: 1, basis: 'displayed_countries', status: 'verified', storageKey: 'current-evidence',
      percent: 18.7, otherPercent: 61.3, minimumPercent: 18.65, maximumPercent: 80.05, countries: [
        { code: 'US', name: 'United States', percent: 18.7, precision: 1, frameIds: ['country'] },
        { code: 'BR', name: 'Brazil', percent: 20, precision: 1, frameIds: ['country'] },
      ] } }
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: true, note: null }))
  const saved = await reviewCreatorResource({ ...approval(null, null), adminViewCountThreshold: 50000,
    adminUsAudiencePercent: 18.7, manualAudienceConfirmed: false, reviewChecklist }, 'reviewer')
  expect(saved).toMatchObject({ approvedAmountCents: 1400, adminUsAudiencePercent: 18.7,
    audienceCheck: { review: { source: 'automatic', percent: 18.7 } } })
})

test('payout schema rejects negative or fractional cents', () => {
  for (const approvedAmountCents of [-1, 1.5, 2_000_000_001]) {
    expect(creatorAdminReviewSchema.safeParse({ ...approval(), approvedAmountCents }).success).toBe(false)
  }
})

test('unchecked requirements do not block approval, with or without a payout penalty', async () => {
  for (const approvedAmountCents of [null, 2000, 3200]) {
    const reviewChecklist = results()
    const saved = await reviewCreatorResource({ ...approval(approvedAmountCents), reviewChecklist })
    expect(saved).toMatchObject({ status: 'approved', approvedAmountCents: approvedAmountCents ?? 3200, reviewChecklist })
  }
})

test('a fully unchecked campaign checklist can be approved and stays unchecked', async () => {
  const terms = defaultCreatorSprintTerms()
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, analyticsScreenshotUrl: 'https://example.com/evidence.png' }
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: false, note: null }))
  expect(await reviewCreatorResource({ ...approval(), reviewChecklist })).toMatchObject({ status: 'approved', approvedAmountCents: 2000, reviewChecklist })
})

test('an open pre-pause checklist can approve exceptions and a reduced payout', async () => {
  const terms = defaultCreatorSprintTerms()
  terms.rules.push(TIKTOK_ANCHOR_REQUIREMENT)
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, analyticsScreenshotUrl: 'https://example.com/evidence.png' }
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1', true).map(({ id }) => ({ id, met: false, note: null }))
  const saved = await reviewCreatorResource({ ...approval(), reviewChecklist })
  expect(saved).toMatchObject({ status: 'approved', approvedAmountCents: 2000,
    reviewChecklist: sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: false, note: null })),
  })
  expect(reviewChecklist.length).toBeGreaterThan(submission.reviewChecklist.length)
})

test('missing current, duplicate, or unknown review items cannot silently pass approval', async () => {
  const terms = defaultCreatorSprintTerms()
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, analyticsScreenshotUrl: 'https://example.com/evidence.png' }
  const items = sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: false, note: null }))
  for (const reviewChecklist of [items.slice(1), [...items, items[0]], [...items, { id: 'unknown', met: false, note: null }]]) {
    await expect(reviewCreatorResource({ ...approval(), reviewChecklist })).rejects.toThrow('Refresh the page and reopen')
  }
  expect(writes).toBe(0)
})

test('scheduled transfers block payout changes, including reset to the calculated amount', async () => {
  submission.approvedAmountCents = 2000
  priorPayments.push({ status: 'pending', amountCents: 700 })
  try {
    await expect(reviewCreatorResource(approval(1800))).rejects.toThrow('Resolve the scheduled payment')
    await expect(reviewCreatorResource(approval(null))).rejects.toThrow('Resolve the scheduled payment')
    expect(writes).toBe(0)
  } finally { priorPayments.pop() }
})


test('scheduling a legacy payment uses the saved adjustment, not the calculated rate', async () => {
  submission = { ...submission, approvedAmountCents: 2000, adminViewCountThreshold: 40000, adminUsAudiencePercent: 30 }
  expect(await createCreatorPayment({ submissionId: 'submission', adminViewCountThreshold: 40000, adminUsAudiencePercent: 30, status: 'pending' })).toMatchObject({ amountCents: 2000 })
  await expect(createCreatorPayment({ submissionId: 'submission', adminViewCountThreshold: 100000, adminUsAudiencePercent: 30, status: 'pending' })).rejects.toThrow('Save the updated payout review')
})

 test('Tier C audience alone can explain a campaign rejection and persists for the creator', async () => {
  const terms = defaultCreatorSprintTerms()
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms }
  const reviewChecklist = [
    ...sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: true, note: null })),
    { id: AUDIENCE_MINIMUM_REJECTION.id, met: false, note: 'Verified Tier 1 audience: 7.4%.' },
  ]
  const saved = await reviewCreatorResource({ ...input(), adminUsAudiencePercent: 7.4, reviewChecklist })
  expect(saved).toMatchObject({ status: 'rejected', reviewChecklist })
 })
 test('legacy submissions also preserve the Tier C audience rejection reason', async () => {
  const reviewChecklist = [
    ...results().map(item => ({ ...item, met: true, note: null })),
    { id: AUDIENCE_MINIMUM_REJECTION.id, met: false, note: null },
  ]
  expect(await reviewCreatorResource({ ...input(), adminUsAudiencePercent: null, reviewChecklist })).toMatchObject({ status: 'rejected', reviewChecklist })
 })


function zeroPayoutReview() {
  const terms = defaultCreatorSprintTerms()
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, analyticsScreenshotUrl: 'https://example.com/evidence.mp4' }
  return { ...approval(null, 'Verified Tier 1 audience is 7.4%, below the campaign minimum.'), adminViewCountThreshold: 20000, adminUsAudiencePercent: 7.4,
    reviewChecklist: sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: true, note: null })) }
}

test('below-minimum audience can be approved at zero with a creator-visible explanation', async () => {
  const review = zeroPayoutReview()
  priorPayments.length = 0
  expect(await reviewCreatorResource(review)).toMatchObject({ status: 'approved', approvedAmountCents: 0, adminUsAudiencePercent: 7.4, reviewNote: review.reviewNote })
})

test('a zero-eligibility approval requires an explanation and cannot grant positive earnings', async () => {
  const review = zeroPayoutReview()
  priorPayments.length = 0
  await expect(reviewCreatorResource({ ...review, reviewNote: ' ' })).rejects.toThrow('Explain why this video receives no payment')
  await expect(reviewCreatorResource({ ...review, approvedAmountCents: 100 })).rejects.toThrow('Eligible views and audience are required')
  expect(writes).toBe(0)
})

test('a zero-payout adjustment cannot erase previously sent payments', async () => {
  const review = zeroPayoutReview()
  await expect(reviewCreatorResource({ ...review, approvedAmountCents: 0 })).rejects.toThrow('cannot be lower than payments already sent')
  expect(priorPayments).toEqual([{ status: 'paid', amountCents: 1300 }])
  expect(writes).toBe(0)
})


test('a fully paid $15 rereview saves unchanged earnings without another payment or explanation', async () => {
  const terms = defaultCreatorSprintTerms()
  terms.milestones = [{ views: 20000, amountCents: 1500 }]
  priorPayments.splice(0, priorPayments.length, { status: 'paid', amountCents: 1500 })
  submission = { ...submission, status: 'in_review', sprintId: 'campaign', sprintTerms: terms, approvedAmountCents: 1500, reviewRequestedAt: new Date(), analyticsScreenshotUrl: 'https://example.com/evidence.mp4' }
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: true, note: null }))
  expect(await reviewCreatorResource({ ...approval(null, null), reviewChecklist })).toMatchObject({ status: 'approved', approvedAmountCents: 1500, reviewRequestedAt: null })
  expect(priorPayments).toEqual([{ status: 'paid', amountCents: 1500 }])
  await expect(createCreatorPayment({ submissionId: 'submission', adminViewCountThreshold: 40000, adminUsAudiencePercent: 30, status: 'pending' })).rejects.toThrow()
})


const detailedTerms = launchCampaignTerms(LAUNCH_CAMPAIGNS.find(campaign => campaign.key === 'detailed-analysis')!)
const mgcTerms = detailedAnalysisVariantTerms(detailedTerms, 'bd0d7a74-3c39-44dd-98ec-21bf6667a714')
for (const [version, terms, amounts] of [
  ['original', detailedTerms, [4000, 7000, 12000]],
  ['MGC', mgcTerms, [3000, 6500, 6500]],
] as const) {
  for (const [index, views] of [50000, 100000, 300000].entries()) {
    test(`${version} admin approval and payment use its saved campaign rates at ${views} views`, async () => {
      priorPayments.length = 0
      const formatId = terms.formats[0].id
      submission = { ...submission, creatorProfileId: 'creator', formatId, sprintId: version, sprintTerms: structuredClone(terms), analyticsScreenshotUrl: 'https://example.com/evidence.mp4' }
      const reviewChecklist = sprintReviewItems(terms, formatId).map(({ id }) => ({ id, met: true, note: null }))
      const saved = await reviewCreatorResource({ ...approval(null, null), adminViewCountThreshold: views, adminUsAudiencePercent: 32, reviewChecklist })
      expect(saved).toMatchObject({ approvedAmountCents: amounts[index], sprintId: version, sprintTerms: terms })
      const payment = await createCreatorPayment({ submissionId: 'submission', adminViewCountThreshold: views, adminUsAudiencePercent: 32, status: 'pending' })
      expect(payment.amountCents).toBe(amounts[index])
    })
  }
}
test('MGC rereview pays only the additional earnings at its own audience-adjusted rate', async () => {
  priorPayments.splice(0, priorPayments.length, { status: 'paid', amountCents: 3000 })
  submission = { ...submission, creatorProfileId: 'creator', formatId: mgcTerms.formats[0].id, sprintId: 'MGC', sprintTerms: structuredClone(mgcTerms), status: 'in_review', approvedAmountCents: 3000, reviewRequestedAt: new Date(), analyticsScreenshotUrl: 'https://example.com/evidence.mp4' }
  const reviewChecklist = sprintReviewItems(mgcTerms, mgcTerms.formats[0].id).map(({ id }) => ({ id, met: true, note: null }))
  expect(await reviewCreatorResource({ ...approval(null, null), adminViewCountThreshold: 100000, adminUsAudiencePercent: 22.5, reviewChecklist })).toMatchObject({ approvedAmountCents: 4225 })
  expect(await createCreatorPayment({ submissionId: 'submission', adminViewCountThreshold: 100000, adminUsAudiencePercent: 22.5, status: 'pending' })).toMatchObject({ amountCents: 1225 })
})


test('MGC approvals protect other pending reservations in the shared original budget', async () => {
  priorPayments.length = 0
  poolBudgetCents = 7000
  otherPendingCents = 1000
  submission = { ...submission, creatorProfileId: 'creator', formatId: mgcTerms.formats[0].id, sprintId: 'MGC', sprintTerms: mgcTerms, analyticsScreenshotUrl: 'https://example.com/evidence.mp4' }
  const reviewChecklist = sprintReviewItems(mgcTerms, mgcTerms.formats[0].id).map(({ id }) => ({ id, met: true, note: null }))
  await expect(reviewCreatorResource({ ...approval(null,null), adminViewCountThreshold:100000, adminUsAudiencePercent:32, reviewChecklist })).rejects.toThrow('pending requests')
  expect(writes).toBe(0)
  otherPendingCents = 500
  expect(await reviewCreatorResource({ ...approval(null,null), adminViewCountThreshold:100000, adminUsAudiencePercent:32, reviewChecklist })).toMatchObject({approvedAmountCents:6500})
})


test('grace-period publishing failures cannot be used as the sole reason to reject a campaign video', async () => {
  const terms = withCampaignPublishingRules(defaultCreatorSprintTerms())
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, createdAt: new Date('2026-11-10T00:00:00Z') }
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1', true).map(item => ({ id: item.id, met: ![CAMPAIGN_ANCHOR_REQUIREMENT, CAMPAIGN_BIO_LINK_REQUIREMENT].includes(item.label), note: null }))
  await expect(reviewCreatorResource({ ...input(), reviewChecklist })).rejects.toThrow('Select at least one rejection reason')
  expect(writes).toBe(0)
})

test('a grace-period campaign video earns its normal rate despite missing the new links', async () => {
  const terms = withCampaignPublishingRules(defaultCreatorSprintTerms())
  submission = { ...submission, sprintId: 'campaign', sprintTerms: terms, createdAt: new Date('2026-11-10T00:00:00Z'), analyticsScreenshotUrl: 'https://example.com/evidence.mp4' }
  priorPayments.length = 0
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1', true).map(item => ({ id: item.id, met: ![CAMPAIGN_ANCHOR_REQUIREMENT, CAMPAIGN_BIO_LINK_REQUIREMENT].includes(item.label), note: null }))
  const saved = await reviewCreatorResource({ ...approval(null, null), adminUsAudiencePercent: 40, reviewChecklist })
  expect(saved).toHaveProperty('approvedAmountCents', sprintPayoutCents(terms, 40000, 40))
  expect(saved).toHaveProperty('reviewChecklist', sprintReviewItems(terms, 'custom-video-v1', false, submission.createdAt).map(item => ({ id: item.id, met: ![CAMPAIGN_ANCHOR_REQUIREMENT, CAMPAIGN_BIO_LINK_REQUIREMENT].includes(item.label), note: null })))
})

test('requesting a replacement preserves the current evidence and pauses admin review', async () => {
  submission = { ...submission, analyticsScreenshotUrl: 'https://example.com/evidence.mp4', analyticsContentType: 'video/mp4' }
  const request = creatorAdminReviewSchema.parse({ resource: 'analytics_video_request', id: submission.id,
    evidenceKey: 'current-evidence', description: '  Show the retention graph.  ',
  })
  const saved = await reviewCreatorResource(request, 'reviewer')
  expect(saved).toMatchObject({
    status: 'pending', analyticsScreenshotUrl: 'https://example.com/evidence.mp4',
    analyticsVideoRequest: { id: expect.any(String), description: 'Show the retention graph.' },
  })
  expect(messages).toEqual([{ submissionId: submission.id, authorRole: 'team', authorUserId: 'reviewer',
    body: 'New analytics video requested:\nShow the retention graph.',
  }])
  await expect(reviewCreatorResource(request)).rejects.toThrow('already been requested')
  await expect(reviewCreatorResource(input())).rejects.toThrow('Wait for the creator')
  expect(writes).toBe(1)
})

test('an outdated admin review cannot request a replacement for a newer recording', async () => {
  submission = { ...submission, analyticsScreenshotUrl: 'https://example.com/evidence.mp4', analyticsContentType: 'video/mp4' }
  await expect(reviewCreatorResource({ resource: 'analytics_video_request', id: submission.id,
    evidenceKey: 'old-evidence', description: 'Show the retention graph.',
  })).rejects.toThrow('recording changed')
  expect(writes).toBe(0)
  expect(messages).toEqual([])
})

test('a replacement rereview uses the current rate, allows publishing overrides, and preserves paid history', async () => {
  const oldTerms = defaultCreatorSprintTerms()
  const rate = (amountCents: number) => ({
    views: 100_000, amountCents,
    audienceRates: [{ audiencePercent: 15, amountCents: 900 }, { audiencePercent: 22.5, amountCents: 1500 }, { audiencePercent: 32, amountCents }, { audiencePercent: 40, amountCents }],
  })
  const savedTerms = { ...oldTerms, replacementPolicy: 'nov14-2026' as const, minimumTier1Percent: 15, maximumTier1Percent: 40, milestones: [rate(2100)] }
  const terms = rereviewRateCard(savedTerms, { ...savedTerms, rules: ['New rules should apply to first submissions'], milestones: [rate(2700)] })
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: id !== 'publishing-bio-link', note: null }))
  const request = { ...approval(null, null), adminViewCountThreshold: 100_000, adminUsAudiencePercent: 60.4, reviewChecklist }
  submission = {
    ...submission, sprintId: 'campaign', sprintTerms: terms, platform: 'TikTok', socialAccountId: 'tiktok-account',
    approvedAmountCents: 1150, reviewRequestedAt: new Date(), analyticsScreenshotUrl: 'https://example.com/evidence.mp4',
    manualReachViewCounts: { storageKey: submission.analyticsStorageKey, reach: 73_000, views: 100_000 },
    bioLinkCheck: { status: 'needs_review' },
  }
  priorPayments.splice(0, priorPayments.length, { status: 'paid', amountCents: 1150 })
  expect(terms.rules).toEqual(savedTerms.rules)
  expect(sprintPayoutCents(savedTerms, 100_000, 60.4)).toBe(2100)
  const original = { ...submission }
  const unverified = await reviewCreatorResource(request)
  expect(unverified).toMatchObject({ status: 'approved', approvedAmountCents: 2700 })
  submission = original
  const missing = await reviewCreatorResource({ ...request, bioLinkConfirmedMissing: true })
  expect(missing).toMatchObject({ approvedAmountCents: 2295 })
  submission = original
  submission = { ...original, bioLinkCheck: { status: 'missing' } }
  const reducedRequest = { ...request, approvedAmountCents: 2009, reviewNote: 'Reduced payout because the Mogging link was missing.' }
  await expect(reviewCreatorResource({ ...reducedRequest, reviewNote: '  ' })).rejects.toThrow('Explain the payout adjustment')
  const missingPublishingRules = reviewChecklist.map(item => item.id === 'publishing-anchor' ? { ...item, met: false } : item)
  const reduced = await reviewCreatorResource({ ...reducedRequest, approvedAmountCents: null, payoutReductionPercent: 25, reviewChecklist: missingPublishingRules })
  expect(reduced).toMatchObject({ status: 'approved', approvedAmountCents: 2009, reviewNote: reducedRequest.reviewNote })
  expect(submission.reviewChecklist).toContainEqual({ id: 'publishing-bio-link', met: false, note: null })
  expect(submission.reviewChecklist).toContainEqual({ id: 'publishing-anchor', met: false, note: null })
  submission = { ...original, bioLinkCheck: { status: 'verified' } }
  const anchorOnly = await reviewCreatorResource({
    ...reducedRequest, reviewChecklist: missingPublishingRules, reviewNote: 'Reduced payout because the TikTok anchor was missing.',
  })
  expect(anchorOnly).toMatchObject({ status: 'approved', approvedAmountCents: 2009 })
  submission = { ...original, bioLinkCheck: { status: 'missing' },
    manualReachViewCounts: { storageKey: original.analyticsStorageKey, reach: 11_100, views: 129_700 } }
  const lowReach = await reviewCreatorResource({
    ...reducedRequest, approvedAmountCents: null, payoutReductionPercent: 25, adminViewCountThreshold: 129_700, adminUsAudiencePercent: 68.8, bioLinkConfirmedMissing: true, reviewChecklist: missingPublishingRules,
  })
  expect(lowReach).toMatchObject({
    status: 'approved', approvedAmountCents: 2009,
    audienceCheck: { review: { viewerRatio: 11_100 / 129_700 } },
  })
  submission = { ...original, status: 'pending', approvedAmountCents: null, reviewRequestedAt: null, bioLinkCheck: { status: 'missing' },
    manualReachViewCounts: { storageKey: original.analyticsStorageKey, reach: 11_100, views: 129_700 } }
  priorPayments.length = 0
  const firstSubmission = { ...submission }
  const manualOverride = await reviewCreatorResource({
    ...reducedRequest, approvedAmountCents: 2025, adminViewCountThreshold: 129_700, adminUsAudiencePercent: 68.8,
    bioLinkConfirmedMissing: true, reviewChecklist: missingPublishingRules,
  })
  expect(manualOverride).toMatchObject({ status: 'approved', approvedAmountCents: 2025, reviewNote: reducedRequest.reviewNote })
  submission = firstSubmission

  const firstReduction = await reviewCreatorResource({
    ...reducedRequest, approvedAmountCents: null, payoutReductionPercent: 25, adminViewCountThreshold: 129_700, adminUsAudiencePercent: 68.8, bioLinkConfirmedMissing: true, reviewChecklist: missingPublishingRules,
  })
  expect(firstReduction).toMatchObject({ status: 'approved', approvedAmountCents: 1721 })
  submission = firstSubmission
  const tierC = await reviewCreatorResource({
    ...request, adminViewCountThreshold: 129_700, adminUsAudiencePercent: 19, bioLinkConfirmedMissing: true, reviewNote: reducedRequest.reviewNote, reviewChecklist: missingPublishingRules,
  })
  expect(tierC).toMatchObject({ status: 'approved', approvedAmountCents: 765 })
  priorPayments.push({ status: 'paid', amountCents: 1150 })

  submission = original
  const verified = await reviewCreatorResource({ ...request, reviewChecklist: reviewChecklist.map(item => ({ ...item, met: true })) })
  expect(verified).toMatchObject({ approvedAmountCents: 2700 })
  expect(priorPayments).toEqual([{ status: 'paid', amountCents: 1150 }])
})

test('manual bio verification overrides an automatic missing result on saved campaign rules', async () => {
  const terms = withCampaignPublishingRules({
    ...defaultCreatorSprintTerms(),
    replacementPolicy: 'nov14-2026',
    minimumTier1Percent: 15,
    milestones: [{ views: 20_000, amountCents: 500, audienceRates: [
      { audiencePercent: 15, amountCents: 150 }, { audiencePercent: 22.5, amountCents: 250 },
      { audiencePercent: 32, amountCents: 500 },
    ] }],
  })
  const formatId = 'custom-video-v1'
  const reviewItems = sprintReviewItems(terms, formatId)
  const bioItem = reviewItems.find(item => item.label === CAMPAIGN_BIO_LINK_REQUIREMENT)!
  expect(bioItem.id).toStartWith('sprint-rule-')
  const pending = {
    ...submission, sprintId: 'campaign', sprintTerms: terms, formatId, status: 'pending',
    approvedAmountCents: null, analyticsScreenshotUrl: 'https://example.com/evidence.mp4',
    manualReachViewCounts: { storageKey: submission.analyticsStorageKey, reach: 16_000, views: 23_100 },
    bioLinkCheck: { status: 'missing' },
  }
  const reviewChecklist = reviewItems.map(({ id }) => ({ id, met: id !== bioItem.id, note: null }))
  const request = { ...approval(null, null), adminViewCountThreshold: 23_100, adminUsAudiencePercent: 25.3, reviewChecklist }
  priorPayments.length = 0

  submission = { ...pending }
  expect(await reviewCreatorResource(request)).toMatchObject({ approvedAmountCents: 213 })

  submission = { ...pending }
  const verifiedChecklist = reviewChecklist.map(item => item.id === bioItem.id ? { ...item, met: true } : item)
  const verified = await reviewCreatorResource({ ...request, reviewChecklist: verifiedChecklist })
  expect(verified).toMatchObject({ approvedAmountCents: 250 })
  expect(submission.reviewChecklist).toContainEqual({ id: bioItem.id, met: true, note: null })
})

test('campaign approval uses rounded counts read from the current recording and honors reviewer overrides', async () => {
  const terms = { ...defaultCreatorSprintTerms(), replacementPolicy: 'nov14-2026' as const,
    minimumTier1Percent: 15, maximumTier1Percent: 40, milestones: [{
      views: 20_000, amountCents: 400, audienceRates: [
        { audiencePercent: 15, amountCents: 200 },
        { audiencePercent: 22.5, amountCents: 300 },
        { audiencePercent: 32, amountCents: 400 },
      ],
    }] }
  const check = { version: 1, storageKey: submission.analyticsStorageKey, status: 'verified', percent: 62.7, minimumPercent: 62.7, maximumPercent: 62.7,
    metrics: { totalViewers: 32_100, totalViews: 42_900, totalViewsExact: false },
    metricsVerified: { totalViewers: false, totalViews: false, totalViewsExact: false } }
  const pending = { ...submission, sprintId: 'campaign', sprintTerms: terms, analyticsScreenshotUrl: 'https://example.com/evidence.mp4' }
  const reviewChecklist = sprintReviewItems(terms, 'custom-video-v1').map(({ id }) => ({ id, met: true, note: null }))
  const request = { ...approval(null, null), adminViewCountThreshold: 42_900, adminUsAudiencePercent: 62.7, manualAudienceConfirmed: false, reviewChecklist }
  priorPayments.length = 0

  submission = { ...pending, audienceCheck: { ...check, metrics: { ...check.metrics, totalViewers: null } } }
  await expect(reviewCreatorResource(request)).rejects.toThrow('did not yield usable Total Viewers and Views')
  expect(writes).toBe(0)

  submission = { ...pending, audienceCheck: check }
  const automatic = await reviewCreatorResource(request)
  expect(automatic).toMatchObject({ approvedAmountCents: 400, adminViewCountThreshold: 42_900,
    audienceCheck: { review: { viewsSource: 'automatic', viewerRatio: 32_100 / 42_900 } } })

  submission = { ...pending, audienceCheck: check,
    manualReachViewCounts: { storageKey: check.storageKey, reach: 16_000, views: 40_000 } }
  const manual = await reviewCreatorResource({ ...request, adminViewCountThreshold: 40_000, approvedAmountCents: 275, reviewNote: 'Reviewer adjusted earnings.' })
  expect(manual).toMatchObject({ approvedAmountCents: 275, adminViewCountThreshold: 40_000,
    audienceCheck: { review: { viewsSource: 'manual', viewerRatio: 0.4 } } })
})

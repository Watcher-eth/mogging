import { beforeEach, expect, mock, test } from 'bun:test'
import * as schema from '@/lib/db/schema'

let previousPost: any = null
const accountId = '00000000-0000-4000-8000-000000000005'
let publishingAccount: any
let uploadExists = true
let sprintActive = true
let pendingBudgetCents = 0
let observations: any[] = []
const now = new Date()
const sprint = { id: '00000000-0000-4000-8000-000000000004', status: 'published', startsAt: new Date(now.getTime()-86400000), endsAt: new Date(now.getTime()+86400000), updatedAt: now, budgetCents: 10000, terms: { milestones: [{ views: 20000, amountCents: 1000 }], minimumTier1Percent: 20, maximumTier1Percent: 40, platforms: ['tiktok', 'instagram'] as ('tiktok' | 'instagram')[], rules: ['Keep public'], formats: [{ id: 'general-creator-video-v1', name: 'Video', shortDescription: 'Show Mogging', active: true, elements: [{ title: 'Hook', detail: 'Introduce the app' }], requirements: ['Keep public'], notAllowed: [] }] } }
let inserted: any[] = []
let updates: any[] = []
let verified: any[] = []
mock.module('@/lib/db', () => ({ schema, db: {
  query: { creatorProfiles: { findFirst: async () => ({ id: 'creator' }) }, creatorSocialAccounts: { findFirst: async () => publishingAccount, findMany: async () => publishingAccount?.platform === 'tiktok' ? [publishingAccount] : [] }, creatorSprints: { findFirst: async () => ({ ...sprint, status: sprintActive ? 'published' : 'ended' }) } },
  transaction: async (fn: any) => fn({ execute: async () => [{ id: sprint.id, budget_cents: sprint.budgetCents, terms: sprint.terms, cents: 0, committed: 0, pending: pendingBudgetCents }], query: { creatorSubmissions: { findFirst: async () => previousPost } }, select: () => ({ from: (table: unknown) => ({ where: () => ({ for: async () => table === schema.accounts ? [{ access_token: 'fixture-token', scope: 'user.info.basic video.list', expires_at: 2_147_483_647 }] : [sprint], then: (resolve: any) => resolve([{ cents: 0 }]) }) }) }), insert: (table: unknown) => ({ values: (values: any) => { (table === schema.creatorSubmissionUpdates ? updates : inserted).push(values); return { returning: async () => [{ id: 'submission', ...values }], onConflictDoNothing: async () => { if (table === schema.creatorVideoObservations) observations.push(values) } } } }) }),
  insert: () => ({ values: (values: any) => { inserted.push(values); return { returning: async () => [{ id: 'submission', ...values }] } } }),
} }))
mock.module('@/lib/creator/attribution', () => ({ ensureCreatorTrackingLink: async () => null, creatorReferralHandle: (value: string) => value }))
mock.module('@/lib/storage/videos', () => ({
  creatorAssetPublicUrl: (key: string) => `https://media.example/${key}`,
  verifyCreatorRecordingUpload: async (...args: any[]) => { verified.push(args); if (!uploadExists) throw new Error('Incomplete upload') },
}))
const { createCreatorSubmission } = await import('./service')
const input = {
  sprintId: sprint.id, usAudiencePercent: 40,
  formatId: 'general-creator-video-v1', requirementsConfirmed: true as const,
  postUrl: 'https://www.tiktok.com/@nate/video/123',
  analyticsVideoUrl: 'https://untrusted.example/recording.mp4',
  analyticsPhysicalRecordingConfirmed: true as const,
  analyticsStorageKey: 'creators/user/submission-analytics/00000000-0000-4000-8000-000000000001.mp4',
  analyticsContentType: 'video/mp4' as const, analyticsSizeBytes: 100, viewCountThreshold: 40000 as const,
}
beforeEach(() => { publishingAccount = { id: accountId, creatorProfileId: 'creator', platform: 'tiktok', handle: 'nate', followers: { source: 'public', count: 999, checkedAt: now.toISOString() } }; previousPost = null; inserted = []; updates = []; verified = []; uploadExists = true; sprintActive = true; pendingBudgetCents = 0 })
test('completed video evidence is checked and its URL comes from owned storage', async () => {
  const submission = await createCreatorSubmission('user', input)
  expect(verified).toEqual([[input.analyticsStorageKey, 100, 'video/mp4']])
  expect(submission.analyticsScreenshotUrl).toBe(`https://media.example/${input.analyticsStorageKey}`)
  expect(inserted).toHaveLength(1)
  expect(updates).toMatchObject([{ submissionId: 'submission', type: 'submitted' }])
})
test('missing or incomplete uploads cannot create submissions', async () => {
  uploadExists = false
  await expect(createCreatorSubmission('user', input)).rejects.toThrow('complete physical analytics recording')
  expect(inserted).toHaveLength(0)
})
test('screenshots and missing physical recording confirmation are rejected', async () => {
  for (const patch of [{ analyticsContentType: 'image/png' }, { analyticsPhysicalRecordingConfirmed: false }]) {
    await expect(createCreatorSubmission('user', { ...input, ...patch } as any)).rejects.toThrow()
  }
  expect(verified).toHaveLength(0)
  expect(inserted).toHaveLength(0)
})
test('another user’s upload, account evidence, images, and malformed paths cannot be submitted', async () => {
  for (const key of [input.analyticsStorageKey.replace('/user/', '/other/'), input.analyticsStorageKey.replace('submission-analytics', 'account-analytics'), input.analyticsStorageKey.replace('.mp4', '.png'), 'creators/user/submission-analytics/../recording.mp4']) {
    await expect(createCreatorSubmission('user', { ...input, analyticsStorageKey: key })).rejects.toThrow('Invalid analytics recording upload')
  }
  expect(verified).toHaveLength(0)
  expect(inserted).toHaveLength(0)
})

test('closed sprints cannot accept new submissions', async () => { sprintActive = false; await expect(createCreatorSubmission('user', input)).rejects.toThrow('active campaign'); expect(inserted).toHaveLength(0) })
test('a submission stores a snapshot of campaign terms', async () => { const submission = await createCreatorSubmission('user', input); expect(submission.sprintId).toBe(sprint.id); expect(submission.sprintTerms).toEqual(sprint.terms) })

test('posts below 20,000 views cannot be inserted or trigger recording verification', async () => {
  for (const viewCountThreshold of [0, 4999, 19999]) {
    await expect(createCreatorSubmission('user', { ...input, viewCountThreshold })).rejects.toThrow(/minimum views|at least 20,000 views/)
  }
  expect(inserted).toHaveLength(0)
  expect(verified).toHaveLength(0)
})
test('exactly 20,000 views meets the submission minimum', async () => {
  await createCreatorSubmission('user', { ...input, viewCountThreshold: 20000 })
  expect(inserted).toHaveLength(1)
})

test('submission does not require or invent a publication timestamp', async () => {
  const submission = await createCreatorSubmission('user', input)
  expect(submission.postedAt).toBeNull()
})
test('legacy clients can submit old posts without a publication-age restriction', async () => {
  await createCreatorSubmission('user', { ...input, postedAt: '2020-01-01T00:00:00.000Z' } as any)
  expect(inserted).toHaveLength(1)
  expect(inserted[0].postedAt).toEqual(new Date('2020-01-01T00:00:00.000Z'))
})


test('a connected Instagram account can submit a Reel with verified recording evidence', async () => {
  publishingAccount = { ...publishingAccount, platform: 'instagram', followers: { source: 'public', count: 50000, checkedAt: now.toISOString() } }
  const postUrl = 'https://www.instagram.com/creator/reel/AbC123/?igsh=abc'
  const submission = await createCreatorSubmission('user', { ...input, postUrl, socialAccountId: '00000000-0000-4000-8000-000000000005' })
  expect(submission.platform).toBe('Instagram Reels')
  expect(submission.postUrl).toBe(postUrl)
  expect(submission.socialAccountId).toBe('00000000-0000-4000-8000-000000000005')
  expect(verified).toHaveLength(1)
})

test('tracking variants of an existing video cannot create a second submission', async () => {
  previousPost = { id: 'original', postKey: 'tiktok:123' }
  await expect(createCreatorSubmission('user', { ...input, postUrl: input.postUrl + '?tracking=new' })).rejects.toMatchObject({ status: 409 })
  expect(inserted).toHaveLength(0)
})
test('new submissions retain the original URL and store a stable video identity', async () => {
  const postUrl = input.postUrl + '?tracking=new'
  const submission = await createCreatorSubmission('user', { ...input, postUrl })
  expect(submission.postUrl).toBe(postUrl)
  expect(submission.postKey).toBe('tiktok:123')
})


test('1K+ TikTok accounts can submit with optional anchors without joining or linking', async () => {
  publishingAccount.followers.count = 50000
  const submission = await createCreatorSubmission('user', input)
  expect(submission.socialAccountId).toBe(accountId)
  expect(submission.sprintTerms).toEqual(sprint.terms)
  expect(verified).toHaveLength(1)
  expect(inserted).toHaveLength(1)
})
test('unknown follower counts no longer block submissions, but publishing-account ownership still does', async () => {
  publishingAccount.followers = null
  await createCreatorSubmission('user', input)
  expect(inserted).toHaveLength(1)
  publishingAccount.handle = 'other'
  await expect(createCreatorSubmission('user', { ...input, socialAccountId: accountId })).rejects.toThrow('account that published')
  await expect(createCreatorSubmission('user', input)).rejects.toThrow('Connect the TikTok account')
  expect(inserted).toHaveLength(1)
})
test('self-reported follower ranges never make anchors mandatory', async () => {
  for (const range of ['under_1k','1k_5k','10k_plus']) {
    publishingAccount.followers = { source:'self_reported',range,checkedAt:now.toISOString() }
    const submission = await createCreatorSubmission('user', input)
    expect(submission.sprintTerms).toEqual(sprint.terms)
  }
})
test('subsequent posts can also submit without anchor confirmation with optional anchors', async () => {
  publishingAccount.followers.count = 1000
  await createCreatorSubmission('user', input)
  await createCreatorSubmission('user', { ...input, postUrl:'https://www.tiktok.com/@nate/video/124' })
  expect(inserted).toHaveLength(2)
  for (const post of inserted) expect(post.sprintTerms).toEqual(sprint.terms)
})


test('pending requests block a new video whose automatic payout no longer fits', async () => {
  pendingBudgetCents = 9500
  await expect(createCreatorSubmission('user', input)).rejects.toThrow('Not enough campaign budget')
  expect(inserted).toHaveLength(0)
  pendingBudgetCents = 9000
  expect(await createCreatorSubmission('user',input)).toHaveProperty('sprintId',sprint.id)
})

test('TikTok views are verified from the authorized video and persisted without a creator-entered count', async () => {
  const previousFlag = process.env.TIKTOK_CREATOR_VIDEO_SCOPE_ENABLED
  const realFetch = globalThis.fetch
  process.env.TIKTOK_CREATOR_VIDEO_SCOPE_ENABLED = 'true'
  publishingAccount = { ...publishingAccount, connectionMethod: 'oauth', providerAccountId: 'fixture-open-id' }
  observations = []
  const createTime = Math.floor(Date.now() / 1000)
  globalThis.fetch = (async (_url, request) => {
    expect(JSON.parse(String(request?.body)).filters.video_ids).toEqual(['123'])
    return Response.json({ error: { code: 'ok' }, data: { videos: [{ id: '123', create_time: createTime, view_count: 29000, like_count: 200 }] } })
  }) as typeof fetch
  try {
    const submission = await createCreatorSubmission('user', { ...input, viewCountThreshold: undefined })
    expect(submission.viewCountThreshold).toBe(29000)
    expect(submission.postedAt).toEqual(new Date(createTime * 1000))
    expect(submission.audienceCheck?.tiktokViewsAtSubmission).toBe(29000)
    expect(observations).toMatchObject([{ source: 'tiktok_api', postKey: 'tiktok:123', views: 29000, likes: 200 }])
  } finally {
    globalThis.fetch = realFetch
    if (previousFlag === undefined) delete process.env.TIKTOK_CREATOR_VIDEO_SCOPE_ENABLED
    else process.env.TIKTOK_CREATOR_VIDEO_SCOPE_ENABLED = previousFlag
  }
})


test('a manual TikTok account can submit recording evidence with OAuth enabled', async () => {
  const previousFlag = process.env.TIKTOK_CREATOR_VIDEO_SCOPE_ENABLED
  process.env.TIKTOK_CREATOR_VIDEO_SCOPE_ENABLED = 'true'
  publishingAccount = { ...publishingAccount, connectionMethod: 'manual' }
  try {
    const submission = await createCreatorSubmission('user', input)
    expect(submission.socialAccountId).toBe(accountId)
    expect(submission.viewCountThreshold).toBe(input.viewCountThreshold)
    expect(submission.audienceCheck?.tiktokViewsAtSubmission).toBeUndefined()
    expect(verified).toHaveLength(1)
  } finally {
    if (previousFlag === undefined) delete process.env.TIKTOK_CREATOR_VIDEO_SCOPE_ENABLED
    else process.env.TIKTOK_CREATOR_VIDEO_SCOPE_ENABLED = previousFlag
  }
})

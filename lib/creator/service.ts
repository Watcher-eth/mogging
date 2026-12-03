import { creatorTikTokAnalyticsEnabled } from './tiktok-permissions'
import { fetchSubmittedTikTokVideo, saveTikTokObservation } from './tiktok-video-observations'
import { checkSubmissionBioLink } from './bio-link-checks'
import { hasPreferredPayout, withPreferredPayout } from './preferred-payout'
import { campaignSubmissionPlatforms, isFacialSubmissionWaitingForReview, withAnchorRequirement } from './facial-campaign-update'
import { unstable_cache } from 'next/cache'
import { queuedAudienceCheck } from './audience-check'
import { creatorRetainerTerms } from './retainer'
import { lockCampaignBudget, requireSubmissionBudget } from './campaign-budget-service'
import { requestedIncrementCents } from './campaign-budget-state'
import { canSeeCampaign } from './campaign-access'
import { attributeNewCreator } from './creator-referrals'
import { rereviewAssignment } from './rereview-campaign'
import { submissionRereviewRestriction } from './rereview-window'
import { getCreatorSubmissionUpdates, recordSubmissionUpdate } from './submission-updates'
import { resolveCreatorPostLink, rethrowCreatorPostConflict } from './post-identity'
import { accountFollowers, followersFromOAuth, publishingTikTokHandle } from './tiktok-anchor'
import { resolveTikTokFollowers } from './tiktok-followers'
import { submissionUnreadCount } from '@/lib/creator/submission-messages'
import { sprintPayoutCents, sprintPhase, sprintFormat } from './sprints'
import type { TikTokUserInfo } from '@/lib/auth/tiktok-api'
import { creatorAssetPublicUrl, verifyCreatorRecordingUpload } from '@/lib/storage/videos'
import { and, desc, eq, getTableColumns, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { db, schema } from '@/lib/db'
import { env } from '@/lib/env'
import { creatorReferralHandle, ensureCreatorTrackingLink } from '@/lib/creator/attribution'
import { captionContainsCreatorCode } from './post-guidance'
import { minimumSubmissionViews } from './validation'
import { canUseCreatorBankTransfer, hasCreatorPayoutMethod } from './money'

export { creatorProfileSchema, creatorSubmissionSchema, creatorSocialAccountSchema } from './validation'
import { creatorSubmissionAnalyticsSchema, type CreatorSubmissionAnalyticsInput, creatorSubmissionSchema, creatorPostPlatform, creatorPostPlatformLabels, type CreatorProfileInput, type CreatorSubmissionInput, type CreatorSocialAccountInput } from './validation'

export type CreatorTikTokOAuthInput = {
  accessToken: string
  expiresIn?: number
  openId: string
  refreshToken?: string
  scope?: string
  tokenType?: string
  profile: TikTokUserInfo
}

export const creatorDashboardViews = ['accounts', 'submissions', 'money', 'setup', 'submit', 'profile', 'overview'] as const
type CreatorDashboardView = Exclude<typeof creatorDashboardViews[number], 'money' | 'setup'>

export async function getCreatorMoneyDashboard(userId: string) {
  const row = await db.query.creatorProfiles.findFirst({
    where: eq(schema.creatorProfiles.userId, userId),
    with: {
      submissions: {
        columns: {
          id: true, title: true, platform: true, postUrl: true, status: true, createdAt: true,
          sprintId: true, approvedAmountCents: true, referralSharePercent: true, campaignPayoutCorrected: true,
          adminViewCountThreshold: true, adminUsAudiencePercent: true,
        },
        where: eq(schema.creatorSubmissions.isDraft, false),
        orderBy: [desc(schema.creatorSubmissions.createdAt)],
      },
      payments: { orderBy: [desc(schema.creatorPayments.createdAt)] },
      payoutRequests: { orderBy: [desc(schema.creatorPayoutRequests.requestedAt)], limit: 100 },
    },
  })
  if (!row) return { profile: null, submissions: [], payments: [], payoutRequests: [] }
  const { submissions, payments, payoutRequests, ...profile } = row
  const [incomingReferral] = await db.select({ name: schema.creatorProfiles.displayName, percent: schema.creatorReferrals.payoutSharePercent })
    .from(schema.creatorReferrals).innerJoin(schema.creatorProfiles, eq(schema.creatorProfiles.id, schema.creatorReferrals.inviterId))
    .where(and(eq(schema.creatorReferrals.inviteeId, profile.id), sql`${schema.creatorReferrals.payoutSharePercent} > 0`)).limit(1)
  return { profile, submissions, payments, payoutRequests, incomingReferral: incomingReferral ?? null }
}

export async function getCreatorSetupStatus(userId: string) {
  const profile = schema.creatorProfiles
  const [row] = await db.select({
    paymentOption: profile.paymentOption, paypalEmail: profile.paypalEmail, cryptoNetwork: profile.cryptoNetwork,
    cryptoWalletAddress: profile.cryptoWalletAddress, bankTransferDetails: profile.bankTransferDetails,
    accountConnected: sql<boolean>`exists (select 1 from creator_social_accounts a where a.creator_profile_id = ${profile.id})`,
    firstPostSubmitted: sql<boolean>`exists (select 1 from creator_submissions s where s.creator_profile_id = ${profile.id} and not s.is_draft)`,
  }).from(profile).where(eq(profile.userId, userId)).limit(1)
  return {
    setup: {
      accountConnected: row?.accountConnected ?? false,
      firstPostSubmitted: row?.firstPostSubmitted ?? false,
      payoutConfigured: hasCreatorPayoutMethod(row),
    },
  }
}

const readCreatorCommunityMetrics = unstable_cache(getCreatorCommunityMetrics, ['creator-community-metrics-v1'], { revalidate: 60 })

export async function getCreatorDashboard(userId: string, view?: CreatorDashboardView | 'ledger') {
  const overview = view === 'overview'
  const useLedger = !view || view === 'submissions' || view === 'ledger' || overview
  const useAccounts = view !== 'ledger' && view !== 'profile'
  const communityMetricsPromise = view ? undefined : readCreatorCommunityMetrics()
  const profile = await getCreatorProfile(userId)
  const featureFlags = {
    creatorAccountRequiredForSubmission: env.CREATOR_ACCOUNT_REQUIRED_FOR_SUBMISSION,
    tiktokAnalyticsEnabled: creatorTikTokAnalyticsEnabled(),
  }
  if (!profile) return { profile: null, submissions: [], payments: [], payoutRequests: [], updates: [], socialAccounts: [], communityMetrics: await communityMetricsPromise, featureFlags }

  const post = schema.creatorSubmissions
  const { bioLinkCheck: _bioLinkCheck, ...submissionColumns } = getTableColumns(post)
  const payment = schema.creatorPayments
  const submissionFilter = and(eq(post.creatorProfileId, profile.id), eq(post.isDraft, false))
  const overviewSubmissions = {
    id: post.id, title: post.title, caption: post.caption, platform: post.platform,
    postUrl: post.postUrl, videoUrl: post.videoUrl, status: post.status, reviewNote: post.reviewNote,
    createdAt: post.createdAt, updatedAt: post.updatedAt, reviewRequestedAt: post.reviewRequestedAt,
    adminViewCountThreshold: post.adminViewCountThreshold, viewCountThreshold: post.viewCountThreshold,
  }
  const overviewPayments = {
    id: payment.id, submissionId: payment.submissionId, status: payment.status, paidAt: payment.paidAt,
    payoutRequestId: payment.payoutRequestId, currency: payment.currency, amountCents: payment.amountCents,
    creatorReferralAwardId: payment.creatorReferralAwardId, bonusSprintId: payment.bonusSprintId, bonusKey: payment.bonusKey,
  }
  const [submissions, payments, socialAccounts, communityMetrics, payoutRequests, updates, approvedCount] = await Promise.all([
    overview ? db.select(overviewSubmissions).from(post).where(submissionFilter).orderBy(desc(post.createdAt))
      : useLedger ? db.select({ ...submissionColumns, unreadMessages: submissionUnreadCount('creator') })
        .from(post).where(submissionFilter).orderBy(desc(post.createdAt)) : [],
    overview ? db.select(overviewPayments).from(payment).where(eq(payment.creatorProfileId, profile.id)).orderBy(desc(payment.createdAt))
      : useLedger ? db.query.creatorPayments.findMany({
      where: eq(schema.creatorPayments.creatorProfileId, profile.id),
      orderBy: [desc(schema.creatorPayments.createdAt)],
    }) : [],
    useAccounts ? db.query.creatorSocialAccounts.findMany({
      where: eq(schema.creatorSocialAccounts.creatorProfileId, profile.id),
      orderBy: [desc(schema.creatorSocialAccounts.createdAt)],
      with: { trackingLink: true },
    }) : [],
    communityMetricsPromise,
    !view ? db.query.creatorPayoutRequests.findMany({ where: eq(schema.creatorPayoutRequests.creatorProfileId, profile.id), orderBy: [desc(schema.creatorPayoutRequests.requestedAt)], limit: 100 }) : [],
    !view || overview ? getCreatorSubmissionUpdates(profile.id) : [],
    view === 'submit' ? db.select({ id: schema.creatorSubmissions.id }).from(schema.creatorSubmissions)
      .where(and(submissionFilter, inArray(post.status, ['approved', 'paid']))).limit(5).then(rows => rows.length) : undefined,
  ])

  const socialAccountsWithLinks = await Promise.all(socialAccounts.map(async (account) => {
    account = { ...account, followers: account.platform === 'tiktok' ? accountFollowers(account) : null }
    const handle = creatorReferralHandle(account.handle)
    if (!handle) return { ...account, trackingLink: null }
    if (account.trackingLink?.isActive && account.trackingLink.publicUrl === `https://www.mogging.com/r/${handle}`) return account
    return { ...account, trackingLink: await ensureCreatorTrackingLink(account.id) }
  }))

  const snapshot = { profile, submissions, payments, payoutRequests, updates, socialAccounts: socialAccountsWithLinks, communityMetrics, featureFlags, approvedCount }
  type Submission = (typeof submissions)[number]
  type LedgerPost = Pick<typeof post.$inferSelect, keyof typeof submissionColumns>
  const isLedgerPost = (item: Submission): item is LedgerPost => 'postKey' in item
  if (!featureFlags.tiktokAnalyticsEnabled || overview || !submissions.some(item => isLedgerPost(item) && item.postKey?.startsWith('tiktok:'))) return snapshot
  const observations = schema.creatorVideoObservations
  const latest = await db.selectDistinctOn([observations.submissionId], { id: observations.submissionId, views: observations.views, measuredAt: observations.measuredAt })
    .from(observations).innerJoin(schema.creatorSubmissions, eq(schema.creatorSubmissions.id, observations.submissionId))
    .where(and(eq(schema.creatorSubmissions.creatorProfileId, profile.id), eq(observations.source, 'tiktok_api')))
    .orderBy(observations.submissionId, desc(observations.observedAt))
  const byId = new Map(latest.map(item => [item.id, item]))
  const hydrated = await Promise.all(submissions.map(async submission => {
    const metric = byId.get(submission.id)
    if (!metric || !isLedgerPost(submission) || !submission.sprintId) return submission
    const rereview = isSubmissionRereview(submission)
    const requested = Boolean(submission.analyticsVideoRequest)
    const eligible = !submission.reviewRequestedAt
      && (!submission.analyticsScreenshotUrl || ['approved', 'paid', 'rejected'].includes(submission.status))
      && !payments.some(payment => payment.submissionId === submission.id && ['pending', 'processing'].includes(payment.status))
    const milestone = rereview ? nextTikTokRereviewMilestone(submission, metric.views) : metric.views >= minimumSubmissionViews(submission.sprintTerms)
    const ready = requested || Boolean(eligible && milestone && (!rereview || !await submissionRereviewRestriction(db, submission.id, submission.sprintId, new Date())))
    return { ...submission, tiktokMetrics: { views: metric.views, measuredAt: metric.measuredAt, ready, rereview } }
  }))
  return { ...snapshot, submissions: hydrated }
}

async function getCreatorCommunityMetrics() {
  const [viewMetrics, paymentMetrics, submissionMetrics] = await Promise.all([
    db
      .select({
        totalQualifiedViews: sql<number>`coalesce(sum(${schema.creatorAttributionMetrics.qualifiedViews}), 0)::float8`,
        totalFirstTimePaidCustomers: sql<number>`coalesce(sum(${schema.creatorAttributionMetrics.firstTimePaidCustomers}), 0)::float8`,
      })
      .from(schema.creatorAttributionMetrics),
    db
      .select({
        totalPaidCents: sql<number>`coalesce(sum(${schema.creatorPayments.amountCents}), 0)::float8`,
        paidCreators: sql<number>`count(distinct ${schema.creatorPayments.creatorProfileId})::int`,
      })
      .from(schema.creatorPayments)
      .where(eq(schema.creatorPayments.status, 'paid')),
    db
      .select({ approvedSubmissions: sql<number>`count(*)::int` })
      .from(schema.creatorSubmissions)
      .where(or(eq(schema.creatorSubmissions.status, 'approved'), eq(schema.creatorSubmissions.status, 'paid'))),
  ])

  return {
    totalQualifiedViews: viewMetrics[0]?.totalQualifiedViews || 0,
    totalFirstTimePaidCustomers: viewMetrics[0]?.totalFirstTimePaidCustomers || 0,
    totalPaidCents: paymentMetrics[0]?.totalPaidCents || 0,
    paidCreators: paymentMetrics[0]?.paidCreators || 0,
    approvedSubmissions: submissionMetrics[0]?.approvedSubmissions || 0,
  }
}

export function getCreatorProfile(userId: string) {
  return db.query.creatorProfiles.findFirst({
    where: eq(schema.creatorProfiles.userId, userId),
  })
}

export async function saveCreatorProfile(userId: string, input: CreatorProfileInput) {
  const values = {
    userId,
    displayName: input.displayName,
    socialHandle: input.socialHandle || null,
    paymentOption: input.paymentOption,
    paypalEmail: input.paymentOption === 'paypal' ? input.paypalEmail : null,
    paypalMeUrl: input.paymentOption === 'paypal' ? input.paypalMeUrl || null : null,
    cryptoNetwork: input.paymentOption === 'crypto' ? input.cryptoNetwork : null,
    cryptoWalletAddress: input.paymentOption === 'crypto' ? input.cryptoWalletAddress : null,
    bankTransferDetails: input.paymentOption === 'bank_transfer' ? input.bankTransferDetails : null,
    updatedAt: new Date(),
  } as const

  return db.transaction(async tx => {
    if (input.paymentOption === 'bank_transfer') {
      const [existing] = await tx.select().from(schema.creatorProfiles).where(eq(schema.creatorProfiles.userId, userId)).for('update')
      const [submissions, payments] = existing ? await Promise.all([
        tx.query.creatorSubmissions.findMany({ where: eq(schema.creatorSubmissions.creatorProfileId, existing.id) }),
        tx.query.creatorPayments.findMany({ where: eq(schema.creatorPayments.creatorProfileId, existing.id) }),
      ]) : [[], []]
      if (!canUseCreatorBankTransfer(existing, submissions, payments)) throw new CreatorServiceError(403, 'Bank transfer is only available for approved unpaid submissions with missing payout details')
    }
    const [profile] = await tx.insert(schema.creatorProfiles).values(values)
      .onConflictDoUpdate({ target: schema.creatorProfiles.userId, set: values }).returning()
    // Unrequested payments follow the chosen destination; requested payouts keep
    // the payment method captured when the creator requested them.
    await tx.update(schema.creatorPayments).set({ paymentOption: profile.paymentOption }).where(and(
      eq(schema.creatorPayments.creatorProfileId, profile.id),
      eq(schema.creatorPayments.status, 'pending'),
      isNull(schema.creatorPayments.payoutRequestId),
    ))
    return profile
  })
}

export async function addCreatorSocialAccount(userId: string, input: CreatorSocialAccountInput) {
  const profile = await getOrCreateCreatorProfile(userId)
  if (profile.authStatus === 'suspended') throw new CreatorServiceError(403, 'Your creator account is suspended')
  const { fetchAccountAvatar } = await import('./account-avatars')
  const [followers, avatarUrl] = await Promise.all([
    input.platform === 'tiktok' ? resolveTikTokFollowers(input.handle, input.followerRange) : null,
    fetchAccountAvatar(input.platform, input.handle),
  ])
  if (input.platform === 'tiktok' && !followers) throw new CreatorServiceError(400, 'Choose your TikTok follower range to connect this account')
  const account = await db.transaction(async tx => {
    // Serialize both account-limit checks and handle claims across concurrent requests.
    await tx.execute(sql`select id from creator_profiles where id = ${profile.id} for update`)
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${input.platform}:${input.handle}`}, 0))`)
    const claimed = await tx.query.creatorSocialAccounts.findFirst({ where: and(eq(schema.creatorSocialAccounts.platform, input.platform), eq(schema.creatorSocialAccounts.handle, input.handle)) })
    if (claimed) {
      if (claimed.creatorProfileId === profile.id) {
        if (!avatarUrl) return claimed
        const [updated] = await tx.update(schema.creatorSocialAccounts).set({ avatarUrl, avatarCheckedAt: new Date() }).where(eq(schema.creatorSocialAccounts.id, claimed.id)).returning()
        return updated
      }
      throw new CreatorServiceError(409, 'This profile is already connected to another creator')
    }
    const accounts = await tx.query.creatorSocialAccounts.findMany({ where: eq(schema.creatorSocialAccounts.creatorProfileId, profile.id) })
    if (accounts.length >= 10 || accounts.filter(item => item.platform === input.platform).length >= 5) throw new CreatorServiceError(409, 'You can connect up to five accounts per platform')
    const [created] = await tx.insert(schema.creatorSocialAccounts).values({ creatorProfileId: profile.id, platform: input.platform, status: 'approved', handle: input.handle, followers, avatarUrl, avatarCheckedAt: new Date(), profileUrl: input.profileUrl || `https://www.${input.platform}.com/${input.platform === 'tiktok' ? '@' : ''}${input.handle}` }).returning()
    return created
  })
  return { ...account, trackingLink: await ensureCreatorTrackingLink(account.id) }
}

export async function addCreatorTikTokOAuthAccount(userId: string, input: CreatorTikTokOAuthInput) {
  const profile = await getOrCreateCreatorProfile(userId)
  const normalizedHandle = input.profile.username?.replace(/^@/, '').trim().toLowerCase()
  if (normalizedHandle !== undefined && !/^[a-z0-9._]{2,40}$/.test(normalizedHandle)) {
    throw new CreatorServiceError(400, 'TikTok returned an invalid username')
  }

  const { fetchAccountAvatar } = await import('./account-avatars')
  const avatarUrl = await fetchAccountAvatar('tiktok', normalizedHandle || null, input.profile.avatar_large_url || input.profile.avatar_url_100 || input.profile.avatar_url)

  const account = await db.transaction(async (tx) => {
    const accounts = await tx.query.creatorSocialAccounts.findMany({
      where: eq(schema.creatorSocialAccounts.creatorProfileId, profile.id),
    })
    const existingSocialAccount = await tx.query.creatorSocialAccounts.findFirst({
      where: and(
        eq(schema.creatorSocialAccounts.platform, 'tiktok'),
        eq(schema.creatorSocialAccounts.providerAccountId, input.openId)
      ),
    })
    if (existingSocialAccount && existingSocialAccount.creatorProfileId !== profile.id) {
      throw new CreatorServiceError(409, 'This TikTok account is already connected to another creator')
    }

    const handleAccount = normalizedHandle ? accounts.find((account) => account.platform === 'tiktok' && account.handle === normalizedHandle) : undefined
    if (handleAccount?.providerAccountId && handleAccount.providerAccountId !== input.openId) {
      throw new CreatorServiceError(409, 'This username is connected to a different TikTok account')
    }
    const accountToUpdate = existingSocialAccount || handleAccount
    const tiktokAccounts = accounts.filter((account) => account.platform === 'tiktok')
    if (!accountToUpdate && (accounts.length >= 10 || tiktokAccounts.length >= 5)) {
      throw new CreatorServiceError(409, 'You can connect up to 5 TikTok accounts')
    }

    const existingTokenAccount = await tx.query.accounts.findFirst({
      where: and(
        eq(schema.accounts.provider, 'tiktok-creator'),
        eq(schema.accounts.providerAccountId, input.openId)
      ),
    })
    if (existingTokenAccount && existingTokenAccount.userId !== userId) {
      throw new CreatorServiceError(409, 'This TikTok authorization belongs to another Mogging account')
    }

    const tokenValues = {
      userId,
      type: 'oauth' as const,
      provider: 'tiktok-creator',
      providerAccountId: input.openId,
      access_token: input.accessToken,
      refresh_token: input.refreshToken || null,
      expires_at: input.expiresIn ? Math.floor(Date.now() / 1000) + input.expiresIn : null,
      token_type: input.tokenType || 'Bearer',
      scope: input.scope?.replaceAll(',', ' ') || null,
    }
    await tx.insert(schema.accounts).values(tokenValues).onConflictDoUpdate({
      target: [schema.accounts.provider, schema.accounts.providerAccountId],
      set: tokenValues,
    })

    const socialValues = {
      followers: followersFromOAuth(input.profile) || accountToUpdate?.followers || null,
      // OAuth proves the provider identity even when profile scope is unavailable.
      // Preserve known handles on reconnect; never invent a username from display_name.
      handle: normalizedHandle || accountToUpdate?.handle || null,
      displayName: input.profile.display_name || accountToUpdate?.displayName || null,
      profileUrl: input.profile.profile_deep_link || (normalizedHandle ? `https://www.tiktok.com/@${normalizedHandle}` : accountToUpdate?.profileUrl || null),
      avatarUrl: avatarUrl || accountToUpdate?.avatarUrl || null,
      avatarCheckedAt: new Date(),
      oauthProfile: { ...accountToUpdate?.oauthProfile, ...input.profile },
      connectionMethod: 'oauth',
      providerAccountId: input.openId,
      oauthVerifiedAt: new Date(),
      updatedAt: new Date(),
    }
    if (accountToUpdate) {
      const [account] = await tx.update(schema.creatorSocialAccounts).set(socialValues).where(eq(schema.creatorSocialAccounts.id, accountToUpdate.id)).returning()
      return account
    }
    const [account] = await tx.insert(schema.creatorSocialAccounts).values({
      creatorProfileId: profile.id,
      platform: 'tiktok',
      ...socialValues,
    }).returning()
    return account
  })
  return { ...account, trackingLink: await ensureCreatorTrackingLink(account.id) }
}

export async function removeCreatorSocialAccount(userId: string, accountId: string) {
  const profile = await getCreatorProfile(userId)
  if (!profile) throw new CreatorServiceError(404, 'Creator profile not found')
  const account = await db.transaction(async (tx) => {
    const existing = await tx.query.creatorSocialAccounts.findFirst({
      where: and(
        eq(schema.creatorSocialAccounts.id, accountId),
        eq(schema.creatorSocialAccounts.creatorProfileId, profile.id)
      ),
    })
    if (!existing) return null
    // Keep a shared referral identity when its original publishing account is removed.
    const siblings = existing.handle ? await tx.query.creatorSocialAccounts.findMany({
      where: and(eq(schema.creatorSocialAccounts.creatorProfileId, profile.id), eq(schema.creatorSocialAccounts.handle, existing.handle)),
    }) : []
    const replacement = siblings.find(account => account.id !== accountId)
    if (replacement) {
      await tx.update(schema.creatorTrackingLinks).set({ socialAccountId: replacement.id, updatedAt: new Date() })
        .where(eq(schema.creatorTrackingLinks.socialAccountId, accountId))
    } else {
      await tx.delete(schema.creatorTrackingLinks).where(eq(schema.creatorTrackingLinks.socialAccountId, accountId))
    }
    const [deleted] = await tx.delete(schema.creatorSocialAccounts).where(eq(schema.creatorSocialAccounts.id, accountId)).returning()
    return deleted
  })
  if (!account) throw new CreatorServiceError(404, 'Connected account not found')
  if (account.platform === 'tiktok' && account.connectionMethod === 'oauth' && account.providerAccountId) {
    await db.delete(schema.accounts).where(and(
      eq(schema.accounts.userId, userId),
      eq(schema.accounts.provider, 'tiktok-creator'),
      eq(schema.accounts.providerAccountId, account.providerAccountId)
    ))
  }
  return account
}

export async function getCreatorTikTokAccessToken(userId: string, accountId: string) {
  const profile = await getCreatorProfile(userId)
  if (!profile) return null
  const account = await db.query.creatorSocialAccounts.findFirst({
    where: and(
      eq(schema.creatorSocialAccounts.id, accountId),
      eq(schema.creatorSocialAccounts.creatorProfileId, profile.id),
      eq(schema.creatorSocialAccounts.platform, 'tiktok')
    ),
  })
  if (!account?.providerAccountId || account.connectionMethod !== 'oauth') return null
  const tokenAccount = await db.query.accounts.findFirst({
    where: and(
      eq(schema.accounts.userId, userId),
      eq(schema.accounts.provider, 'tiktok-creator'),
      eq(schema.accounts.providerAccountId, account.providerAccountId)
    ),
  })
  return tokenAccount?.access_token || null
}

export async function getOrCreateCreatorProfile(userId: string, referralCode?: string | null) {
  const existing = await getCreatorProfile(userId)
  if (existing) return existing
  return db.transaction(async tx => {
    // Serialize all registration paths and referral attribution for this login.
    await tx.execute(sql`select id from users where id = ${userId} for update`)
    const existing = await tx.query.creatorProfiles.findFirst({ where: eq(schema.creatorProfiles.userId, userId) })
    if (existing) return existing
    const user = await tx.query.users.findFirst({ where: eq(schema.users.id, userId) })
    if (!user) throw new CreatorServiceError(404, 'User not found')
    const [profile] = await tx.insert(schema.creatorProfiles).values({
      userId, displayName: user.name || user.email.split('@')[0], socialHandle: user.instagramUsername,
    }).onConflictDoNothing({ target: schema.creatorProfiles.userId }).returning()
    if (!profile) {
      const registered = await tx.query.creatorProfiles.findFirst({ where: eq(schema.creatorProfiles.userId, userId) })
      if (!registered) throw new CreatorServiceError(500, 'Could not register creator')
      return registered
    }
    await attributeNewCreator(tx, profile, referralCode)
    return profile
  })
}

export async function verifyCreatorPublishedPost(creatorProfileId: string, input: { postUrl: string; socialAccountId?: string | null }) {
  const platform = creatorPostPlatform(input.postUrl)
  if (platform === 'youtube') {
    if (input.socialAccountId) throw new CreatorServiceError(400, 'A YouTube post cannot use a TikTok or Instagram account')
    return { socialAccount: null, postLink: await resolveCreatorPostLink(input.postUrl) }
  }
  let socialAccount = input.socialAccountId ? await db.query.creatorSocialAccounts.findFirst({
    where: and(
      eq(schema.creatorSocialAccounts.id, input.socialAccountId),
      eq(schema.creatorSocialAccounts.creatorProfileId, creatorProfileId)
    ),
  }) : null
  if (input.socialAccountId && !socialAccount) {
    throw new CreatorServiceError(409, 'Select one of your connected TikTok or Instagram accounts')
  }
  if (env.CREATOR_ACCOUNT_REQUIRED_FOR_SUBMISSION && !socialAccount) {
    throw new CreatorServiceError(409, 'Connect a TikTok or Instagram account before submitting')
  }

  if (socialAccount && platform !== socialAccount.platform) {
    throw new CreatorServiceError(400, 'The post link must match the selected account’s platform')
  }

  let postLink: { key: string; url: string }
  try { postLink = await resolveCreatorPostLink(input.postUrl) }
  catch { throw new CreatorServiceError(400, 'Could not verify this shared link. Open the video and paste its full TikTok or Instagram post URL instead.') }
  if (platform === 'tiktok') {
    const handle = publishingTikTokHandle(postLink.url)
    const accounts = await db.query.creatorSocialAccounts.findMany({ where: and(eq(schema.creatorSocialAccounts.creatorProfileId, creatorProfileId), eq(schema.creatorSocialAccounts.platform, 'tiktok')) })
    const publishingAccount = accounts.find(account => account.handle?.toLowerCase() === handle)
      ?? (creatorTikTokAnalyticsEnabled() && socialAccount?.connectionMethod === 'oauth' && !socialAccount.handle ? socialAccount : undefined)
    if (socialAccount && socialAccount.id !== publishingAccount?.id) throw new CreatorServiceError(400, 'Choose the TikTok account that published this post')
    socialAccount = publishingAccount || null
    if (!socialAccount) throw new CreatorServiceError(400, 'Connect the TikTok account that published this post')
  }
  return { socialAccount, postLink }
}

export async function createCreatorSubmission(userId: string, input: CreatorSubmissionInput) {
  input = creatorSubmissionSchema.parse(input)
  const profile = await getOrCreateCreatorProfile(userId)
  if (profile.authStatus === 'suspended') throw new CreatorServiceError(403, 'Your creator account is suspended')
  const sprint = await db.query.creatorSprints.findFirst({ where: eq(schema.creatorSprints.id, input.sprintId) })
  if (!sprint || sprintPhase({ ...sprint, startsAt: sprint.startsAt.toISOString(), endsAt: sprint.endsAt.toISOString() }) !== 'active') throw new CreatorServiceError(409, 'Choose an active campaign')
  if (!canSeeCampaign(sprint.audience, profile.id)) throw new CreatorServiceError(404, 'Campaign not found')
  if (input.earlySubmission && !sprint.terms.submitOnPublish) throw new CreatorServiceError(400, 'This campaign requires analytics at its first milestone')
  const analytics = input.earlySubmission ? null : input
  const terms = creatorRetainerTerms(sprint.terms, profile.retainerTerms)
  const format = sprintFormat(sprint.terms, input.formatId)
  if (!format) throw new CreatorServiceError(400, 'Choose a format offered by this campaign')
  const platform = creatorPostPlatform(input.postUrl)!
  if (!campaignSubmissionPlatforms(sprint).includes(platform)) throw new CreatorServiceError(400, 'This platform is not accepted by the campaign')
  const { socialAccount, postLink } = await verifyCreatorPublishedPost(profile.id, input)
  const bioLinkCheck = socialAccount ? await checkSubmissionBioLink(socialAccount).catch(() => null) : null
  const postKey = postLink.key
  const wantsTikTokViews = input.earlySubmission ? input.verifyTikTokViews === true : input.viewCountThreshold == null
  const video = creatorTikTokAnalyticsEnabled() && platform === 'tiktok' && wantsTikTokViews
    ? await fetchSubmittedTikTokVideo(userId, socialAccount, postKey) : null
  const views = analytics ? submissionViews(video?.view_count ?? analytics.viewCountThreshold, minimumSubmissionViews(terms)) : video?.view_count ?? 0
  const publishedAt = video ? new Date(video.create_time * 1000) : null
  if (analytics) await verifySubmissionAnalytics(userId, analytics)
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${postKey}, 0))`)
    const previousPost = await tx.query.creatorSubmissions.findFirst({ where: or(eq(schema.creatorSubmissions.postKey, postKey), eq(schema.creatorSubmissions.postUrl, input.postUrl)) })
    if (previousPost && previousPost.id !== input.registeredPostId) throw new CreatorServiceError(409, 'This video has already been submitted. Request a rereview on the original submission instead.')
    await lockCampaignBudget(tx, sprint.id)
    const [currentSprint] = await tx.select().from(schema.creatorSprints).where(eq(schema.creatorSprints.id, sprint.id)).for('update')
    if (currentSprint && !canSeeCampaign(currentSprint.audience, profile.id)) throw new CreatorServiceError(404, 'Campaign not found')
    if (!currentSprint || currentSprint.updatedAt.getTime() !== sprint.updatedAt.getTime() || sprintPhase({ ...currentSprint, startsAt: currentSprint.startsAt.toISOString(), endsAt: currentSprint.endsAt.toISOString() }) !== 'active') throw new CreatorServiceError(409, 'Campaign changed. Refresh its terms before submitting')
    const draft = input.registeredPostId ? await tx.query.creatorSubmissions.findFirst({ where: and(eq(schema.creatorSubmissions.id, input.registeredPostId), eq(schema.creatorSubmissions.creatorProfileId, profile.id)) }) : null
    if (input.registeredPostId && (!draft?.isDraft || draft.sprintId !== sprint.id || draft.formatId !== format.id || draft.socialAccountId !== (socialAccount?.id ?? null))) throw new CreatorServiceError(409, 'Choose the registered post matching this campaign, format and account')
    if (draft) {
      const code = await tx.query.creatorTrackingLinkAliases.findFirst({ where: eq(schema.creatorTrackingLinkAliases.submissionId, draft.id) })
      if (!publishedAt && !input.postedAt && !draft.postedAt) throw new CreatorServiceError(400, 'Add this post’s publication time')
      if (!code || !captionContainsCreatorCode(input.caption || draft.caption || '', code.slug)) throw new CreatorServiceError(400, 'Include the prepared post’s exact creator code in its published caption')
    }
    const savedTerms = draft?.sprintTerms || sprint.terms
    const submissionTerms = withAnchorRequirement(withPreferredPayout(creatorRetainerTerms({ ...savedTerms, platforms: campaignSubmissionPlatforms({ id: sprint.id, terms: savedTerms }) }, profile.retainerTerms), hasPreferredPayout(profile.id)))
    if (analytics && views < minimumSubmissionViews(submissionTerms)) throw new CreatorServiceError(400, 'The submission minimum changed. Refresh the campaign before submitting.')
    await requireSubmissionBudget(tx, sprint.id, sprintPayoutCents(submissionTerms, analytics ? views : 0, analytics?.usAudiencePercent ?? null))
    const values = {
      creatorProfileId: profile.id,
      socialAccountId: socialAccount?.id || null,
      bioLinkCheck,
      sprintId: sprint.id,
      sprintTerms: submissionTerms,
      formatId: format.id,
      requirementsConfirmedAt: new Date(),
      title: format.name,
      platform: creatorPostPlatformLabels[platform],
      tiktokAnchorLinked: platform === 'tiktok' && input.tiktokAnchorLinked === true,
      caption: input.caption || draft?.caption || null,
      postedAt: publishedAt ?? (input.postedAt ? new Date(input.postedAt) : draft?.postedAt || null),
      isDraft: false,
      postUrl: platform === 'youtube' ? postLink.url : input.postUrl,
      postKey,
      videoUrl: null,
      videoStorageKey: null,
      videoContentType: null,
      videoSizeBytes: null,
      // Retain the existing evidence column so historical screenshots stay viewable.
      analyticsScreenshotUrl: analytics ? creatorAssetPublicUrl(analytics.analyticsStorageKey) : null,
      analyticsStorageKey: analytics?.analyticsStorageKey ?? null,
      analyticsContentType: analytics?.analyticsContentType ?? null,
      analyticsSizeBytes: analytics?.analyticsSizeBytes ?? null,
      audienceCheck: analytics ? queuedAudienceCheck(analytics.analyticsStorageKey, video?.view_count) : null,
      viewCountThreshold: views,
      usAudiencePercent: analytics?.usAudiencePercent ?? null,
    }
    const [submission] = draft
      ? await tx.update(schema.creatorSubmissions).set(values).where(and(eq(schema.creatorSubmissions.id, draft.id), eq(schema.creatorSubmissions.isDraft, true))).returning()
      : await tx.insert(schema.creatorSubmissions).values(values).returning()
    if (!submission) throw new CreatorServiceError(409, 'This post was already submitted')
    if (video) {
      const handle = publishingTikTokHandle(video.share_url || '')
      if (handle && socialAccount && !socialAccount.handle) {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`tiktok:${handle}`}, 0))`)
        const owner = await tx.query.creatorSocialAccounts.findFirst({ where: and(eq(schema.creatorSocialAccounts.platform, 'tiktok'), eq(schema.creatorSocialAccounts.handle, handle)), columns: { id: true } })
        if (!owner) await tx.update(schema.creatorSocialAccounts).set({ handle, profileUrl: `https://www.tiktok.com/@${handle}`, updatedAt: new Date() })
          .where(and(eq(schema.creatorSocialAccounts.id, socialAccount.id), isNull(schema.creatorSocialAccounts.handle)))
      }
      await saveTikTokObservation(tx, submission.id, postKey, video)
    }
    await recordSubmissionUpdate(tx, submission.id, 'submitted')

    return submission
  }).catch(rethrowCreatorPostConflict)
}

function submissionViews(views: number | undefined, minimum: number) {
  if (views == null) throw new CreatorServiceError(400, 'Enter the views shown in the recording.')
  if (views < minimum) throw new CreatorServiceError(400, `This campaign requires at least ${minimum.toLocaleString('en-US')} views`)
  return views
}

export async function previewSubmissionTikTokViews(userId: string, input: { postUrl: string; socialAccountId?: string | null }) {
  const profile = await getCreatorProfile(userId)
  if (!profile || profile.authStatus === 'suspended') throw new CreatorServiceError(403, 'Creator access required')
  const { socialAccount, postLink } = await verifyCreatorPublishedPost(profile.id, input)
  const video = await fetchSubmittedTikTokVideo(userId, socialAccount, postLink.key)
  return { views: video.view_count }
}

async function verifySubmissionAnalytics(userId: string, input: CreatorSubmissionAnalyticsInput) {
  const prefix = `creators/${userId}/submission-analytics/`
  if (!input.analyticsStorageKey.startsWith(prefix) || !/^[0-9a-f-]{36}\.(mp4|mov|webm)$/.test(input.analyticsStorageKey.slice(prefix.length))) {
    throw new CreatorServiceError(400, 'Invalid analytics recording upload')
  }
  try {
    await verifyCreatorRecordingUpload(input.analyticsStorageKey, input.analyticsSizeBytes, input.analyticsContentType)
  } catch {
    throw new CreatorServiceError(400, 'Upload the complete physical analytics recording before submitting this video')
  }
}

function isSubmissionRereview(submission: Pick<typeof schema.creatorSubmissions.$inferSelect, 'sprintId' | 'sprintTerms' | 'status' | 'viewCountThreshold' | 'analyticsScreenshotUrl'>) {
  return !isFacialSubmissionWaitingForReview(submission)
    && (Boolean(submission.analyticsScreenshotUrl) || ['approved', 'paid', 'rejected'].includes(submission.status))
}

function nextTikTokRereviewMilestone(submission: Pick<typeof schema.creatorSubmissions.$inferSelect, 'sprintTerms' | 'status' | 'adminViewCountThreshold' | 'viewCountThreshold'>, views: number) {
  // A rejected post may still have its original milestone reviewed with corrected evidence.
  const reviewedViews = submission.status === 'rejected' ? -1 : submission.adminViewCountThreshold ?? submission.viewCountThreshold ?? -1
  return submission.sprintTerms?.milestones.findLast(milestone => milestone.views > reviewedViews && milestone.views <= views)
}

function reachedTikTokReviewMilestone(submission: Parameters<typeof nextTikTokRereviewMilestone>[0], views: number, rereview: boolean) {
  return rereview ? Boolean(nextTikTokRereviewMilestone(submission, views)) : views >= minimumSubmissionViews(submission.sprintTerms)
}

export async function getSubmissionRereviewReadiness(userId: string, submissionId: string) {
  const submission = await getSubmissionForCreator(userId, submissionId)
  if (!submission) throw new CreatorServiceError(404, 'Submission not found')
  const rereview = !submission.analyticsVideoRequest && !submission.isDraft && submission.sprintId && isSubmissionRereview(submission)
  const restriction = rereview ? await submissionRereviewRestriction(db, submission.id, submission.sprintId!, new Date()) : null
  if (!creatorTikTokAnalyticsEnabled() || !submission.postUrl || creatorPostPlatform(submission.postUrl) !== 'tiktok' || submission.isDraft) {
    return { restriction, tiktok: null }
  }
  const observations = schema.creatorVideoObservations
  const [latest] = await db.select({ views: observations.views, measuredAt: observations.measuredAt })
    .from(observations).where(and(eq(observations.submissionId, submissionId), eq(observations.source, 'tiktok_api')))
    .orderBy(desc(observations.observedAt)).limit(1)
  const reached = latest && reachedTikTokReviewMilestone(submission, latest.views, Boolean(rereview))
  return { restriction, tiktok: { ready: Boolean(reached) && !restriction, views: latest?.views ?? null, measuredAt: latest?.measuredAt ?? null } }
}

export async function requestSubmissionReview(userId: string, submissionId: string, input: CreatorSubmissionAnalyticsInput) {
  input = creatorSubmissionAnalyticsSchema.parse(input)
  const profile = await getCreatorProfile(userId)
  if (!profile || profile.authStatus === 'suspended') throw new CreatorServiceError(403, 'Creator access required')
  const existing = await getSubmissionForCreator(userId, submissionId)
  if (!existing) throw new CreatorServiceError(404, 'Submission not found')
  const post = !input.analyticsVideoRequestId && input.viewCountThreshold == null && creatorTikTokAnalyticsEnabled() && existing.postUrl && creatorPostPlatform(existing.postUrl) === 'tiktok'
    ? await verifyCreatorPublishedPost(profile.id, { postUrl: existing.postUrl, socialAccountId: existing.socialAccountId }) : null
  const video = post ? await fetchSubmittedTikTokVideo(userId, post.socialAccount, post.postLink.key) : null
  const views = submissionViews(video?.view_count ?? input.viewCountThreshold, input.analyticsVideoRequestId ? 0 : minimumSubmissionViews(existing.sprintTerms))
  await verifySubmissionAnalytics(userId, input)
  return db.transaction(async tx => {
    const [submission] = await tx.select().from(schema.creatorSubmissions).where(and(eq(schema.creatorSubmissions.id, submissionId), eq(schema.creatorSubmissions.creatorProfileId, profile.id))).for('update')
    if (!submission) throw new CreatorServiceError(404, 'Submission not found')
    if (submission.isDraft) throw new CreatorServiceError(409, 'Submit this registered post with its campaign and analytics first')
    const analyticsRequest = submission.analyticsVideoRequest
    if (analyticsRequest?.id !== input.analyticsVideoRequestId) throw new CreatorServiceError(409, 'The analytics video request changed. Refresh the submission before uploading.')
    if (!analyticsRequest) {
      if (!submission.sprintId || !submission.sprintTerms) throw new CreatorServiceError(409, 'Only campaign submissions can request rereview')
      const awaitingReview = submission.reviewRequestedAt || (['pending', 'in_review'].includes(submission.status) && submission.analyticsScreenshotUrl)
      if (awaitingReview && !isFacialSubmissionWaitingForReview(submission)) throw new CreatorServiceError(409, 'This submission is already awaiting review')
    }
    if (submission.analyticsStorageKey === input.analyticsStorageKey) throw new CreatorServiceError(400, 'Upload a fresh analytics recording')
    const payments = await tx.query.creatorPayments.findMany({ where: eq(schema.creatorPayments.submissionId, submission.id) })
    if (payments.some(payment => ['pending', 'processing'].includes(payment.status))) throw new CreatorServiceError(409, 'Wait until the scheduled payment is completed before requesting rereview')
    const now = new Date()
    const rereview = !analyticsRequest && isSubmissionRereview(submission)
    if (rereview && submission.sprintId) {
      const restriction = await submissionRereviewRestriction(tx, submission.id, submission.sprintId, now)
      if (restriction) throw new CreatorServiceError(409, restriction)
      if (video && !nextTikTokRereviewMilestone(submission, views)) throw new CreatorServiceError(409, 'TikTok has not confirmed a new campaign milestone for this post yet.')
    }
    const assignment = !analyticsRequest && submission.sprintId && submission.sprintTerms
      ? await rereviewAssignment(tx, { ...submission, sprintId: submission.sprintId, sprintTerms: submission.sprintTerms }, now)
      : undefined
    const terms = assignment?.sprintTerms ?? submission.sprintTerms
    const budgetCampaignId = assignment?.sprintId ?? submission.sprintId
    if (!analyticsRequest && views < minimumSubmissionViews(terms)) throw new CreatorServiceError(400, `This campaign requires at least ${minimumSubmissionViews(terms).toLocaleString('en-US')} views`)
    if (budgetCampaignId && terms) {
      const increment = requestedIncrementCents(sprintPayoutCents(terms, views, input.usAudiencePercent), submission.approvedAmountCents ?? 0)
      await requireSubmissionBudget(tx, budgetCampaignId, increment, { rereview: true, excludeSubmissionId: submission.id, committedAdjustmentCents: assignment?.sprintId ? submission.approvedAmountCents ?? 0 : 0 })
    }
    await tx.insert(schema.creatorSubmissionMessages).values({ submissionId, authorUserId: userId, authorRole: 'creator', body: `${analyticsRequest ? 'Submitted the requested analytics video' : 'Submitted fresh analytics for review'}: ${views.toLocaleString('en-US')} views · ${input.usAudiencePercent}% Tier 1 audience.${submission.analyticsScreenshotUrl ? ` Previous evidence: ${submission.analyticsScreenshotUrl} (${submission.viewCountThreshold ?? 'unrecorded'} views).` : ''}` })
    const [record] = await tx.update(schema.creatorSubmissions).set({ ...assignment, analyticsVideoRequest: null, analyticsScreenshotUrl: creatorAssetPublicUrl(input.analyticsStorageKey), analyticsStorageKey: input.analyticsStorageKey, audienceCheck: queuedAudienceCheck(input.analyticsStorageKey, video?.view_count), analyticsContentType: input.analyticsContentType, analyticsSizeBytes: input.analyticsSizeBytes, viewCountThreshold: views, usAudiencePercent: input.usAudiencePercent, status: 'in_review', reviewRequestedAt: now, updatedAt: now }).where(eq(schema.creatorSubmissions.id, submission.id)).returning()
    if (video && post) await saveTikTokObservation(tx, submission.id, post.postLink.key, video)
    await recordSubmissionUpdate(tx, submissionId, rereview ? 'rereview_requested' : 'in_review', null, now)
    return record
  }).catch(rethrowCreatorPostConflict)
}

export async function getSubmissionForCreator(userId: string, submissionId: string) {
  const profile = await getCreatorProfile(userId)
  if (!profile) return null
  return db.query.creatorSubmissions.findFirst({
    where: and(
      eq(schema.creatorSubmissions.id, submissionId),
      eq(schema.creatorSubmissions.creatorProfileId, profile.id)
    ),
  })
}

export class CreatorServiceError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message)
  }
}

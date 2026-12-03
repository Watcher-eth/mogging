export type CreatorProfile = {
  retainerTerms?: import('@/lib/creator/retainer').CreatorRetainer | null
  videoStudioAccess?: boolean
  bundledPayouts?: boolean
  id: string
  displayName: string
  socialHandle: string | null
  authStatus: 'pending' | 'verified' | 'suspended'
  paymentOption: 'paypal' | 'crypto' | 'bank_transfer'
  paypalEmail: string | null
  paypalMeUrl?: string | null
  cryptoNetwork: string | null
  cryptoWalletAddress: string | null
  bankTransferDetails?: string | null
}

export type CreatorSubmission = {
  studioGenerationId?: string | null
  updatedAt?: string | null
  tiktokMetrics?: { views: number; measuredAt: string | null; ready: boolean; rereview?: boolean }
  unreadMessages?: number
  sprintId?: string | null
  sprintTerms?: import('@/lib/creator/sprints').SprintTerms | null
  reviewRequestedAt?: string | null
  analyticsVideoRequest?: import('@/lib/creator/analytics-video-request').AnalyticsVideoRequest | null
  approvedAmountCents?: number | null
  referralSharePercent?: number
  campaignPayoutCorrected?: boolean
  postedAt?: string | null
  id: string
  socialAccountId: string | null
  formatId: string | null
  requirementsConfirmedAt: string | null
  title: string
  platform: string
  caption: string | null
  postUrl: string | null
  videoUrl: string | null
  videoContentType: string | null
  videoSizeBytes: number | null
  analyticsScreenshotUrl: string | null
  analyticsContentType: string | null
  analyticsSizeBytes: number | null
  viewCountThreshold: number | null
  usAudiencePercent: number | null
  adminViewCountThreshold: number | null
  adminUsAudiencePercent: number | null
  status: 'pending' | 'in_review' | 'approved' | 'rejected' | 'paid'
  reviewNote: string | null
  reviewChecklist: Array<{ id: string; met: boolean; note: string | null }> | null
  createdAt: string
}

export type CreatorPayment = {
  creatorReferralAwardId?: string | null
  bonusSprintId?: string | null
  bonusKey?: string | null
  bonusNote?: string | null
  payoutRequestId?: string | null
  id: string
  submissionId: string | null
  amountCents: number
  currency: string
  status: 'pending' | 'processing' | 'paid' | 'failed' | 'cancelled'
  paymentOption: 'paypal' | 'crypto' | 'bank_transfer'
  paidAt: string | null
}

export type CreatorSocialAccount = {
  followers?: import('@/lib/creator/tiktok-anchor').CreatorFollowers | null
  tiktokAnchorJoinedAt?: string | null
  id: string
  platform: 'tiktok' | 'instagram'
  handle: string | null
  displayName?: string | null
  profileUrl: string | null
  avatarUrl: string | null
  connectionMethod: string
  providerAccountId: string | null
  oauthVerifiedAt: string | null
  analyticsVideoUrl: string | null
  analyticsStorageKey: string | null
  analyticsContentType: string | null
  analyticsSizeBytes: number | null
  analyticsPeriodDays: number | null
  analyticsConfirmedAt: string | null
  status: 'pending' | 'approved' | 'missing_information'
  reviewNote: string | null
  createdAt: string
  trackingLink: {
    id: string
    slug: string
    publicUrl: string
    isActive: boolean
  } | null
}

export const creatorOverviewPath = '/api/creator?view=overview'
export const creatorSetupStatusPath = '/api/creator?view=setup'
export type CreatorSetupStatus = { setup: { accountConnected: boolean; firstPostSubmitted: boolean; payoutConfigured: boolean } }

export type CreatorMoneySubmission = Pick<CreatorSubmission,
  'id' | 'title' | 'platform' | 'postUrl' | 'status' | 'createdAt' | 'sprintId' | 'approvedAmountCents' |
  'campaignPayoutCorrected' | 'adminViewCountThreshold' | 'adminUsAudiencePercent' | 'referralSharePercent'
>
export type CreatorMoneyData = Pick<CreatorDashboard, 'profile' | 'payments' | 'payoutRequests'> & {
  submissions: CreatorMoneySubmission[]
  incomingReferral?: { name: string; percent: number } | null
}

export type CreatorDashboard = {
  approvedCount?: number
  updates?: import('@/lib/creator/updates').CreatorUpdate[]
  payoutRequests?: CreatorPayoutRequest[]
  profile: CreatorProfile | null
  submissions: CreatorSubmission[]
  payments: CreatorPayment[]
  socialAccounts: CreatorSocialAccount[]
  communityMetrics: {
    totalQualifiedViews: number
    totalFirstTimePaidCustomers: number
    totalPaidCents: number
    paidCreators: number
    approvedSubmissions: number
  }
  featureFlags: {
    creatorAccountRequiredForSubmission: boolean
    tiktokAnalyticsEnabled?: boolean
  }
}

export type CreatorPayoutRequest = {
  id: string
  creatorProfileId: string
  amountCents: number
  status: 'pending' | 'paid' | 'cancelled'
  paymentOption: 'paypal' | 'crypto' | 'bank_transfer'
  destination: string
  network: string | null
  requestedAt: string
  paidAt: string | null
}

export function creatorAccountLabel(account: Pick<CreatorSocialAccount, 'handle' | 'displayName' | 'platform'>) {
  return account.handle ? `@${account.handle}` : account.displayName || (account.platform === 'tiktok' ? 'TikTok account' : 'Instagram account')
}

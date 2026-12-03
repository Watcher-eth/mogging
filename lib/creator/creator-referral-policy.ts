export const CREATOR_REFERRAL_VIDEO_LIMIT = 5
export const creatorReferralCents = (paidCents: number) => Math.floor(Math.max(0, paidCents) / 20)

export function creatorReferralSplit(grossCents: number, percent = 0) {
  const gross = Math.max(0, Math.round(grossCents))
  const shareCents = Math.floor(gross * percent / 100)
  return { grossCents: gross, shareCents, netCents: gross - shareCents }
}

export function settledReferralShareCents(grossCents: number, netPaidCents: number, percent: number) {
  const { shareCents } = creatorReferralSplit(grossCents, percent)
  return Math.min(shareCents, Math.floor(Math.max(0, netPaidCents) * percent / (100 - percent)))
}

export function minimumGrossForNetCents(netCents: number, percent = 0) {
  return netCents > 0 ? Math.floor((netCents - 1) * 100 / (100 - percent)) + 1 : 0
}

export type CreatorReferralReport = {
  inviteUrl: string
  payoutSharePercent: number
  invited: number
  earnedCents: number
  paidCents: number
  outstandingCents: number
  referrals: Array<{
    id: string
    name: string
    joinedAt: string
    approvedVideos: number
    earnedCents: number
    payoutSharePercent: number
    status: 'active' | 'complete' | 'on_hold'
  }>
}

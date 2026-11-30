import type { SprintTerms } from './sprints'
import type { BioLinkStatus } from './referral-placement'

export const LEGACY_REACH_PENALTY_RULE = 'If Total Viewers are under 45% of Views, drop one tier.'

export function usesReplacementReviewPolicy(terms?: Pick<SprintTerms, 'replacementPolicy' | 'rules' | 'retainer'> | null) {
  if (terms?.retainer) return false
  return terms?.replacementPolicy === 'nov14-2026' || Boolean(
    // Older saved terms use these sentences as the policy marker for bio-link rules and bonuses.
    terms?.rules.some(rule => rule.includes(LEGACY_REACH_PENALTY_RULE)) &&
    terms.rules.some(rule => rule.includes('A missing bio link reduces the milestone payout by 15%.'))
  )
}

const DEFAULT_BIO_LINK_REVIEW_ITEM_ID = 'publishing-bio-link'

export function bioLinkReviewItemId(items: readonly { id: string; label: string }[]) {
  // Saved campaigns may already contain the requirement under a positional ID.
  return items.find(item => item.label === CAMPAIGN_BIO_LINK_REQUIREMENT)?.id ?? DEFAULT_BIO_LINK_REVIEW_ITEM_ID
}

export function reviewVerifiedBio(checklist?: readonly { id: string; met: boolean }[] | null, itemId = DEFAULT_BIO_LINK_REVIEW_ITEM_ID) {
  return checklist?.some(item => item.id === itemId && item.met) ?? false
}

export function reviewBioLinkStatus(
  checklist: Parameters<typeof reviewVerifiedBio>[0],
  detected: BioLinkStatus | null | undefined,
  confirmedMissing?: boolean,
  itemId?: string,
): BioLinkStatus {
  if (confirmedMissing) return 'missing'
  return reviewVerifiedBio(checklist, itemId) ? 'verified' : detected ?? 'needs_review'
}

export const TIKTOK_CAMPAIGN_ANCHOR_URL = 'https://www.tiktok.com/t/ZS9UgQb9Cp1Eq-WbUok/#linkSource=DirectLink'
const LEGACY_ANCHOR_REQUIREMENT = 'I published this video using the Mogging TikTok anchor through the required campaign link.'
const LEGACY_BIO_LINK_REQUIREMENT = 'My posting account has a Mogging link in its bio, or has fewer than 1,000 followers and is exempt from the bio-link requirement.'
export const CREATOR_REFERRAL_BIO_URL = '/creator/guide?topic=referrals#referral-links'
export const CREATOR_BIO_GUIDANCE = 'Accounts with fewer than 1,000 followers must add the two-line Mogging referral text to their bio, even if they can’t add a clickable link. Accounts with 1,000 or more followers must add their clickable Mogging referral link.'
export const CAMPAIGN_ANCHOR_EXEMPTION = 'TikTok posting accounts with fewer than 1,000 followers are exempt from the anchor requirement.'
export const CAMPAIGN_ANCHOR_GUIDANCE = 'TikTok posting accounts with 1,000 or more followers must use the Mogging TikTok anchor.'
export const CAMPAIGN_ANCHOR_REQUIREMENT = 'I used the Mogging anchor if I posted on TikTok from an account with 1,000 or more followers.'
export const CAMPAIGN_BIO_LINK_REQUIREMENT = 'My posting account has the two-line Mogging referral text with its creator code in its bio if it has fewer than 1,000 followers, or a clickable Mogging referral link if it has 1,000 or more followers.'
export const CAMPAIGN_PUBLISHING_GRACE_ENDS_AT = '2026-11-17T03:00:00.000Z'
export const CAMPAIGN_PUBLISHING_DEADLINE = 'November 16, 2026 at 7:00 p.m. Pacific'
export const CAMPAIGN_PUBLISHING_GRACE_RULE = `One-week grace period: videos submitted before ${CAMPAIGN_PUBLISHING_DEADLINE} remain eligible for normal payment without the anchor or bio link. Do not deny or reduce an otherwise eligible payout for either missing link during this grace period. All other campaign requirements still apply.`
export const ANCHOR_GRACE_ACKNOWLEDGEMENT = `I understand that TikTok posting accounts with 1,000 or more followers must use the Mogging anchor by ${CAMPAIGN_PUBLISHING_DEADLINE}. Accounts below 1,000 followers are exempt. Missing it during the grace period will not affect an otherwise eligible payout.`
export const BIO_LINK_GRACE_ACKNOWLEDGEMENT = `I understand that posting accounts with 1,000 or more followers must have a Mogging link in their bio by ${CAMPAIGN_PUBLISHING_DEADLINE}. If my account has fewer than 1,000 followers, I’ve added the two-line Mogging referral text with my creator code to its bio, even without a clickable link. Missing the clickable link during the grace period will not affect an otherwise eligible payout.`

export function campaignPublishingGraceActive(now: number | Date = Date.now(), endsAt = CAMPAIGN_PUBLISHING_GRACE_ENDS_AT) {
  return +now < Date.parse(endsAt)
}

// Existing briefs and submission snapshots can still contain the original wording.
export function campaignPublishingCopy(copy: string) {
  return copy
    .replace('using the required TikTok anchor', 'using the Mogging TikTok anchor if your TikTok posting account has 1,000 or more followers')
    .replace('using the required Mogging TikTok anchor link', 'using the Mogging TikTok anchor if your TikTok posting account has 1,000 or more followers')
}

export function campaignPublishingRuleLabel(rule: string) {
  if (rule === LEGACY_ANCHOR_REQUIREMENT) return CAMPAIGN_ANCHOR_REQUIREMENT
  if (rule === LEGACY_BIO_LINK_REQUIREMENT) return CAMPAIGN_BIO_LINK_REQUIREMENT
  return rule
}

export function isCampaignPublishingRequirement(rule: string) {
  const label = campaignPublishingRuleLabel(rule)
  return label === CAMPAIGN_ANCHOR_REQUIREMENT || label === CAMPAIGN_BIO_LINK_REQUIREMENT
}

export function publishingRequirementWaived(rule: string, submittedAt: Date | string | null | undefined, endsAt = CAMPAIGN_PUBLISHING_GRACE_ENDS_AT) {
  if (!submittedAt || !isCampaignPublishingRequirement(rule)) return false
  const submitted = submittedAt instanceof Date ? +submittedAt : Date.parse(submittedAt)
  return Number.isFinite(submitted) && submitted < Date.parse(endsAt)
}

export function campaignPublishingChecklistRules(rules: readonly string[], now = Date.now()) {
  return [
    ...rules.filter(rule => !isCampaignPublishingRequirement(rule) && rule !== CAMPAIGN_PUBLISHING_GRACE_RULE),
    ...(campaignPublishingGraceActive(now)
      ? [ANCHOR_GRACE_ACKNOWLEDGEMENT, BIO_LINK_GRACE_ACKNOWLEDGEMENT]
      : [CAMPAIGN_ANCHOR_REQUIREMENT, CAMPAIGN_BIO_LINK_REQUIREMENT]),
  ]
}

export function withCampaignPublishingRules(terms: SprintTerms): SprintTerms {
  return {
    ...terms,
    publishingGraceEndsAt: CAMPAIGN_PUBLISHING_GRACE_ENDS_AT,
    rules: [
      ...terms.rules.filter(rule => !isCampaignPublishingRequirement(rule) && rule !== CAMPAIGN_PUBLISHING_GRACE_RULE),
      CAMPAIGN_ANCHOR_REQUIREMENT,
      CAMPAIGN_BIO_LINK_REQUIREMENT,
      CAMPAIGN_PUBLISHING_GRACE_RULE,
    ],
  }
}

/** Keep publishing requirements visible and recordable even when payment enforcement is waived. */
export function publishingReviewItems<T extends { id: string; label: string; detail: string }>(items: T[], submittedAt?: Date | string | null, endsAt = CAMPAIGN_PUBLISHING_GRACE_ENDS_AT) {
  const result: { id: string; label: string; detail: string; waived?: boolean }[] = items.map(item => ({ ...item, label: campaignPublishingRuleLabel(item.label) }))
  for (const [id, label] of [['publishing-anchor', CAMPAIGN_ANCHOR_REQUIREMENT], [DEFAULT_BIO_LINK_REVIEW_ITEM_ID, CAMPAIGN_BIO_LINK_REQUIREMENT]]) {
    if (!result.some(item => item.label === label)) result.push({ id, label, detail: 'Required for all creator campaigns.' })
  }
  return result.map(item => {
    if (!isCampaignPublishingRequirement(item.label)) return item
    const waived = publishingRequirementWaived(item.label, submittedAt, endsAt)
    const guidance = item.label === CAMPAIGN_BIO_LINK_REQUIREMENT
      ? CREATOR_BIO_GUIDANCE
      : CAMPAIGN_ANCHOR_EXEMPTION
    return { ...item, waived, detail: waived
      ? `Grace period applies. Record whether this requirement is met; a missing link cannot reduce or deny payment for this submission. Deadline: ${CAMPAIGN_PUBLISHING_DEADLINE}. ${guidance}`
      : `${item.detail} ${guidance}` }
  })
}

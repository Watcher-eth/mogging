import { CAMPAIGN_BIO_LINK_REQUIREMENT, CAMPAIGN_PUBLISHING_GRACE_RULE, LEGACY_REACH_PENALTY_RULE, campaignPublishingCopy, campaignPublishingRuleLabel } from './campaign-publishing-policy'

// Retained to hide mandatory-anchor wording in historical campaign snapshots.
export const TIKTOK_ANCHOR_REQUIREMENT =
  'For this TikTok account with 1,000+ followers: accept the Mogging TikTok One project before posting, then use Content disclosure → Disclose post content → Branded content → Link project to link this video to Mogging with its anchor.'
export const CREATOR_CTA_GUIDANCE = 'Use a 2–3 second CTA inviting viewers to try Mogging. Place it within the first 10 seconds of a video or the first 5 slides of a slideshow.'
export const CREATOR_SUBMIT_GUIDANCE = 'Submit as soon as your post reaches the first view milestone shown in your campaign. You do not need to wait for a higher milestone.'
export const CREATOR_REREVIEW_GUIDANCE = 'Yes—you can earn more when the same post reaches another milestone. Open your submission, click Request rereview, update the views, and upload fresh analytics. After approval, we pay the new milestone total minus any amount already paid for that post, subject to campaign rules and remaining budget. Once a campaign ends or its budget fills, each post can request one more rereview within seven days.'

export function creatorFormatElement(element: { title: string; detail: string }) {
  return element.title === 'Closing CTA'
    ? { title: 'Early CTA · 2–3 seconds', detail: CREATOR_CTA_GUIDANCE }
    : { ...element, detail: campaignPublishingCopy(element.detail) }
}

export function creatorCampaignRule(rule: string): string | null {
  if (rule.includes(LEGACY_REACH_PENALTY_RULE)) {
    rule = rule.replace(`${LEGACY_REACH_PENALTY_RULE} Tier C drops to $0.`, '')
      .replace(LEGACY_REACH_PENALTY_RULE, '').trim()
    if (!rule) return null
  }
  if (rule.startsWith('Submit within')) return null
  if (rule === TIKTOK_ANCHOR_REQUIREMENT || rule === CAMPAIGN_PUBLISHING_GRACE_RULE) return null
  if (rule === 'Tag @moggingcom in the post or caption') return 'Tag @moggingcom in the post caption'
  return rule === 'Include your Mogging referral code in your bio and caption.'
    ? 'Include your Mogging referral code in your caption.'
    : campaignPublishingRuleLabel(rule)
}

export function creatorCampaignRules(rules: readonly string[]) {
  return rules.map(creatorCampaignRule).filter((rule): rule is string => rule !== null)
}

export function creatorSubmissionRules(rules: readonly string[]) {
  return [...creatorCampaignRules(rules).filter(rule => rule !== CAMPAIGN_BIO_LINK_REQUIREMENT), CAMPAIGN_BIO_LINK_REQUIREMENT]
}

export function captionContainsCreatorCode(caption: string, code: string) {
  const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^a-z0-9._-])${escaped}($|[^a-z0-9._-])`, 'i').test(caption)
}

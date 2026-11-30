import { LAUNCH_CAMPAIGNS, launchCampaign } from './campaign-launch'
import { GENERATED_FACIAL_CAMPAIGN_ID } from './facial-campaign-update'
import { sprintPhase, type CreatorSprint } from './sprints'

export const generalLooksmaxxingExamples = LAUNCH_CAMPAIGNS.find(campaign => campaign.key === 'general-looksmaxxing')!

export const MARLON_BEAT_CAMPAIGN_ID = '04c8b9c8-3b59-4109-978a-57523a13f703'

// The original and upcoming campaigns can share names and formats.
export function usesBeatStudioSubmissionFlow(campaignId: string, rollover?: { sourceId: string }) {
  return campaignId === MARLON_BEAT_CAMPAIGN_ID || rollover?.sourceId === MARLON_BEAT_CAMPAIGN_ID
}

export function beatStudioHref(campaignId: string) {
  return { pathname: '/creator/beat-studio', query: { campaign: campaignId } }
}

export function isBeatEditCampaign(campaign: Pick<CreatorSprint, 'name' | 'terms'>) {
  return launchCampaign(campaign.terms)?.key === generalLooksmaxxingExamples.key ||
    /^general looksmaxxing(?: content)?(?:\s*[-–·:]\s*.*)?$/i.test(campaign.name.trim())
}

export function activeBeatEditCampaign(campaigns: readonly CreatorSprint[]) {
  return campaigns.find(campaign => isBeatEditCampaign(campaign) && sprintPhase(campaign) === 'active')
}

export function campaignStudioKind(campaign: Pick<CreatorSprint, 'id' | 'name' | 'terms'>) {
  if (campaign.id === GENERATED_FACIAL_CAMPAIGN_ID) return 'facial'
  return isBeatEditCampaign(campaign) ? 'marlon' : null
}

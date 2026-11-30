import { launchCampaign } from './campaign-launch'
import type { SprintTerms } from './sprints'

export const preferredPayoutIncrease = 7.5
export const preferredPayoutReviewTarget = 800

// Historical submission snapshots can still carry preferred rates.
const preferredCreators = new Set<string>()

export function hasPreferredPayout(profileId: string | undefined) {
  return profileId !== undefined && preferredCreators.has(profileId)
}

export function withPreferredPayout(terms: SprintTerms, enabled: boolean): SprintTerms {
  if (!enabled || terms.preferredPayout || terms.retainer || terms.mgcSourceCampaignId || launchCampaign(terms)?.key === 'detailed-analysis') return terms

  const increase = (amountCents: number) => Math.round(amountCents * (100 + preferredPayoutIncrease) / 100)
  return {
    ...terms,
    preferredPayout: true,
    milestones: terms.milestones.map(milestone => ({
      ...milestone,
      amountCents: increase(milestone.amountCents),
      audienceRates: milestone.audienceRates?.map(rate => ({ ...rate, amountCents: increase(rate.amountCents) })),
    })),
  }
}

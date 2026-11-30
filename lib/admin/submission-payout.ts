import { sprintPayoutCents, type SprintTerms, type SprintPayoutEvidence } from '@/lib/creator/sprints'
import { calculateCreatorPayout, CREATOR_VIEW_THRESHOLDS } from '@/lib/creator/payouts'

export type AdminPayoutSelection = {
  viewCountThreshold: number
  usAudiencePercent: number | null
}

export function getSubmissionPayoutEstimate(selection: AdminPayoutSelection, submission?: { sprintTerms?: SprintTerms | null }, evidence?: SprintPayoutEvidence) {
  // The submitted version's saved terms own the payout, including on rereview.
  if (submission?.sprintTerms) {
    if (selection.usAudiencePercent === null || !Number.isFinite(selection.usAudiencePercent)
      || selection.usAudiencePercent < 0 || selection.usAudiencePercent > 100
      || !Number.isSafeInteger(selection.viewCountThreshold) || selection.viewCountThreshold < 0
      || (selection.viewCountThreshold === 0 && !submission.sprintTerms.retainer)) return null
    return { payout: sprintPayoutCents(submission.sprintTerms, selection.viewCountThreshold, selection.usAudiencePercent, evidence) / 100, isCapped: false }
  }
  if (!selection.viewCountThreshold || !CREATOR_VIEW_THRESHOLDS.some(item => item.views === selection.viewCountThreshold)) return null
  return calculateCreatorPayout(selection.viewCountThreshold, true, selection.usAudiencePercent)
}

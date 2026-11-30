import { verifiedRecordingViews, type AudienceCheck } from '@/lib/creator/audience-check'

export const MAX_REACH_VIEW_COUNT = 2_000_000_000

export type ReachViewCounts = {
  reach: number | null
  views: number | null
  source: 'ocr' | 'manual' | 'creator_submitted_views'
  approximate?: boolean
  unverified?: boolean
}

export type ManualReachViewCounts = {
  reach: number
  views: number
  storageKey: string | null
}

export function isReachViewCount(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_REACH_VIEW_COUNT
}

export function reachViewPercent(reach: number | null | undefined, views: number | null | undefined) {
  if (!isReachViewCount(reach) || !isReachViewCount(views) || views === 0 || reach > views) return null
  return (reach * 100) / views
}

export function verifiedReviewViewerRatio(
  check: AudienceCheck | null | undefined,
  storageKey: string | null | undefined,
  manual?: ManualReachViewCounts | null,
) {
  if (!storageKey) return null
  const percent = manual?.storageKey === storageKey
    ? reachViewPercent(manual.reach, manual.views)
    : check?.metricsVerified?.totalViewers
      ? reachViewPercent(check.metrics?.totalViewers, verifiedRecordingViews(check, storageKey))
      : null
  return percent === null ? null : percent / 100
}

// Review defaults use the same recording for both counts. Stored reviewer
// overrides take precedence, while labelled OCR counts may be rounded.
export function reviewReachViewCounts(
  check: AudienceCheck | null | undefined,
  storageKey: string | null | undefined,
  manual?: ManualReachViewCounts | null,
) {
  if (!storageKey) return null
  const metrics = manual?.storageKey === storageKey ? manual
    : check?.storageKey === storageKey && (check.status === 'verified' || check.status === 'needs_review')
      ? { reach: check.metrics?.totalViewers, views: check.metrics?.totalViews }
      : null
  const reach = metrics?.reach
  const views = metrics?.views
  if (!isReachViewCount(reach) || !isReachViewCount(views) || views === 0 || reach > views) return null
  return { views, viewerRatio: reach / views, viewsSource: metrics === manual ? 'manual' as const : 'automatic' as const }
}

export function withCreatorSubmittedViews(counts: ReachViewCounts | null | undefined, submittedViews: number | null | undefined) {
  if (counts?.source !== 'ocr' || reachViewPercent(counts.reach, counts.views) !== null
    || !isReachViewCount(submittedViews) || reachViewPercent(counts.reach, submittedViews) === null) return counts

  return { ...counts, views: submittedViews, source: 'creator_submitted_views', approximate: true } satisfies ReachViewCounts
}

export function reachViewCategory(percent: number) {
  if (percent >= 90) return 'pureReach'
  if (percent >= 65 && percent <= 85) return 'sweetSpot'
  if (percent < 50) return 'heavyLooping'
  return null
}

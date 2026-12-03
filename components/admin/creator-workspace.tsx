import { ANALYTICS_VIDEO_REQUEST_MAX_LENGTH } from '@/lib/creator/analytics-video-request'
import { payoutChains, payoutNetworks } from '@/lib/admin/crypto-payouts/shared'
import { isFacialSubmissionWaitingForReview } from '@/lib/creator/facial-campaign-update'
import { defaultSubmissionFilters, filterSubmissions, groupSubmissions, submissionCampaignKey, submissionCampaignLabel, submissionStatuses, submissionViews, type SubmissionFilters } from '@/lib/admin/submission-browser'
import { submissionReviewQueueLabels } from '@/lib/admin/creator-overview'
import { CreatorFixedRateNotice } from './creator-fixed-rate-notice'
import { getSubmissionPayoutEstimate, type AdminPayoutSelection } from '@/lib/admin/submission-payout'
import { SubmissionHistory } from './submission-history'
import { submissionBonusPayments, reviewAudienceBonuses } from '@/lib/creator/bonus-payments'
import { CreatorExclusivityReview } from './creator-exclusivity-review'
import { SocialAccountsPanel } from './social-accounts-panel'
import { hasLaunchCampaignBonuses, launchCampaign } from '@/lib/creator/campaign-launch'
import dynamic from 'next/dynamic'
import { canReceiveCreatorPayout, creatorContentBalances, creatorPaymentLabel, creatorPayoutDestination, remainingCreatorPaymentCents } from '@/lib/creator/money'
import { creatorReferralSplit, minimumGrossForNetCents } from '@/lib/creator/creator-referral-policy'
import { SubmissionPayoutSummary } from '@/components/admin/submission-payout-summary'
import { reviewBioLinkStatus, usesReplacementReviewPolicy } from '@/lib/creator/campaign-publishing-policy'
import { reviewReachViewCounts, withCreatorSubmittedViews } from '@/lib/admin/reach-views'
import { ReachViewGuide, ReachViewTag, SubmissionReachViews } from './submission-reach-views'
import { CreatorWarningPanel } from '@/components/admin/creator-warning-panel'
import { CreatorReviewScore } from '@/components/admin/creator-score-detail'
import { BundledPayoutQueue, PayoutVideoBreakdown } from '@/components/admin/bundled-payout-queue'
import * as Tabs from '@radix-ui/react-tabs'
import { SubmissionConversation } from '@/components/creator/submission-conversation'
import { CreatorSprintsPanel } from '@/components/admin/creator-sprints-panel'
import { CampaignReviewQueue, CampaignSubmissionMoves, DraggableCampaignSubmission, type MoveCampaign } from './campaign-submission-move'
import { sprintReviewItems } from '@/lib/creator/sprints'
import { SkeletonAvatar } from '@/components/ui/skeleton-avatar'
import { creatorAccountLabel } from '@/components/creator/types'
import Image from 'next/image'
import { SkeletonImage } from '@/components/ui/skeleton-image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { CreatorHeader } from '@/components/creator/creator-header'
import { adminPage } from '@/lib/admin/navigation'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Camera,
  Copy,
  Search,
  Loader2,
  ShieldCheck,
  UserRound,
  UsersRound,
  XCircle,
  ZoomIn,
  ZoomOut,
  Video,
  Wallet,
} from '@/components/ui/mogging-glyphs'
import useSWR from 'swr'
import useSWRInfinite from 'swr/infinite'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { AdminPasswordGate } from '@/components/admin/admin-password-gate'
import { CreatorInvitesPanel } from '@/components/admin/creator-invites-panel'
import type { CreatorCtaLibraryItem } from '@/lib/creator/cta-library'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { apiGet, apiPatch, apiPost, ApiClientError } from '@/lib/api/client'
import { cn } from '@/lib/utils'
import { CreatorProgramSettings } from '@/components/admin/creator-economics-dashboard'
import { CreatorAttributionDashboard, CreatorAttributionReport } from '@/components/admin/creator-attribution-dashboard'
import { CREATOR_TIER1_AUDIENCE_TIERS, CREATOR_VIEW_THRESHOLDS } from '@/lib/creator/payouts'
import { AUDIENCE_MINIMUM_REJECTION, mergeCreatorSubmissionReviewResults, submissionReviewError, createSubmissionReviewDrafts } from '@/lib/creator/submission-review'
import { SubmissionRequirementsReview } from '@/components/admin/submission-requirements-review'
import { CreatorIcon, type CreatorIconName } from '@/components/creator/creator-icon'
import { audienceReviewError, verifiedRecordingViews, type AudienceCheck } from '@/lib/creator/audience-check'
import { SubmissionAudienceCheck } from './submission-audience-check'
import { creatorPaymentQueue, approvalKind, approvalSubmittedAt, approvalTypes, getSubmissionReviewQueues, hasPayoutDestination, isNewInLastDay, publishedVideoEmbedUrl, walletExplorerUrl } from '@/lib/admin/creator-overview'
import type {
  AdminAccount,
  AdminAttributionReport,
  AdminAttributionMetrics,
  AdminCreator,
  AdminDashboard,
  AdminPayment,
  AdminQueueData,
  AdminQueueSubmission,
  AdminReviewedPage,
  AdminSubmissionReviewData,
  AdminSubmission,
  ReviewTarget,
} from '@/components/admin/creator-types'

const CreatorScoreDashboard = dynamic(() => import('./creator-score-dashboard').then(module => module.CreatorScoreDashboard))
type Tab = 'scores' | 'settings' | 'overview' | 'metrics' | 'performance' | 'attribution' | 'sprints' | 'submissions' | 'cta-library' | 'accounts' | 'payments' | 'creators' | 'invites'
const payoutReductions = [10, 25, 50] as const

export default function CreatorAdminPage() {
  const { data: access, error: accessError, isLoading: accessLoading, mutate: mutateAccess } = useSWR<{ unlocked: boolean; email: string }>('/api/admin/creator/session', apiGet)
  const router = useRouter()
  const page = adminPage(router.pathname)
  const tab = (router.pathname === '/admin/invitations' ? 'invites' : router.pathname === '/admin/cta-library' ? 'cta-library' : page?.section || 'overview') as Tab
  const usesDashboard = tab !== 'invites' && tab !== 'cta-library'
  const needsCoverage = tab === 'settings' || tab === 'attribution'
  const dashboardUrl = router.pathname === '/admin/creators' ? '/api/admin/creator?coverage=0&view=queue'
    : needsCoverage ? '/api/admin/creator' : '/api/admin/creator?coverage=0'
  const { data, error, isLoading, mutate } = useSWR<AdminDashboard | AdminQueueData>(access?.unlocked && usesDashboard ? dashboardUrl : null, apiGet, { refreshInterval: 30_000 })
  const queue = data && 'counts' in data ? data : null
  const dashboard = useMemo(() => data && !('counts' in data) ? normalizeAdminDashboard(data) : null, [data])
  const [queueSelection, setQueueSelection] = useState<string | null>(null)
  const [historyVersion, setHistoryVersion] = useState(0)
  const [selected, setSelected] = useState<ReviewTarget | null>(null)
  const reviewTarget = selected?.resource === 'submission'
    ? { resource: 'submission' as const, item: dashboard?.submissions.find(item => item.id === selected.item.id) || selected.item }
    : selected?.resource === 'creator'
      ? { resource: 'creator' as const, item: dashboard?.creators.find(item => item.id === selected.item.id) || selected.item }
      : selected

  const reviewBalance = reviewTarget?.resource === 'submission' && dashboard
    ? creatorContentBalances(dashboard.submissions.filter(post => post.creatorProfileId === reviewTarget.item.creatorProfileId),
        dashboard.payments.filter(payment => payment.creatorProfileId === reviewTarget.item.creatorProfileId))
    : undefined

  if (accessError) return <p role="alert" className="admin-notice">Could not verify admin access. Reload to retry.</p>
  if (accessLoading && !access) return <CenteredLoader />
  if (!access?.unlocked || (error instanceof ApiClientError && error.status === 401)) return <AdminPasswordGate onUnlocked={() => void mutateAccess()} />

  return (
    <div className="w-full">
      <CreatorHeader eyebrow="Creator program" title={page?.title || 'Review queue'} description={page?.description || 'The next approvals that need your attention.'} />

      {tab === 'invites' ? <CreatorInvitesPanel /> : tab === 'cta-library' ? <CtaLibraryAdminPanel /> :
        error && !data ? <p role="alert" className="admin-notice">Could not load the workspace. <button className="underline" onClick={() => void mutate()}>Try again</button></p> :
        queue ? <Overview data={queue} historyVersion={historyVersion} onSelectSubmission={item => setQueueSelection(item.id)} onRefresh={async () => { await mutate() }} /> :
        isLoading || !dashboard ? <CenteredLoader /> : <DashboardView tab={tab} data={dashboard} onSelect={setSelected} onRefresh={async () => { await mutate() }} />}
      {queueSelection ? <ScopedSubmissionReview key={queueSelection} id={queueSelection} onClose={() => setQueueSelection(null)}
        onRefresh={async () => { await mutate() }}
        onSaved={async () => { setQueueSelection(null); setHistoryVersion(version => version + 1); await mutate() }} /> : null}
      {selected ? <ReviewDialog key={`${selected.resource}-${selected.item.id}-${reviewTarget?.resource === 'submission' ? reviewTarget.item.analyticsStorageKey ?? '' : ''}`} target={reviewTarget!} contentBalance={reviewBalance} creator={selected.resource !== 'creator' ? dashboard?.creators.find(creator => creator.id === selected.item.creatorProfileId) : undefined} payments={dashboard?.payments || []} metrics={dashboard?.attributionMetrics || []} open onOpenChange={(open) => { if (!open) setSelected(null) }} onRefresh={async () => { await mutate() }} onSaved={async () => { await mutate(); setSelected(null) }} /> : null}
    </div>
  )
}

function ScopedSubmissionReview({ id, onClose, onRefresh, onSaved }: {
  id: string; onClose: () => void; onRefresh: () => Promise<void>; onSaved: () => Promise<void>
}) {
  const { data, error, mutate } = useSWR<AdminSubmissionReviewData>(`/api/admin/creator?view=review&id=${encodeURIComponent(id)}`, apiGet, { refreshInterval: 30_000 })
  if (!data) return <Dialog open onOpenChange={open => { if (!open) onClose() }}>
    <DialogContent>
      <DialogHeader><DialogTitle>Review submission</DialogTitle><DialogDescription>{error ? 'The submission could not load.' : 'Loading the submission and payment history.'}</DialogDescription></DialogHeader>
      {error ? <Button variant="outline" onClick={() => void mutate()}>Try again</Button> : <CenteredLoader />}
    </DialogContent>
  </Dialog>
  return <ReviewDialog key={data.target.analyticsStorageKey ?? data.target.id} target={{ resource: 'submission', item: data.target }} creator={data.creator} payments={data.payments} metrics={data.metrics}
    contentBalance={{ ...data.balance, unpaid: new Map(data.balance.unpaid) }} open onOpenChange={open => { if (!open) onClose() }}
    onRefresh={async () => { await Promise.all([mutate(), onRefresh()]) }} onSaved={onSaved} />
}

function DashboardView({ tab, data, onSelect, onRefresh }: { tab: Tab; data: AdminDashboard; onSelect: (target: ReviewTarget) => void; onRefresh: () => Promise<void> }) {
  if (tab === 'scores') return <CreatorScoreDashboard />
  if (tab === 'sprints') return <CreatorSprintsPanel submissions={data.submissions} payments={data.payments} onSelectSubmission={(item) => onSelect({ resource: 'submission', item })} />
  if (tab === 'settings') return <CreatorProgramSettings data={data} onRefresh={onRefresh} />
  if (tab === 'attribution') return <CreatorAttributionDashboard data={data} onSelectCreator={(item) => onSelect({ resource: 'creator', item })} onSelectAccount={(item) => onSelect({ resource: 'account', item })} />
  if (tab === 'submissions') return <ResourceSection title="Video submissions"><SubmissionList items={data.submissions} payments={data.payments} onSelect={onSelect} /></ResourceSection>
  if (tab === 'accounts') return <ResourceSection title="Social accounts"><SocialAccountsPanel data={data} onReviewAccount={item => onSelect({ resource: 'account', item })} onSelectSubmission={item => onSelect({ resource: 'submission', item })} /></ResourceSection>
  if (tab === 'payments') return <ResourceSection title="Creator payments"><PaymentsPanel data={data} onSelect={onSelect} onRefresh={onRefresh} /></ResourceSection>
  if (tab === 'creators') return <ResourceSection title="Creators"><div className="mb-5"><CreatorRegistrationMetrics creators={data.creators} accounts={data.accounts} /></div><CreatorList items={data.creators} accounts={data.accounts} onSelect={onSelect} /></ResourceSection>
  return <Overview data={data} onSelectSubmission={item => {
    const submission = data.submissions.find(row => row.id === item.id)
    if (submission) onSelect({ resource: 'submission', item: submission })
  }} onRefresh={onRefresh} />
}

function CtaLibraryAdminPanel() {
  const { data, isLoading, mutate } = useSWR<{ items: CreatorCtaLibraryItem[] }>('/api/admin/creator/cta-library', apiGet)
  if (isLoading || !data) return <CenteredLoader />
  const pending = data.items.filter((item) => item.status === 'pending')
  return <ResourceSection title="CTA library"><div className="mb-5 flex items-center gap-2 text-xs text-zinc-500"><span className="rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-700">{pending.length} pending</span><span>{data.items.length} total submissions</span></div>{data.items.length ? <div className="grid gap-4 lg:grid-cols-2">{data.items.map((item) => <CtaReviewCard key={item.id} item={item} onSaved={async () => { await mutate() }} />)}</div> : <EmptyState title="No CTA samples" description="Creator submissions from the CTA generator will appear here." />}</ResourceSection>
}

function CtaReviewCard({ item, onSaved }: { item: CreatorCtaLibraryItem; onSaved: () => Promise<void> }) {
  const [reviewNote, setReviewNote] = useState(item.reviewNote || '')
  const [saving, setSaving] = useState<'approved' | 'rejected' | null>(null)
  const video = item.assetContentType === 'video/mp4'
  async function review(status: 'approved' | 'rejected') {
    setSaving(status)
    try {
      await apiPatch('/api/admin/creator/cta-library', { id: item.id, status, reviewNote: reviewNote || null })
      toast.success(status === 'approved' ? 'CTA added to the creator library' : 'CTA submission rejected')
      await onSaved()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Could not review CTA submission')
    } finally {
      setSaving(null)
    }
  }
  return <article className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.035)]"><div className="relative aspect-video bg-zinc-950">{video ? <video className="size-full object-contain" src={item.assetUrl} controls preload="metadata" /> : <SkeletonImage src={item.assetUrl} alt={item.title} sizes="(min-width: 1024px) 50vw, 100vw" className="object-contain" unoptimized />}</div><div className="p-5"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate text-base font-semibold">{item.title}</h3><p className="mt-1 text-xs text-zinc-500">{item.creatorName} · {video ? 'Video (MP4)' : 'Screenshot (PNG)'} · {formatDate(String(item.createdAt))}</p></div><StatusPill status={item.status} /></div><div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-zinc-50 p-3 text-xs"><span><span className="block text-zinc-400">Template</span><span className="mt-1 block font-medium">{item.templateId}</span></span><span><span className="block text-zinc-400">Canvas</span><span className="mt-1 block font-medium">{item.formatId}</span></span></div><label className="mt-4 grid gap-2 text-xs font-medium">Review note<textarea className="min-h-20 resize-y rounded-xl border border-zinc-200 p-3 text-sm outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-100" value={reviewNote} maxLength={1000} placeholder="Optional feedback visible to the creator" onChange={(event) => setReviewNote(event.target.value)} /></label><div className="mt-4 grid grid-cols-2 gap-2"><Button variant="outline" className="rounded-xl" disabled={saving !== null} onClick={() => void review('rejected')}>{saving === 'rejected' ? <Loader2 className="animate-spin" /> : <XCircle />}Reject</Button><Button className="rounded-xl" disabled={saving !== null} onClick={() => void review('approved')}>{saving === 'approved' ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}Approve</Button></div></div></article>
}

function Overview({ data, onSelectSubmission, onRefresh, historyVersion = 0 }: {
  data: AdminDashboard | AdminQueueData
  onSelectSubmission: (item: AdminQueueSubmission) => void
  onRefresh: () => Promise<void>
  historyVersion?: number
}) {
  const reviewQueues = useMemo(() => getSubmissionReviewQueues<AdminQueueSubmission>(data), [data])
  const compact = 'counts' in data
  const wrongCampaignCreators = useMemo(() => new Set('counts' in data ? [] : data.creators
    .filter(creator => creator.warnings?.some(warning => warning.category === 'wrong_campaign'))
    .map(creator => creator.id)), [data])
  const { data: campaigns, mutate: refreshCampaigns } = useSWR<{ sprints: MoveCampaign[] }>(
    compact ? '/api/admin/creator/sprints?view=move' : '/api/admin/creator/sprints', apiGet,
  )
  const [reviewed, setReviewed] = useState(false)
  const [search, setSearch] = useState('')
  const [reviewedLimit, setReviewedLimit] = useState(30)
  const deferredSearch = useDeferredValue(search.trim())
  const history = useSWRInfinite<AdminReviewedPage>((index, previous) => {
    if (!compact || !reviewed || index && !previous?.next) return null
    return '/api/admin/creator?' + new URLSearchParams({
      view: 'reviewed', search: deferredSearch, ...(previous?.next ?? {}),
    })
  }, apiGet)
  const { mutate: refreshHistory } = history
  const historyVersionSeen = useRef(historyVersion)
  useEffect(() => {
    if (historyVersionSeen.current === historyVersion) return
    historyVersionSeen.current = historyVersion
    if (reviewed) void refreshHistory()
  }, [historyVersion, reviewed, refreshHistory])
  const reviewedPosts = !reviewed ? [] : compact
    ? history.data?.flatMap(page => page.submissions) ?? []
    : data.submissions.filter(item =>
      ['approved', 'paid'].includes(item.status) && `${item.creatorName} ${item.socialHandle ?? ''} ${item.title} ${item.sprintName ?? ''}`.toLowerCase().includes(deferredSearch.toLowerCase()),
    ).slice(0, reviewedLimit + 1)
  const hasMore = compact ? Boolean(history.data?.at(-1)?.next) : reviewedPosts.length > reviewedLimit
  const queueRow = (item: AdminQueueSubmission) => <QueueRow
    key={item.id}
    item={item}
    showWrongCampaignWarning={!reviewed && (item.hasWrongCampaignWarning ?? wrongCampaignCreators.has(item.creatorProfileId))}
    onClick={() => onSelectSubmission(item)}
  />
  const row = (item: AdminQueueSubmission) => (
    <DraggableCampaignSubmission key={item.id} submission={item}>
      {queueRow(item)}
    </DraggableCampaignSubmission>
  )
  const queueSubmissions: AdminQueueSubmission[] = data.submissions
  const waitingForAnalytics = queueSubmissions.filter(item => item.awaitingAnalyticsVideo || item.analyticsVideoRequest)
  const initialFacialSubmissions = queueSubmissions.filter(item => !item.awaitingAnalyticsVideo && !item.analyticsVideoRequest && isFacialSubmissionWaitingForReview(item))
  const attentionCount = reviewQueues.reduce((total, queue) => total + queue.items.length, 0)
  const counts = compact ? data.counts : legacyQueueCounts(data)
  const pendingCount = counts.pendingCount - initialFacialSubmissions.filter(item => item.status === 'pending').length

  return (
    <CampaignSubmissionMoves campaigns={campaigns?.sprints ?? []} onMoved={() => Promise.all([onRefresh(), refreshCampaigns(), ...(reviewed && compact ? [refreshHistory()] : [])])}>

      <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Videos" newValue={counts.newVideos} value={counts.videoCount} detail={`${pendingCount} awaiting review`} asset="video-submissions" />
        <Metric label="Accounts" newValue={counts.newAccounts} value={counts.accountCount} detail="Connected publishing profiles" icon={BadgeCheck} />
        <Metric label="Outstanding" newValue={formatMoney(counts.newOutstandingCents, 'USD')} value={formatMoney(counts.outstandingCents, 'USD')} detail={`${counts.paymentCount} payments`} icon={CircleDollarSign} />
      </div>
      <div className="mt-7"><BundledPayoutQueue data={data} onRefresh={onRefresh} /></div>
      <section className="mt-7">
        <div className="mb-4"><p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">Review queues</p><div className="mt-2 flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-2xl font-semibold tracking-[-0.045em]">Campaign review queues</h2><span className="text-xs tabular-nums text-zinc-400">{attentionCount} awaiting review</span></div></div>
        <ReachViewGuide />
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button variant={reviewed ? 'outline' : 'default'} size="sm" aria-pressed={!reviewed} onClick={() => setReviewed(false)}>Awaiting review</Button>
          <Button variant={reviewed ? 'default' : 'outline'} size="sm" aria-pressed={reviewed} onClick={() => setReviewed(true)}>Approved &amp; paid</Button>
          {reviewed ? <input type="search" aria-label="Find reviewed submissions" placeholder="Find a creator or submission" value={search} maxLength={200} onChange={event => { setSearch(event.target.value); setReviewedLimit(30) }} className="creator-field !w-auto" /> : null}
        </div>
        {reviewed ? (
          compact && history.error ? <p role="alert" className="admin-notice">Could not load reviewed submissions. <button className="underline" onClick={() => void history.mutate()}>Try again</button></p> :
          compact && history.isLoading ? <CenteredLoader /> :
          reviewedPosts.length ? <div className="creator-surface px-3">
            <div className="admin-list">{(compact ? reviewedPosts : reviewedPosts.slice(0, reviewedLimit)).map(row)}</div>
            {hasMore ? <Button className="m-3" size="sm" variant="outline" disabled={history.isValidating} onClick={() => { if (compact) void history.setSize(history.size + 1); else setReviewedLimit(limit => limit + 30) }}>Show more</Button> : null}
          </div> : <EmptyState title="No matching submissions" description="Approved and paid submissions will appear here." />
        ) : attentionCount || initialFacialSubmissions.length ? <div className="grid gap-6">{reviewQueues.map(queue => <div key={queue.id} className="grid gap-2">
          <CampaignReviewQueue queueId={queue.id} label={queue.label}>
            <div className="flex items-center justify-between gap-3 px-5 py-4"><div><h3 id={`review-queue-${queue.id}`} className="text-sm font-semibold">{queue.label}</h3><p className="mt-1 text-xs text-zinc-400">{queue.priority.length ? 'Oldest first within each group' : 'Oldest submission first'}</p></div><span className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-zinc-600">{queue.items.length}</span></div>
            {queue.priority.length ? (
              <section aria-label="Mogging Anchor priority" className="admin-anchor-priority mx-3 mb-2.5 overflow-hidden rounded-xl border border-blue-200 bg-blue-50 px-1">
                {queue.priority.map(target => row(target.item))}
              </section>
            ) : null}
            {queue.standard.length ? (
              <div className="admin-list px-3">{queue.standard.map(target => row(target.item))}</div>
            ) : !queue.items.length ? (
              <p className="border-t border-zinc-100 px-5 py-5 text-sm text-zinc-400">No submissions waiting.</p>
            ) : null}
          </CampaignReviewQueue>
          {queue.id === 'detailed-analysis' ? <details className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
            <summary className="cursor-pointer px-5 py-4 text-sm font-semibold">
              Initial video submissions <span className="ml-1 rounded-full bg-zinc-100 px-2.5 py-1 text-xs tabular-nums text-zinc-600">{initialFacialSubmissions.length}</span>
            </summary>
            <p className="border-t border-zinc-100 px-5 py-3 text-xs text-zinc-500">These videos enter the review queue when the creator submits analytics showing at least 20K views.</p>
            {initialFacialSubmissions.length ? <div className="admin-list px-3">
              {initialFacialSubmissions.map(queueRow)}
            </div> : <p className="px-5 pb-4 text-xs text-zinc-400">No initial submissions waiting.</p>}
          </details> : null}
        </div>)}</div> : <EmptyState title="You’re all caught up" description="New submissions ready for review will appear here." />}
        {!reviewed && waitingForAnalytics.length ? <section aria-label="Waiting for creator analytics" className="creator-surface mt-6 overflow-hidden">
          <h3 className="px-5 py-4 text-sm font-semibold">Waiting for creator analytics · {waitingForAnalytics.length}</h3>
          <div className="admin-list px-3">{waitingForAnalytics.map(queueRow)}</div>
        </section> : null}
      </section>
    </CampaignSubmissionMoves>
  )
}

function legacyQueueCounts(data: AdminDashboard): AdminQueueData['counts'] {
  const outstanding = data.payments.filter(item => item.status === 'pending' || item.status === 'processing')
  return {
    videoCount: data.submissions.length,
    pendingCount: data.submissions.filter(item => item.status === 'pending' && !item.analyticsVideoRequest).length,
    newVideos: data.submissions.filter(item => isNewInLastDay(item.createdAt)).length,
    accountCount: data.accounts.length,
    newAccounts: data.accounts.filter(item => isNewInLastDay(item.createdAt)).length,
    paymentCount: outstanding.length,
    outstandingCents: outstanding.reduce((total, item) => total + item.amountCents, 0),
    newOutstandingCents: outstanding.filter(item => isNewInLastDay(item.createdAt)).reduce((total, item) => total + item.amountCents, 0),
  }
}

function CreatorRegistrationMetrics({ creators, accounts }: { creators: AdminCreator[]; accounts: AdminAccount[] }) {
  const firstConnections = new Map<string, string>()
  for (const account of accounts) {
    const first = firstConnections.get(account.creatorProfileId)
    if (!first || Date.parse(account.createdAt) < Date.parse(first)) firstConnections.set(account.creatorProfileId, account.createdAt)
  }
  const connected = creators.filter((creator) => creator.accountCount > 0).length
  return <div className="grid gap-3 sm:grid-cols-3">
    <Metric label="Total creators" value={creators.length} newValue={creators.filter((creator) => isNewInLastDay(creator.createdAt)).length} detail="Unique creator registrations" icon={UsersRound} />
    <Metric label="No account connected" value={creators.length - connected} newValue={creators.filter((creator) => !creator.accountCount && isNewInLastDay(creator.createdAt)).length} detail="Registered, awaiting connection" icon={UserRound} />
    <Metric label="Account connected" value={connected} newValue={creators.filter((creator) => { const first = firstConnections.get(creator.id); return first && isNewInLastDay(first) }).length} detail="Creators with at least one account" icon={BadgeCheck} />
  </div>
}

function Metric({ label, value, newValue, detail, icon: Icon, asset }: { label: string; value: string | number; newValue?: string | number; detail: string; icon?: typeof UsersRound; asset?: CreatorIconName }) {
  return <div className="admin-metric"><div className="flex items-center justify-between"><p className="text-sm font-medium text-zinc-500">{label}</p>{asset ? <CreatorIcon name={asset} className="size-10" /> : Icon ? <span className="grid size-9 place-items-center rounded-xl bg-zinc-100"><Icon className="size-4" /></span> : null}</div><div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1"><p className="text-3xl font-semibold tracking-[-0.055em]">{value}</p>{newValue !== undefined ? <span className="text-[11px] font-medium text-emerald-700">+{newValue} new</span> : null}</div><p className="mt-1 text-xs text-zinc-400">{detail}</p></div>
}

function ResourceSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section aria-label={title}>{children}</section>
}

export function SubmissionList({ items, payments, onSelect }: { items: AdminSubmission[]; payments: AdminPayment[]; onSelect: (target: ReviewTarget) => void }) {
  const [filters, setFilters] = useState<SubmissionFilters>(defaultSubmissionFilters)
  const [limit, setLimit] = useState(50)
  const paymentIds = new Set(payments.map((payment) => payment.submissionId))
  const results = useMemo(() => filterSubmissions(items, filters), [items, filters])
  const groups = groupSubmissions(results.slice(0, limit), filters.group)
  const groupCounts = new Map(groupSubmissions(results, filters.group).map(group => [group.id, group.items.length]))
  const campaigns = [...new Map(items.map(item => [submissionCampaignKey(item), submissionCampaignLabel(item)])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const platforms = [...new Set(items.map(item => item.platform))].sort()
  const hasFilters = (Object.keys(defaultSubmissionFilters) as (keyof SubmissionFilters)[]).some(key => filters[key] !== defaultSubmissionFilters[key])
  const extraCount = Number(filters.attention !== 'all') + Number(Boolean(filters.from)) + Number(Boolean(filters.to))
  function update<K extends keyof SubmissionFilters>(key: K, value: SubmissionFilters[K]) {
    setFilters(current => ({ ...current, [key]: value }))
    setLimit(50)
  }
  function reset() { setFilters(defaultSubmissionFilters); setLimit(50) }
  if (!items.length) return <EmptyState title="No video submissions" description="Creator uploads will appear here." />
  return <>
    <div className="mb-5 space-y-4 rounded-2xl border border-zinc-200 bg-zinc-50/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 basis-72"><Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-400" /><input type="search" aria-label="Search video submissions" placeholder="Search creator, @handle, video, campaign, or post link…" value={filters.query} onChange={event => update('query', event.target.value)} className="creator-field !h-11 !pl-10 !text-sm" /></div>
        {hasFilters ? <Button variant="ghost" size="sm" onClick={reset}>Reset filters</Button> : null}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Submission status">
        {submissionStatuses.map(status => <button key={status.value} type="button" aria-pressed={filters.status === status.value} onClick={() => update('status', status.value)} className={cn('inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors', filters.status === status.value ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-400')}>
          {status.label}<span className={cn('tabular-nums', filters.status === status.value ? 'text-white/60' : 'text-zinc-400')}>{status.value === 'all' ? items.length : items.filter(item => item.status === status.value).length}</span>
        </button>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SubmissionFilterField label="Campaign"><select value={filters.campaign} onChange={event => update('campaign', event.target.value)} className="creator-field !h-10 !text-xs"><option value="all">All campaigns</option>{campaigns.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></SubmissionFilterField>
        <SubmissionFilterField label="Video type"><select value={filters.category} onChange={event => update('category', event.target.value)} className="creator-field !h-10 !text-xs"><option value="all">All video types</option>{Object.entries(submissionReviewQueueLabels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></SubmissionFilterField>
        <SubmissionFilterField label="Platform"><select value={filters.platform} onChange={event => update('platform', event.target.value)} className="creator-field !h-10 !text-xs"><option value="all">All platforms</option>{platforms.map(platform => <option key={platform} value={platform}>{capitalize(platform)}</option>)}</select></SubmissionFilterField>
        <SubmissionFilterField label="Sort by"><select value={filters.sort} onChange={event => update('sort', event.target.value as SubmissionFilters['sort'])} className="creator-field !h-10 !text-xs"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="views">Most views</option><option value="creator">Creator A–Z</option></select></SubmissionFilterField>
        <SubmissionFilterField label="Group by"><select value={filters.group} onChange={event => update('group', event.target.value as SubmissionFilters['group'])} className="creator-field !h-10 !text-xs"><option value="none">No grouping</option><option value="campaign">Campaign</option><option value="category">Video type</option><option value="status">Status</option><option value="creator">Creator</option></select></SubmissionFilterField>
      </div>
      <details className="border-t border-zinc-200/70 pt-3">
        <summary className="w-fit cursor-pointer text-xs font-medium text-zinc-500">More filters{extraCount ? ` · ${extraCount} active` : ''}</summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <SubmissionFilterField label="Review flags"><select value={filters.attention} onChange={event => update('attention', event.target.value as SubmissionFilters['attention'])} className="creator-field !h-10 !text-xs"><option value="all">All submissions</option><option value="rereviews">Rereview requested</option><option value="unread">Unread messages</option><option value="audience">Audience needs review</option></select></SubmissionFilterField>
          <SubmissionFilterField label="Submitted from"><input type="date" value={filters.from} max={filters.to || undefined} onChange={event => update('from', event.target.value)} className="creator-field !h-10 !text-xs" /></SubmissionFilterField>
          <SubmissionFilterField label="Submitted through"><input type="date" value={filters.to} min={filters.from || undefined} onChange={event => update('to', event.target.value)} className="creator-field !h-10 !text-xs" /></SubmissionFilterField>
        </div>
        {filters.from && filters.to && filters.from > filters.to ? <p role="alert" className="mt-2 text-xs text-red-600">Choose an end date on or after the start date.</p> : null}
      </details>
    </div>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500"><p role="status" aria-live="polite"><span className="font-medium tabular-nums text-zinc-800">{results.length.toLocaleString()}</span> of {items.length.toLocaleString()} submissions{results.length > limit ? ` · showing ${limit}` : ''}</p><span>Search matches all words, in any order.</span></div>
    {results.length ? <div className="space-y-5">{groups.map(group => <section key={group.id} aria-label={group.label}>
      {filters.group !== 'none' ? <div className="mb-2 flex items-center gap-2"><h2 className="text-sm font-semibold">{group.label}</h2><span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs tabular-nums text-zinc-500">{groupCounts.get(group.id)}</span></div> : null}
      <div className="admin-list">{group.items.map(item => <SubmissionResultRow key={item.id} item={item} hasPayment={paymentIds.has(item.id)} onClick={() => onSelect({ resource: 'submission', item })} />)}</div>
    </section>)}</div> : <div className="rounded-2xl border border-dashed border-zinc-200 py-12 text-center"><Search aria-hidden className="mx-auto mb-3 size-5 text-zinc-400" /><h2 className="text-sm font-semibold">No matching submissions</h2><p className="mt-1 text-xs text-zinc-500">Try another search or broaden your filters.</p><Button className="mt-4" variant="outline" size="sm" onClick={reset}>Reset filters</Button></div>}
    {results.length > limit ? <div className="mt-5 flex justify-center"><Button variant="outline" onClick={() => setLimit(current => current + 50)}>Show {Math.min(50, results.length - limit)} more submissions</Button></div> : null}
  </>
}

function SubmissionFilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-xs font-medium text-zinc-500"><span>{label}</span>{children}</label>
}

function SubmissionResultRow({ item, hasPayment, onClick }: { item: AdminSubmission; hasPayment: boolean; onClick: () => void }) {
  const views = submissionViews(item)
  const needsAudience = item.audienceCheck?.status === 'needs_review' && !item.audienceCheck.review
  return <button type="button" onClick={onClick} className="admin-resource-row group flex w-full min-w-0 items-start gap-3 text-left sm:gap-4">
    <SkeletonAvatar src={item.creatorAvatarUrl} alt={`${item.creatorName} profile photo`} size={44} className="size-11 shrink-0 rounded-full bg-zinc-100" fallback={<span className="grid size-full place-items-center text-zinc-500"><Camera className="size-5" /></span>} />
    <span className="min-w-0 flex-1">
      <span title={item.title} className="block truncate text-sm font-semibold tracking-[-0.02em]">{item.title}</span>
      <span className="mt-1 block truncate text-xs text-zinc-500">{item.creatorName}{item.socialHandle ? ` · @${item.socialHandle.replace(/^@/, '')}` : ''} · {capitalize(item.platform)} · {formatDate(item.createdAt)}</span>
      <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-zinc-500">
        <span className="max-w-full truncate rounded-md bg-zinc-100 px-2 py-1 text-zinc-600">{submissionCampaignLabel(item)}</span>
        {views != null ? <span className="tabular-nums">{views.toLocaleString()} {item.adminViewCountThreshold != null ? 'verified' : 'submitted'} views</span> : null}
        {item.analyticsVideoRequest ? <span className="text-amber-700">Waiting for analytics video</span> : item.reviewRequestedAt ? <span className="text-sky-700">Rereview requested</span> : hasPayment ? <span>Payment created</span> : null}
        {needsAudience ? <span className="text-amber-700">Audience needs review</span> : null}
      </span>
    </span>
    <span className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
      {item.unreadMessages ? <span className="rounded-full bg-[#007aff] px-2 py-1 text-[11px] text-white">{item.unreadMessages} new</span> : null}
      <StatusPill status={item.status} /><ArrowUpRight aria-hidden className="hidden size-4 text-zinc-300 group-hover:text-black sm:block" />
    </span>
  </button>
}

function AccountAvatar({ account }: { account: AdminAccount }) {
  return <SkeletonAvatar src={account.avatarUrl} alt={`${creatorAccountLabel(account)} profile photo`} size={44} className="size-11 rounded-full bg-zinc-100" fallback={<span className="grid size-full place-items-center text-sm font-semibold text-zinc-500">{creatorAccountLabel(account).replace(/^@/, '').charAt(0).toUpperCase()}</span>} />
}

function accountProfileUrl(account: AdminAccount) {
  return account.profileUrl || (account.handle ? `https://www.${account.platform}.com/${account.platform === 'tiktok' ? '@' : ''}${account.handle}` : null)
}

const CryptoPayoutQueue = dynamic(() => import('@/components/admin/crypto-payout-queue'))

function PaymentsPanel({ data, onSelect, onRefresh }: { data: AdminDashboard; onSelect: (target: ReviewTarget) => void; onRefresh: () => Promise<void> }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [method, setMethod] = useState<AdminPayment['paymentOption']>('crypto')
  const methods = ['crypto', 'paypal', 'bank_transfer'] as const
  const { unpaid, held, history, groups, lineMethod, totals, balances, debts } = creatorPaymentQueue(data)
  const selected = unpaid.find(item => item.id === selectedId)
  const methodGroups = groups.flatMap(group => {
    const lines = group.lines.filter(line => lineMethod(line) === method)
    return lines.length ? [{ ...group, lines, amountCents: lines.reduce((total, line) => total + line.amountCents, 0), processingCents: lines.reduce((total, line) => total + line.processingCents, 0) }] : []
  })
  const methodHistory = history.filter(payment => payment.paymentOption === method)
  const options = [
    { id: 'paypal', label: 'PayPal' },
    ...payoutChains.map(chain => ({ id: chain, label: `USDC on ${payoutNetworks[chain].label}` })),
    { id: 'bank_transfer', label: 'Bank transfer' },
    ...(totals.has('crypto') ? [{ id: 'crypto', label: 'Other crypto' }] : []),
  ]
  const showAmounts = (option: string) => {
    const amounts = totals.get(option)
    return amounts ? [...amounts].sort(([a], [b]) => Number(b === 'USD') - Number(a === 'USD') || a.localeCompare(b))
      .map(([currency, amount]) => formatMoney(amount, currency)).join(' · ') : formatMoney(0, 'USD')
  }
  return <>
    <section aria-label="Payout totals" className="mb-7 overflow-hidden rounded-2xl border border-emerald-200 bg-emerald-50/50">
      <div className="flex flex-wrap items-end justify-between gap-4 px-5 py-4">
        <div><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-700">To pay now</p><p className="mt-1 max-w-xl text-xs leading-5 text-zinc-600">Requested payouts and earnings due after approval, across all payment methods.</p></div>
        <p className="text-3xl font-semibold tracking-[-0.04em] tabular-nums">{showAmounts('ready')}</p>
      </div>
      <dl className="flex flex-wrap gap-x-7 gap-y-3 border-t border-emerald-100 px-5 py-3">
        {[['processing', 'Processing'], ...(totals.has('review') ? [['review', 'Under re-review']] : [])].map(([key, label]) => <div key={key}>
          <dt className="text-xs font-medium text-zinc-600">{label}</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums">{showAmounts(key)}</dd>
        </div>)}
        {debts.size > 0 ? <div><dt className="text-xs font-medium text-zinc-600">Creator balance offsets</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{formatMoney(-[...debts.values()].reduce((sum, amount) => sum + amount, 0), 'USD')}</dd></div> : null}
      </dl>
      <dl aria-label="To pay now by method" className="flex flex-wrap border-t border-emerald-100 bg-white/70">
        {options.map(option => <div key={option.id} className="min-w-32 flex-1 px-5 py-3">
          <dt className="text-xs font-medium text-zinc-600">{option.label}</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums">{showAmounts(option.id)}</dd>
        </div>)}
      </dl>
    </section>
    <div role="group" aria-label="Payout method" className="mb-6 flex flex-wrap gap-2">
      {methods.map(option => <Button key={option} size="sm" variant={method === option ? 'default' : 'outline'} aria-pressed={method === option}
        onClick={() => { setSelectedId(null); setMethod(option) }}>{creatorPaymentLabel(option)}</Button>)}
    </div>
    {method === 'crypto' && <CryptoPayoutQueue onRefresh={onRefresh} />}
    <BundledPayoutQueue key={method} data={data} onRefresh={onRefresh} method={method} />
    <h2 className="text-sm font-semibold">Pay after approval</h2><p className="mb-3 mt-1 text-xs leading-5 text-zinc-500">These creators have not enabled bundled payouts. No creator payout request is required.</p>
    {methodGroups.length ? <div className="space-y-4">{methodGroups.map(group => <section key={`${group.creatorProfileId}:${group.currency}`} aria-label={`${group.creatorName} outstanding payments`} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-50/70 px-5 py-4">
        <div><h3 className="text-sm font-semibold">{group.creatorName}</h3><span className="mt-1 inline-block rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600">Pay after approval</span><p className="mt-1 text-xs text-zinc-500">{group.lines.length} {group.lines.length === 1 ? 'item' : 'items'} · {creatorPaymentLabel(method)}</p></div>
        <div className="text-right"><p className="text-xs text-zinc-500">Total to pay</p><p className="text-xl font-semibold tabular-nums">{formatMoney(group.amountCents, group.currency)}</p>{group.processingCents > 0 ? <p className="mt-1 text-xs text-amber-700">{formatMoney(group.processingCents, group.currency)} already processing · excluded</p> : null}</div>
      </div>
      <ul className="divide-y divide-zinc-100">{group.lines.map(line => <li key={line.id}><button type="button" className="flex w-full items-start gap-3 px-5 py-4 text-left transition-colors hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sky-500" onClick={() => { if (line.payment) onSelect({ resource: 'payment', item: line.payment }); else setSelectedId(line.id) }}>
        <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-2"><span className="break-words text-sm font-medium">{line.title}</span><span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', line.kind === 'Rereview' ? 'bg-violet-50 text-violet-700' : 'bg-zinc-100 text-zinc-600')}>{line.kind}</span></span><span className="mt-1 block text-xs leading-5 text-zinc-500">{line.submission ? `${capitalize(line.submission.platform)}${line.submission.socialHandle ? ` · @${line.submission.socialHandle.replace(/^@/, '')}` : ''}` : 'Scheduled payment'}{line.paidCents > 0 ? <> · {formatMoney(line.paidCents, group.currency)} previously paid</> : null}{line.processingCents > 0 ? <> · {formatMoney(line.processingCents, group.currency)} processing</> : null}</span></span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{formatMoney(line.amountCents, group.currency)}</span><ArrowUpRight className="mt-0.5 size-4 shrink-0 text-zinc-400" />
      </button></li>)}</ul>
    </section>)}</div> : <p className="text-sm text-zinc-500">No approved earnings awaiting payout.</p>}
    {held.length ? <section className="mt-8"><h2 className="text-sm font-semibold">On hold · not requested</h2><p className="mt-1 text-xs leading-5 text-zinc-500">These creators enabled “I want bundled payouts” in Money. Do not send these earnings until they tap “Pay me now.” Only the requested amount moves to the payout queue above.</p><div className="mt-3 space-y-4">{held.map(({ creator, plan }) => <section key={creator.id} aria-label={`${creator.displayName} payout on hold`} className="overflow-hidden rounded-2xl border border-amber-200 bg-amber-50/40">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-amber-100 px-5 py-4"><div><h3 className="text-sm font-semibold">{creator.displayName}</h3><span className="mt-2 inline-block rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-900">{creatorPaymentLabel(creator.paymentOption)} · request required</span><button type="button" className="mt-2 text-xs font-medium underline underline-offset-4" onClick={() => onSelect({ resource: 'creator', item: creator })}>View creator</button></div><div className="text-right"><p className="text-xs text-amber-800">On hold · do not pay yet</p><p className="mt-1 text-xl font-semibold tabular-nums">{formatMoney(plan.amountCents, 'USD')}</p></div></div>
      <div className="px-5"><PayoutVideoBreakdown data={data} lines={plan.lines} /></div>
    </section>)}</div></section> : null}
    {methodHistory.length ? <section className="mt-8"><h2 className="mb-3 text-sm font-semibold">Payment records</h2><PaymentList creators={data.creators} items={methodHistory} onSelect={onSelect} /></section> : null}
    {selected ? <RecordPayoutDialog key={selected.id} submission={selected} availableCents={balances.get(selected.id) ?? 0} creator={data.creators.find(item => item.id === selected.creatorProfileId)} payments={data.payments.filter(item => item.submissionId === selected.id)} onClose={() => setSelectedId(null)} onSaved={async () => { await onRefresh(); setSelectedId(null) }} /> : null}
  </>
}

function RecordPayoutDialog({ submission, availableCents, creator, payments, onClose, onSaved }: { submission: AdminSubmission; availableCents: number; creator?: AdminCreator; payments: AdminPayment[]; onClose: () => void; onSaved: () => Promise<void> }) {
  const contentRef = useRef<HTMLDivElement>(null)
  const scheduled = payments.find(item => ['pending', 'processing'].includes(item.status)) || (!submission.sprintId ? payments.find(item => item.status !== 'paid') : undefined)
  const [reference, setReference] = useState(scheduled?.providerReference || '')
  const [receipt, setReceipt] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const paymentOption = scheduled?.paymentOption || creator?.paymentOption
  const crypto = paymentOption === 'crypto'
  const destination = creator ? creatorPayoutDestination({ ...creator, paymentOption: paymentOption || creator.paymentOption }) : null
  const amount = scheduled?.amountCents ?? availableCents
  async function save() {
    setSaving(true)
    try {
      const receiptImage = receipt ? await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('Could not read receipt'))
        reader.readAsDataURL(receipt)
      }) : undefined
      if (scheduled) await apiPatch('/api/admin/creator/review', { resource: 'payment', id: scheduled.id, expectedAmountCents: amount, status: 'paid', providerReference: reference || null, receiptImage })
      else await apiPost('/api/admin/creator/payments', { submissionId: submission.id, expectedAmountCents: amount, adminViewCountThreshold: submission.adminViewCountThreshold, adminUsAudiencePercent: submission.adminUsAudiencePercent, status: 'paid', providerReference: reference || null, receiptImage })
      toast.success('Payout recorded')
      await onSaved()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not record payout')
    } finally { setSaving(false) }
  }
  return <Dialog open onOpenChange={open => { if (!open && !saving) onClose() }}><DialogContent ref={contentRef} onOpenAutoFocus={event => { event.preventDefault(); contentRef.current?.focus() }} className="creator-dialog max-h-[calc(100dvh-32px)] max-w-md overflow-y-auto !rounded-[28px] p-6">
    <DialogHeader className="pr-8 text-left"><DialogTitle>Record payout</DialogTitle><DialogDescription>{submission.creatorName} · {submission.title}</DialogDescription></DialogHeader>
    <p className="text-3xl font-semibold tabular-nums">{formatMoney(amount, 'USD')}</p>
    <div className="min-w-0 rounded-xl bg-zinc-50 p-4 text-sm"><p className="mb-2 font-semibold">{crypto ? creator?.cryptoNetwork || 'Crypto' : creatorPaymentLabel(paymentOption || 'paypal')}</p><div className="flex items-start justify-between gap-3"><p className="select-text break-all text-zinc-600">{destination || 'No payout destination saved'}</p>{destination ? <button type="button" aria-label="Copy payout destination" className="grid size-8 shrink-0 place-items-center rounded-full text-[#00A8EF] hover:bg-sky-50" onClick={() => void navigator.clipboard.writeText(destination).then(() => toast.success('Payout destination copied')).catch(() => toast.error('Select and copy the payout destination'))}><Copy className="size-4" /></button> : null}</div>{paymentOption === 'paypal' && creator?.paypalMeUrl ? <a className="mt-2 inline-block text-[#00A8EF]" href={creator.paypalMeUrl} target="_blank" rel="noreferrer">Open PayPal.Me ↗</a> : null}</div>
    {paymentOption !== 'paypal' ? <label className="grid gap-2 text-sm font-medium">{crypto ? 'Transaction hash' : 'Bank transfer reference'}<input className="creator-field" value={reference} onChange={event => setReference(event.target.value)} maxLength={180} placeholder="Paste the transaction hash" /></label> : <label className="grid gap-2 text-sm font-medium">PayPal receipt<input type="file" accept="image/jpeg,image/png,image/webp" className="min-w-0 text-sm text-zinc-500 file:mr-3 file:rounded-full file:border-0 file:bg-sky-50 file:px-4 file:py-2 file:font-medium file:text-[#00A8EF]" onChange={event => { const file = event.target.files?.[0]; if (file && file.size > 5 * 1024 * 1024) { event.target.value = ''; setReceipt(null); toast.error('Choose a receipt image up to 5 MB'); return }; setReceipt(file || null) }} /><span className="text-xs font-normal text-zinc-500">JPG, PNG or WebP · up to 5 MB · optional</span></label>}
    {!scheduled && !canReceiveCreatorPayout(creator) ? <p className="text-xs text-amber-700">Save complete payout details and ensure creator access is active before recording a new payment.</p> : null}
    <p className="text-xs leading-5 text-zinc-500">Only mark paid after you have sent the money. This records your manual payout.</p>
    <div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={() => void save()} disabled={saving || amount <= 0 || Boolean(scheduled?.cryptoChain) || !destination || (!scheduled && !canReceiveCreatorPayout(creator))}>{saving ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}Mark paid</Button></div>
  </DialogContent></Dialog>
}

function PaymentList({ items, creators, onSelect }: { items: AdminPayment[]; creators: AdminCreator[]; onSelect: (target: ReviewTarget) => void }) {
  if (!items.length) return <EmptyState title="No payments created" description="Create a payment while reviewing an approved video." />
  return <div className="admin-list">{items.map((item) => <ResourceRow key={item.id} icon={CircleDollarSign} title={formatMoney(item.amountCents, item.currency)} subtitle={`${creators.find(creator => creator.id === item.creatorProfileId)?.bundledPayouts && item.status === 'pending' ? 'On hold · request required · ' : ''}${item.creatorName} · ${item.submissionTitle || 'Manual payment'} · ${formatDate(item.createdAt)}`} status={item.status} meta={creators.find(creator => creator.id === item.creatorProfileId)?.bundledPayouts && item.status === 'pending' ? 'On hold · request required' : creatorPaymentLabel(item.paymentOption)} onClick={() => onSelect({ resource: 'payment', item })} />)}</div>
}

function CreatorList({ items, accounts, onSelect }: { items: AdminCreator[]; accounts: AdminAccount[]; onSelect: (target: ReviewTarget) => void }) {
  if (!items.length) return <EmptyState title="No creators yet" description="Creator profiles will appear here after registration." />
  const accountsByCreator = new Map<string, AdminAccount[]>()
  for (const account of accounts) {
    const connected = accountsByCreator.get(account.creatorProfileId) || []
    connected.push(account)
    accountsByCreator.set(account.creatorProfileId, connected)
  }
  return <div className="admin-list">{items.map((item) => {
    const connected = accountsByCreator.get(item.id) || []
    const identity = connected.map((account) => `${capitalize(account.platform)} ${creatorAccountLabel(account)}`).join(' · ')
    const warningCount = item.warnings?.filter(warning => !warning.resolvedAt).length || 0
    const paymentLabel = hasPayoutDestination(item) ? item.paymentOption === 'crypto' ? item.cryptoNetwork || 'Crypto' : creatorPaymentLabel(item.paymentOption) : 'No payment method'
    return <ResourceRow key={item.id} icon={UserRound} title={identity || item.displayName}
      subtitle={`${item.bundledPayouts ? 'Bundled payouts · creator request required' : 'Pay after video approval'} · ${identity ? item.displayName : 'No social account connected'} · ${item.email} · Joined ${formatDate(item.createdAt)}`}
      status={item.authStatus === 'suspended' ? 'suspended' : hasPayoutDestination(item) ? 'payout_ready' : 'registered'}
      meta={warningCount ? `${warningCount} internal ${warningCount === 1 ? 'warning' : 'warnings'} · ${paymentLabel}` : paymentLabel}
      onClick={() => onSelect({ resource: 'creator', item })} />
  })}</div>
}

function ResourceRow({ icon: Icon, asset, leading, title, subtitle, status, meta, unreadMessages, onClick }: { leading?: React.ReactNode; unreadMessages?: number; icon?: typeof UserRound; asset?: CreatorIconName; title: string; subtitle: string; status: string; meta: string; onClick: () => void }) {
  return <button onClick={onClick} className="admin-resource-row group flex w-full items-center gap-4 text-left">{leading || (asset ? <CreatorIcon name={asset} className="size-12" /> : Icon ? <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-zinc-100"><Icon className="size-5" /></span> : null)}<span className="min-w-0 flex-1"><span title={title} className="block truncate text-sm font-semibold tracking-[-0.02em]">{title}</span><span className="mt-1 block truncate text-xs text-zinc-500">{subtitle}</span></span><span className="hidden max-w-48 truncate text-xs text-zinc-400 md:block">{meta}</span>{unreadMessages ? <span className="rounded-full bg-[#007aff] px-2 py-1 text-[11px] text-white">{unreadMessages} new</span> : null}<StatusPill status={status} /><ArrowUpRight className="size-4 shrink-0 text-zinc-300 transition-[color,transform] duration-150 ease-out group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-black" /></button>
}

function ApprovalBadge({ target }: { target: Exclude<ReviewTarget, { resource: 'payment' }> }) {
  const type = approvalTypes[approvalKind(target)]
  return <span className={cn('inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold', type.color)}>{type.label}</span>
}

function QueueRow({ item, showWrongCampaignWarning, onClick }: { item: AdminQueueSubmission; showWrongCampaignWarning: boolean; onClick: () => void }) {
  const submittedAt = approvalSubmittedAt({ resource: 'submission', item })
  const type = approvalTypes.submission
  return <button type="button" onClick={onClick} className="admin-resource-row flex w-full min-w-0 items-center gap-3 text-left">
    <span className={cn('grid size-11 shrink-0 place-items-center rounded-xl border', type.color)}><Video className="size-5" /></span>
    <span className="min-w-0 flex-1">
      <span className="flex flex-wrap items-center gap-2">
        <span className={cn('inline-flex items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold', type.color)}>{type.label}</span>
        {showWrongCampaignWarning ? <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
          <AlertTriangle aria-hidden="true" className="size-3 shrink-0" />
          Wrong campaign before
        </span> : null}
        <ReachViewTag counts={withCreatorSubmittedViews(item.reachViewCounts, item.viewCountThreshold)} />
      </span>
      <span className="mt-2 block truncate text-sm font-semibold">{item.title}</span>
      <span className="mt-1 block break-words text-xs text-zinc-500">{item.creatorName} · {capitalize(item.platform)}</span>
      <span className="mt-1 block text-xs text-zinc-400 sm:hidden">{formatDate(submittedAt)}</span>
    </span>
    <span className="hidden text-xs text-zinc-400 sm:block">{formatDate(submittedAt)}</span><StatusPill status={item.status} /><ArrowUpRight className="size-4 shrink-0 text-zinc-400" />
  </button>
}

export function ReviewDialog({ target, creator, payments, metrics, contentBalance, open, onOpenChange, onRefresh, onSaved, initialTab = 'video' }: { target: ReviewTarget; contentBalance?: ReturnType<typeof creatorContentBalances>; creator?: AdminCreator; payments: AdminPayment[]; metrics: AdminAttributionMetrics[]; open: boolean; onOpenChange: (open: boolean) => void; onRefresh: () => Promise<void>; onSaved: () => Promise<void>; initialTab?: 'video' | 'earnings' }) {
  const analyticsRequest = target.resource === 'submission' ? target.item.analyticsVideoRequest : null
  const [requestDescription, setRequestDescription] = useState<string | null>(null)
  const [sendingRequest, setSendingRequest] = useState(false)
  const warningCreator = target.resource === 'creator' ? target.item : creator
  const activeWarningCount = warningCreator?.warnings?.filter(warning => !warning.resolvedAt).length || 0
  const campaign = target.resource === 'submission' && target.item.sprintTerms ? launchCampaign(target.item.sprintTerms) : null
  const campaignName = target.resource === 'submission' ? target.item.sprintName || campaign?.name || (target.item.sprintId ? 'Campaign unavailable' : 'No campaign assigned') : null
  const campaignCriteriaName = campaign && ['feature-comparison', 'detailed-analysis'].includes(campaign.key) ? campaignName ?? undefined : undefined
  const waitingForPayoutRequest = target.resource === 'payment' && creator?.bundledPayouts && !['processing', 'paid'].includes(target.item.status)
  const canReview = !waitingForPayoutRequest && !(target.resource === 'payment' && target.item.payoutRequestId)
  const initialStatus = target.resource === 'creator' ? target.item.authStatus === 'suspended' ? 'suspended' : 'verified' : target.item.status
  const [reviewNote, setReviewNote] = useState(target.resource === 'account' || target.resource === 'submission' ? target.item.reviewNote || '' : '')
  const [videoStudioAccess, setVideoStudioAccess] = useState(target.resource === 'creator' && Boolean(target.item.videoStudioAccess))
  const [payoutDraft, setAmount] = useState<string | (typeof payoutReductions)[number] | null>(target.resource === 'payment' ? (target.item.amountCents / 100).toFixed(2) : target.resource === 'submission' ? initialPayoutAmount(target.item) || null : null)
  const [providerReference, setProviderReference] = useState(target.resource === 'payment' ? target.item.providerReference || '' : '')
  const [manualViewCountThreshold, setAdminViewCountThreshold] = useState<string | null>(null)
  const [manualAudiencePercent, setAdminUsAudiencePercent] = useState(() => target.resource === 'submission'
    ? String((target.item.reviewRequestedAt ? target.item.usAudiencePercent : target.item.adminUsAudiencePercent) ?? target.item.usAudiencePercent ?? (target.item.sprintTerms ? '' : 'base'))
    : 'base')
  const previouslyManual = target.resource === 'submission' && target.item.audienceCheck?.review?.source === 'manual'
    && target.item.audienceCheck.storageKey === target.item.analyticsStorageKey
  const [manualAudience, setManualAudience] = useState(previouslyManual)
  const [manualAudienceConfirmed, setManualAudienceConfirmed] = useState(previouslyManual)
  const { data: audienceData } = useSWR<{ check: AudienceCheck | null; storageKey: string | null }>(
    target.resource === 'submission' && target.item.sprintTerms ? `/api/admin/creator/submissions/${target.item.id}/audience` : null,
    apiGet, { fallbackData: target.resource === 'submission' ? { check: target.item.audienceCheck ?? null, storageKey: target.item.analyticsStorageKey ?? null } : undefined,
      refreshInterval: data => !data?.check || ['queued', 'processing'].includes(data.check.status) ? 5000 : 0 })
  const audienceCheck = audienceData?.check
  const currentOcrMetrics = target.resource === 'submission' && audienceCheck?.storageKey === target.item.analyticsStorageKey
    && audienceData?.storageKey === target.item.analyticsStorageKey && ['verified', 'needs_review'].includes(audienceCheck?.status ?? '')
    ? audienceCheck?.metrics : null
  const storedReachCounts = target.resource === 'submission' ? target.item.reachViewCounts : null
  const reachCounts = currentOcrMetrics && storedReachCounts?.source !== 'manual' ? {
    reach: currentOcrMetrics.totalViewers,
    views: currentOcrMetrics.totalViews,
    source: 'ocr' as const,
    approximate: !currentOcrMetrics.totalViewsExact || !audienceCheck?.metricsVerified?.totalViewsExact,
    unverified: !audienceCheck?.metricsVerified?.totalViewers || !audienceCheck.metricsVerified.totalViews,
  } : storedReachCounts
  const replacementPolicy = target.resource === 'submission' && usesReplacementReviewPolicy(target.item.sprintTerms)
  const reviewCounts = target.resource === 'submission' && replacementPolicy && audienceData?.storageKey === target.item.analyticsStorageKey
    ? reviewReachViewCounts(audienceCheck, target.item.analyticsStorageKey,
        storedReachCounts?.source === 'manual' && storedReachCounts.reach !== null && storedReachCounts.views !== null
          ? { reach: storedReachCounts.reach, views: storedReachCounts.views, storageKey: target.item.analyticsStorageKey ?? null }
          : null)
    : null
  const viewerRatio = reviewCounts?.viewerRatio ?? null
  const needsVerifiedReach = replacementPolicy && viewerRatio === null
  const reachPanel = target.resource === 'submission' ? <SubmissionReachViews
    key={target.item.analyticsStorageKey ?? target.item.id}
    id={target.item.id}
    storageKey={target.item.analyticsStorageKey ?? null}
    counts={withCreatorSubmittedViews(reachCounts, target.item.viewCountThreshold)}
    usedForPayout={replacementPolicy}
    onSaved={onRefresh}
  /> : null
  const automaticViews = target.resource === 'submission' && audienceData?.storageKey === target.item.analyticsStorageKey
    ? audienceCheck?.tiktokViewsAtSubmission ?? reviewCounts?.views ?? verifiedRecordingViews(audienceCheck, target.item.analyticsStorageKey)
    : null
  const recordedViews = target.resource === 'submission' && !target.item.reviewRequestedAt ? target.item.adminViewCountThreshold : null
  const finalizedSubmission = target.resource === 'submission' && !target.item.reviewRequestedAt && ['approved', 'paid', 'rejected'].includes(initialStatus)
  const adminViewCountThreshold = manualViewCountThreshold ?? (target.resource === 'submission'
    ? String((replacementPolicy && !finalizedSubmission ? automaticViews : recordedViews)
      ?? recordedViews ?? automaticViews ?? target.item.viewCountThreshold ?? '') : '')
  const automaticAudience = audienceCheck?.status === 'verified' && typeof audienceCheck.percent === 'number'
    && audienceCheck.storageKey === audienceData?.storageKey && target.resource === 'submission' && audienceData.storageKey === target.item.analyticsStorageKey
  const adminUsAudiencePercent = target.resource === 'submission' && target.item.sprintTerms && !finalizedSubmission && !manualAudience && automaticAudience
    ? String(audienceCheck.percent) : manualAudiencePercent
  const pendingSubmission = target.resource === 'submission' && ['pending', 'in_review'].includes(initialStatus)
  const audienceBelowMinimum = pendingSubmission && Boolean(target.item.sprintTerms)
    && Boolean(target.item.analyticsStorageKey) && audienceData?.storageKey === target.item.analyticsStorageKey
    && (manualAudience ? manualAudienceConfirmed : automaticAudience)
    && adminUsAudiencePercent.trim() !== '' && Number.isFinite(Number(adminUsAudiencePercent))
    && Number(adminUsAudiencePercent) >= 0 && Number(adminUsAudiencePercent) < 15
  // Defaults follow completed checks; explicit reviewer choices take precedence.
  const [selectedStatus, setStatus] = useState<string | null>(null)
  const status = selectedStatus ?? (audienceBelowMinimum ? 'rejected' : initialStatus)
  const [reviewDrafts, setReviewDrafts] = useState(() => target.resource === 'submission'
    ? createSubmissionReviewDrafts(target.item.sprintTerms ? sprintReviewItems(target.item.sprintTerms, target.item.formatId || '', false, target.item.createdAt).map(item => ({ ...item, met: target.item.reviewChecklist?.find(row => row.id === item.id)?.met || false, note: target.item.reviewChecklist?.find(row => row.id === item.id)?.note || null })) : mergeCreatorSubmissionReviewResults(target.item.formatId, target.item.reviewChecklist, target.item.createdAt), initialStatus, target.item.reviewChecklist)
    : { approval: [], rejection: [] })
  const [audienceReasonEdited, setAudienceReasonEdited] = useState(false)
  const reviewMode = status === 'rejected' ? 'rejection' : 'approval'
  const bioLinkPath = target.resource === 'submission' ? `/api/admin/creator/submissions/${encodeURIComponent(target.item.id)}/bio-link` : null
  const { data: bioLink, error: bioLinkError, isValidating: checkingBioLink, mutate: refreshBioLink } = useSWR<BioResult>(
    bioLinkPath, url => apiPost<BioResult>(url), {
      fallbackData: target.resource === 'submission' && target.item.bioLinkCheck ? { check: target.item.bioLinkCheck } : undefined,
      revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false,
    })
  const [bioOverride, setBioOverride] = useState<boolean | null>(null)
  const reviewChecklist = reviewDrafts[reviewMode].map(item => {
    if (reviewMode === 'approval' && item.id === 'publishing-bio-link') {
      const detected = bioLink?.check?.status
      return { ...item, met: bioOverride ?? (pendingSubmission && (detected === 'verified' || detected === 'missing')
        ? detected === 'verified' : item.met) }
    }
    if (pendingSubmission && reviewMode === 'rejection' && !audienceReasonEdited && item.id === AUDIENCE_MINIMUM_REJECTION.id) {
      return { ...item, met: !audienceBelowMinimum }
    }
    return item
  })
  function setReviewChecklist(items: typeof reviewChecklist) {
    if (reviewMode === 'approval') {
      const previousBio = reviewChecklist.find(item => item.id === 'publishing-bio-link')
      const nextBio = items.find(item => item.id === 'publishing-bio-link')
      if (nextBio && nextBio.met !== previousBio?.met) setBioOverride(nextBio.met)
    }
    const previousAudience = reviewChecklist.find(item => item.id === AUDIENCE_MINIMUM_REJECTION.id)
    const nextAudience = items.find(item => item.id === AUDIENCE_MINIMUM_REJECTION.id)
    if (previousAudience?.met !== nextAudience?.met || previousAudience?.note !== nextAudience?.note) setAudienceReasonEdited(true)
    setReviewDrafts(drafts => ({ ...drafts, [reviewMode]: items }))
  }
  function changeAudienceMode(manual: boolean) {
    if (manual) setAdminUsAudiencePercent(adminUsAudiencePercent)
    setManualAudience(manual)
    setManualAudienceConfirmed(false)
    setAmount(draft => typeof draft === 'number' ? draft : null)
  }
  const audiencePanel = <SubmissionAudienceCheck check={audienceCheck} manual={manualAudience} confirmed={manualAudienceConfirmed}
    onManualChange={changeAudienceMode} onConfirmedChange={setManualAudienceConfirmed} />
  const [approveWithoutPayment, setApproveWithoutPayment] = useState(false)
  const [tab, setTab] = useState<string>(initialTab)
  const [saving, setSaving] = useState(false)
  const existingPayment = target.resource === 'submission' ? payments.find((payment) => payment.submissionId === target.item.id && ['pending', 'processing'].includes(payment.status)) : undefined
  const adminPayoutSelection = {
    viewCountThreshold: Number(adminViewCountThreshold),
    usAudiencePercent: adminUsAudiencePercent === 'base' || !adminUsAudiencePercent.trim() ? null : Number(adminUsAudiencePercent),
  }
  const submissionPayments = target.resource === 'submission' ? payments.filter(payment => payment.submissionId === target.item.id) : []
  const bioStatus = reviewBioLinkStatus(reviewChecklist, bioLink?.check?.status ?? (target.resource === 'submission' ? target.item.bioLinkCheck?.status : undefined), bioOverride === false)
  const needsBioConfirmation = replacementPolicy && bioStatus === 'needs_review'
  const payoutEstimate = target.resource === 'submission'
    ? getSubmissionPayoutEstimate(adminPayoutSelection, target.item, viewerRatio === null ? undefined : { missingBio: bioStatus === 'missing' })
    : null
  const estimatedTotalCents = payoutEstimate ? Math.max(
    target.resource === 'submission' && target.item.sprintId && (target.item.campaignPayoutCorrected || target.item.reviewRequestedAt || submissionPayments.some(payment => payment.status === 'paid')) ? target.item.approvedAmountCents || 0 : 0,
    Math.round(payoutEstimate.payout * 100),
  ) : null
  const needsPayoutEvidence = needsVerifiedReach
  const awaitingPayoutEvidence = needsPayoutEvidence && !finalizedSubmission
  const useRecordedPayout = finalizedSubmission && target.resource === 'submission'
    && selectedStatus === null && adminPayoutSelection.viewCountThreshold === target.item.adminViewCountThreshold
    && adminPayoutSelection.usAudiencePercent === target.item.adminUsAudiencePercent && bioOverride === null
  const calculatedTotalCents = target.resource === 'submission' && (useRecordedPayout || (needsPayoutEvidence && finalizedSubmission))
    ? target.item.approvedAmountCents ?? null
    : needsPayoutEvidence ? null : estimatedTotalCents
  const paidCents = submissionPayments.filter(payment => payment.status === 'paid').reduce((sum, payment) => sum + payment.amountCents, 0)
  const previouslyApprovedCents = target.resource === 'submission' ? target.item.approvedAmountCents || 0 : 0
  const sharePercent = target.resource === 'submission' ? target.item.referralSharePercent : undefined
  const minimumApproval = target.resource === 'submission' && target.item.campaignPayoutCorrected ? previouslyApprovedCents : minimumGrossForNetCents(paidCents, sharePercent)
  const reservedContentCents = submissionPayments.filter(payment => ['pending', 'processing'].includes(payment.status)).reduce((sum, payment) => sum + payment.amountCents, 0)
  const availableContentCents = target.resource === 'submission' && contentBalance?.overpaymentCents
    ? Math.max(0, (contentBalance.unpaid.get(target.item.id) ?? 0) - reservedContentCents) : undefined
  const canApproveWithoutPayment = target.resource === 'submission' && Boolean(target.item.reviewRequestedAt) && previouslyApprovedCents > 0 && paidCents >= creatorReferralSplit(previouslyApprovedCents, sharePercent).netCents
  const presetFloor = target.resource === 'submission' && target.item.reviewRequestedAt
    ? Math.max(minimumApproval, previouslyApprovedCents) : minimumApproval
  const draftBaseCents = calculatedTotalCents ?? estimatedTotalCents
  const adjustableCents = Math.max(0, (draftBaseCents ?? 0) - presetFloor)
  const preset = typeof payoutDraft === 'number' ? payoutDraft : null
  const presetDeductionCents = preset === null ? 0 : Math.round(adjustableCents * preset / 100)
  const amount = typeof payoutDraft === 'string' ? payoutDraft
    : draftBaseCents !== null && presetDeductionCents > 0 ? ((draftBaseCents - presetDeductionCents) / 100).toFixed(2) : null
  const payoutTotalCents = approveWithoutPayment ? previouslyApprovedCents : awaitingPayoutEvidence ? null : amount !== null ? amount.trim() ? Math.round(Number(amount) * 100) : null : calculatedTotalCents
  const payoutReduction = status !== 'rejected' && !approveWithoutPayment && calculatedTotalCents !== null
    && payoutTotalCents !== null && payoutTotalCents >= minimumApproval && payoutTotalCents < calculatedTotalCents
    ? { cents: calculatedTotalCents - payoutTotalCents, percent: preset } : undefined
  const approvedPayoutInput = approveWithoutPayment
    ? (previouslyApprovedCents / 100).toFixed(2)
    : amount ?? (draftBaseCents === null ? '' : (draftBaseCents / 100).toFixed(2))
  const estimatedTierCents = payoutEstimate ? Math.round(payoutEstimate.payout * 100) : null
  const adjustmentError = target.resource === 'submission' && status === 'approved'
    ? approveWithoutPayment
      ? !reviewNote.trim()
        ? 'Explain why this rereview receives no additional payment.'
        : estimatedTierCents !== null && estimatedTierCents > previouslyApprovedCents
          ? 'This rereview has additional eligible earnings. Use the calculated payout instead.'
          : null
      : payoutTotalCents === 0 && !replacementPolicy && !reviewNote.trim()
        ? 'Explain why this video receives no payment.'
        : amount !== null
        ? !/^\d+(\.\d{1,2})?$/.test(amount) || !Number.isSafeInteger(payoutTotalCents) || payoutTotalCents! > 2_000_000_000
          ? 'Enter a valid USD amount with at most two decimals.'
          : payoutTotalCents! < minimumApproval ? 'The approved total is below the minimum for this submission.'
          : payoutTotalCents !== calculatedTotalCents && !reviewNote.trim() ? 'Explain the payout adjustment for the creator.' : null
        : null
    : null

  function changeReviewStatus(value: string) {
    if (value !== 'approved') setApproveWithoutPayment(false)
    setStatus(value as typeof status)
  }

  function changeAdminViewCount(value: string) {
    setAdminViewCountThreshold(value)
    setAmount(draft => typeof draft === 'number' ? draft : null)
  }

  function changeAdminAudience(value: string) {
    setAdminUsAudiencePercent(value)
    setManualAudienceConfirmed(false)
    setAmount(draft => typeof draft === 'number' ? draft : null)
  }

  const reducedApproval = status === 'approved' && (approveWithoutPayment || Boolean(amount?.trim() && reviewNote.trim())) && payoutTotalCents !== null && calculatedTotalCents !== null && Boolean(payoutEstimate && payoutTotalCents < Math.round(payoutEstimate.payout * 100))
  const metricsError = !/^\d+$/.test(adminViewCountThreshold) || !Number.isSafeInteger(Number(adminViewCountThreshold)) || Number(adminViewCountThreshold) <= 0
    ? 'Enter a valid verified view count in Earnings.'
    : adminUsAudiencePercent !== 'base' && (!adminUsAudiencePercent.trim() || !Number.isFinite(Number(adminUsAudiencePercent)) || Number(adminUsAudiencePercent) < 0 || Number(adminUsAudiencePercent) > 100)
      ? 'Enter a verified Tier 1 audience percentage between 0 and 100 in Earnings.'
      : null
  const audienceError = target.resource === 'submission' && target.item.sprintTerms && status === 'approved'
    ? audienceReviewError(audienceCheck, audienceData?.storageKey, target.item.analyticsStorageKey, adminPayoutSelection.usAudiencePercent,
      manualAudience && manualAudienceConfirmed, target.item.sprintTerms) : null
  const reachError = needsVerifiedReach && status === 'approved'
    ? 'The recording did not yield usable Total Viewers and Views. Enter them under Reach / views ratio.'
    : null
  const reviewError = target.resource === 'submission' ? submissionReviewError(status, reviewChecklist) || audienceError || metricsError || reachError || adjustmentError : null

  const projectedBonuses = target.resource === 'submission' && status !== 'rejected' && !metricsError ? reviewAudienceBonuses({ ...target.item, status, approvedAmountCents: payoutTotalCents, adminViewCountThreshold: adminPayoutSelection.viewCountThreshold, adminUsAudiencePercent: adminPayoutSelection.usAudiencePercent }, payments, { viewerRatio, bioVerified: bioStatus === 'verified' }) : []

  async function requestAnalyticsVideo(event: React.FormEvent) {
    event.preventDefault()
    const description = requestDescription?.trim()
    if (target.resource !== 'submission' || !description || analyticsRequest || saving || sendingRequest) return
    setSendingRequest(true)
    try {
      await apiPatch('/api/admin/creator/review', {
        resource: 'analytics_video_request',
        id: target.item.id,
        evidenceKey: target.item.analyticsStorageKey ?? null,
        description,
      })
      toast.success('New analytics video requested')
      await onSaved()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Could not request a new analytics video')
    } finally {
      setSendingRequest(false)
    }
  }

  async function save() {
    if (analyticsRequest || sendingRequest) return
    if (reviewError) { setTab(submissionReviewError(status, reviewChecklist) ? 'review' : 'earnings'); return toast.error(reviewError) }
    if (target.resource === 'submission' && !adminViewCountThreshold) return toast.error('Choose the final view count')
    setSaving(true)
    try {
      await apiPatch('/api/admin/creator/review', {
        resource: target.resource,
        id: target.item.id,
        status,
        ...(target.resource === 'creator' ? { videoStudioAccess } : {}),
        ...(['account', 'submission'].includes(target.resource) ? { reviewNote: reviewNote || null } : null),
        ...(target.resource === 'submission' ? {
          approvedAmountCents: status === 'approved' && amount !== null && !approveWithoutPayment && (preset === null || !target.item.sprintId) ? payoutTotalCents : null,
          payoutReductionPercent: status === 'approved' && !approveWithoutPayment && target.item.sprintId ? preset ?? undefined : undefined,
          approveWithoutPayment,
          reviewChecklist: reviewChecklist.map(({ id, met, note }) => ({ id, met, note: note || null })),
          adminViewCountThreshold: adminPayoutSelection.viewCountThreshold,
          adminUsAudiencePercent: adminPayoutSelection.usAudiencePercent,
          audienceEvidenceKey: target.item.analyticsStorageKey,
          manualAudienceConfirmed: manualAudience && manualAudienceConfirmed,
          bioLinkConfirmedMissing: bioOverride === false,
        } : null),
        ...(target.resource === 'payment' ? { amountCents: Math.round(Number(amount) * 100), providerReference: providerReference || null } : null),
      })
      toast.success(approveWithoutPayment ? 'Approved with no additional payment' : 'Review saved')
      await onSaved()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Could not save review')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={value => { if (!sendingRequest) onOpenChange(value) }}>
      <DialogContent className={cn("max-h-[90dvh] max-w-6xl gap-0 rounded-[32px] border-zinc-200 bg-white p-5 sm:p-7", target.resource === 'submission' ? "flex h-[90dvh] flex-col overflow-hidden" : "overflow-y-auto")}>
          <DialogHeader className="min-w-0 shrink-0 pr-8 text-left">
            <div className="flex flex-wrap items-center gap-2">{target.resource !== 'payment' && canReview ? <ApprovalBadge target={target} /> : null}{target.resource === 'submission' && target.item.reviewRequestedAt ? <span className="inline-flex items-center rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700">Rereview</span> : null}{activeWarningCount ? <span className="inline-flex items-center rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">{activeWarningCount} internal {activeWarningCount === 1 ? 'warning' : 'warnings'}</span> : null}{canReview ? <StatusPill status={target.resource === 'creator' ? initialStatus === 'suspended' ? 'suspended' : 'active' : target.resource === 'account' ? 'connected' : initialStatus} /> : null}<span className="text-xs text-zinc-400">{formatDate(target.item.createdAt)}</span></div>
            <div className="flex min-w-0 items-center gap-3 pt-2">{target.resource === 'account' ? <AccountAvatar account={target.item} /> : null}<DialogTitle className="min-w-0 break-words text-2xl">{reviewTitle(target)}</DialogTitle></div>
            {campaignName ? <div className="mt-3 rounded-xl border border-sky-100 bg-sky-50 px-3.5 py-2.5"><p className="text-[10px] font-semibold uppercase tracking-wider text-sky-700">Campaign</p><p className="mt-0.5 text-sm font-semibold text-sky-950">{campaignName}</p></div> : null}
            <DialogDescription className="[overflow-wrap:anywhere]">{reviewSubtitle(target)}</DialogDescription>
          </DialogHeader>
          {target.resource === 'submission' || target.resource === 'creator' ? <CreatorFixedRateNotice agreement={target.resource === 'creator' ? target.item.retainerTerms : creator?.retainerTerms} submission={target.resource === 'submission' ? target.item : undefined} /> : null}
          {warningCreator ? <CreatorReviewScore creatorId={warningCreator.id} /> : null}
          {target.resource === 'submission' ? <Tabs.Root value={tab} onValueChange={setTab} className="mt-4 flex min-h-0 flex-1 flex-col">
            <SubmissionBioLinkStatus submission={target.item} data={bioLink} error={Boolean(bioLinkError)} checking={checkingBioLink}
              onRecheck={async () => { await refreshBioLink(apiPost<BioResult>(bioLinkPath!, { refresh: true }), { revalidate: false }) }} />
            <Tabs.List aria-label="Submission review" className="flex shrink-0 gap-1 overflow-x-auto rounded-full bg-zinc-100 p-1">{['video', 'review', 'earnings', 'warnings', 'attribution', 'messages', 'history'].map(value => <Tabs.Trigger key={value} value={value} className="min-h-11 min-w-[84px] flex-1 rounded-full px-2 text-[11px] font-medium capitalize text-zinc-500 data-[state=active]:bg-white data-[state=active]:text-zinc-900 data-[state=active]:shadow-sm sm:text-sm">{capitalize(value)}{value === 'warnings' && activeWarningCount ? <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">{activeWarningCount}</span> : null}{value === 'messages' && target.item.unreadMessages ? <span className="ml-1 rounded-full bg-[#007aff] px-1.5 py-0.5 text-[10px] text-white">{target.item.unreadMessages}</span> : null}</Tabs.Trigger>)}</Tabs.List>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <Tabs.Content value="video" className="outline-none">
                {reachPanel}
                <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-5">
                  <div className="min-w-0">
                    <SubmissionVideo submission={target.item} />
                    {target.item.analyticsScreenshotUrl ? <section className="mt-5 overflow-hidden rounded-2xl bg-zinc-50"><h3 className="p-4 text-sm font-semibold">Analytics evidence</h3><AdminSubmissionEvidence submission={target.item} />
                      {analyticsRequest ? <div className="border-t border-zinc-200 p-4">
                        <p className="text-sm font-semibold text-amber-800">Waiting for a new analytics video</p>
                        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-zinc-600">{analyticsRequest.description}</p>
                      </div> : target.item.analyticsContentType?.startsWith('video/') ? <div className="border-t border-zinc-200 p-4">
                        {requestDescription === null ? <Button type="button" variant="outline" className="rounded-xl" disabled={saving || Boolean(existingPayment)} onClick={() => setRequestDescription('')}>Request new analytics video</Button> :
                          <form onSubmit={requestAnalyticsVideo} className="grid gap-3">
                            <label className="grid gap-2 text-sm font-semibold">What should the new video show?
                              <textarea autoFocus value={requestDescription} onChange={event => setRequestDescription(event.target.value)} maxLength={ANALYTICS_VIDEO_REQUEST_MAX_LENGTH} required disabled={sendingRequest} placeholder="For example, show the full audience locations and watch-time graph." className="creator-field min-h-24 resize-y py-3 font-normal" />
                            </label>
                            <p className="text-xs text-zinc-500">The creator will see these instructions on this submission.</p>
                            <div className="flex flex-wrap gap-2">
                              <Button type="submit" disabled={sendingRequest || saving || !requestDescription.trim()}>{sendingRequest ? 'Sending…' : 'Send request'}</Button>
                              <Button type="button" variant="ghost" disabled={sendingRequest} onClick={() => setRequestDescription(null)}>Cancel</Button>
                            </div>
                          </form>}
                        {existingPayment ? <p className="mt-2 text-xs text-zinc-500">You can request a new video after the scheduled payment finishes.</p> : null}
                      </div> : null}
                    </section> : <p className="mt-5 text-sm text-zinc-500">No analytics evidence uploaded. Request it in Messages.</p>}
                    <ReviewDetails target={target} />
                    {target.item.caption ? <p className="mt-5 whitespace-pre-wrap text-sm leading-6 text-zinc-600">{target.item.caption}</p> : null}
                  </div>
                  {target.item.sprintTerms ? audiencePanel : null}
                </div>
              </Tabs.Content>
              <Tabs.Content value="review" className="outline-none">
                {hasLaunchCampaignBonuses(target.item) ? <CreatorExclusivityReview key={`${target.item.id}-${target.item.exclusivityConfirmed}`} submission={target.item} onSaved={onRefresh} /> : null}

                <SubmissionRequirementsReview campaignName={campaignCriteriaName} items={reviewChecklist} status={status} onChange={setReviewChecklist} />
                {reducedApproval ? <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">Approving with a reduced payout. Unmet requirements and the adjustment reason remain visible to the creator.</p> : null}
                <p className="mt-3 text-xs leading-5 text-zinc-400">Approval checks and rejection reasons are separate. Review the selected reasons before saving; you can change the status and any reason.</p>
                <p className="mt-4 text-xs text-zinc-500">Save the review here. Adjust verified metrics or payout in Earnings, and send general feedback in Messages.</p>
              </Tabs.Content>
              <Tabs.Content value="earnings" className="outline-none">
                <div className="mt-5 rounded-xl bg-sky-50 p-4 text-sm"><p className="font-semibold">{creator?.bundledPayouts ? 'Bundled payouts · creator chooses when to cash out' : 'Separate payouts · paid after approval'}</p><p className="mt-1 text-xs leading-5 text-zinc-500">{creator?.bundledPayouts ? 'Hold these earnings until the creator requests a bundle. Requests appear in the review queue and Payments with the full amount to send.' : 'This creator has not opted into bundled payouts.'}</p></div>
                {creator ? <PayoutAccountDetails creator={creator} /> : <p className="mt-5 text-sm text-zinc-500">Creator payout details unavailable.</p>}
                {target.item.sprintTerms ? audiencePanel : null}
                <AdminPayoutDecision submission={target.item} audienceReadOnly={Boolean(target.item.sprintTerms) && !manualAudience} selection={{ viewCountThreshold: adminViewCountThreshold, usAudiencePercent: adminUsAudiencePercent }} onViewCountChange={changeAdminViewCount} onAudienceChange={changeAdminAudience} />
                {reachPanel}
                {status !== 'rejected' && canApproveWithoutPayment ? <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                  <input type="checkbox" checked={approveWithoutPayment} onChange={event => { setApproveWithoutPayment(event.target.checked); if (event.target.checked) { setStatus('approved'); setAmount(null) } }} className="mt-0.5 size-4 shrink-0 accent-amber-600" />
                  <span><span className="block text-sm font-semibold text-amber-950">Approve this rereview with no additional payment</span><span className="mt-1 block text-xs leading-5 text-amber-900/75">Use this when the verified audience tier does not increase earnings beyond what was already paid. Prior earnings stay unchanged, and the creator can request another rereview at this or a future threshold.</span></span>
                </label> : null}
                {status === 'rejected' ? <section aria-label="Rejected submission payout" className="mt-5 flex items-center justify-between gap-4 rounded-2xl border border-red-200 bg-red-50/70 p-4"><div><h3 className="text-sm font-semibold text-red-950">Rejected submission</h3><p className="mt-1 text-xs leading-5 text-red-900/70">This review creates no new earnings or payment.</p></div><div className="text-right"><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-red-700">Additional to pay</p><p className="mt-1 text-2xl font-semibold tabular-nums text-red-950">$0.00</p></div></section> : <section className="mt-5 rounded-2xl border border-zinc-200 p-4">
                  <div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold">Post earnings · USD</p><button type="button" className="min-h-10 text-xs font-medium text-[#007aff] disabled:text-zinc-400" onClick={() => setAmount(null)} disabled={approveWithoutPayment}>Use calculated amount</button></div>
                  {!target.item.sprintTerms?.retainer ? <fieldset className="mt-2 flex flex-wrap items-center gap-2" disabled={Boolean(existingPayment) || approveWithoutPayment}>
                    <legend className="mb-2 text-xs font-semibold text-zinc-700">Reduce post payout{presetFloor > 0 ? ' on new earnings' : ''}</legend>
                    {payoutReductions.map(percent => <Button key={percent} type="button" size="sm" variant={preset === percent ? 'default' : 'outline'} aria-pressed={preset === percent} onClick={() => setAmount(preset === percent ? null : percent)}>Reduce {percent}%</Button>)}
                    {preset !== null && presetDeductionCents === 0 ? <p role="status" className="text-xs text-zinc-500">{draftBaseCents === null ? 'Reduction will apply once earnings are calculated.' : 'There are no adjustable earnings at this amount.'}</p> : null}
                    {preset !== null && payoutReduction ? <p role="status" className="text-xs font-medium tabular-nums text-amber-800">−{formatMoney(payoutReduction.cents, 'USD')} · {formatMoney(payoutTotalCents!, 'USD')} after reduction</p> : null}
                  </fieldset> : null}
                  <label className="mt-4 grid gap-2 text-xs text-zinc-500">Post earnings before bonuses, including prior content payments<input aria-label="Approved payout in USD" aria-describedby="review-payout-calculation" type="number" min={minimumApproval / 100} step="0.01" inputMode="decimal" value={approvedPayoutInput} placeholder="Choose views and audience first" onChange={event => setAmount(event.target.value)} className="creator-field text-lg font-semibold tabular-nums" disabled={Boolean(existingPayment) || approveWithoutPayment} /></label>
                  <p id="review-payout-calculation" className="mt-2 text-xs leading-5 text-zinc-500">{awaitingPayoutEvidence
                    ? `${estimatedTotalCents === null ? '' : `Estimated post earnings ${formatMoney(estimatedTotalCents, 'USD')}. `}Complete the missing reach and view counts before saving. Percentage reductions update when the final amount is calculated.`
                    : `Calculated payout: ${calculatedTotalCents === null ? '—' : formatMoney(calculatedTotalCents, 'USD')}. Save the approved review before scheduling payment.`}</p>
                  {needsBioConfirmation && !finalizedSubmission ? <div className="mt-2 flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => setBioOverride(true)}>Verify bio link</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setBioOverride(false)}>Confirm link missing</Button>
                  </div> : null}
                  {replacementPolicy && bioStatus === 'missing' && viewerRatio !== null && !finalizedSubmission ? <p className="mt-2 text-xs text-zinc-500">Includes the 15% missing bio link reduction for an eligible account under 1,000 followers.</p> : null}
                  <label className="mt-4 grid gap-2 text-xs font-semibold text-zinc-700">{approveWithoutPayment || payoutTotalCents === 0 ? 'No-payment explanation · required and shown to creator' : 'Adjustment reason · shown to creator'}<textarea value={reviewNote} onChange={event => setReviewNote(event.target.value)} maxLength={1000} placeholder={approveWithoutPayment || payoutTotalCents === 0 ? 'Explain why no payment is due, for example the verified audience is below the campaign minimum…' : 'Explain the rule violation and payout adjustment…'} className="creator-field min-h-20 resize-y py-3 font-normal" /></label>
                </section>}
                {status !== 'rejected' && hasLaunchCampaignBonuses(target.item) ? <p className="mt-4 text-xs leading-5 text-zinc-500">Qualifying bonuses are added automatically after approval and included in the creator’s balance and payouts.</p> : null}
                {status === 'rejected' ? <p className="mt-5 rounded-xl bg-zinc-50 p-3 text-xs leading-5 text-zinc-600">No payment can be scheduled from a rejected review. Prior payment history remains visible below.</p> : approveWithoutPayment ? <p className="mt-5 rounded-xl bg-zinc-50 p-3 text-xs leading-5 text-zinc-600">No new payment will be scheduled. Saving closes this rereview while keeping the creator’s prior approved earnings and future rereview access.</p> : existingPayment ? <div className="mt-5 border-t border-zinc-100 pt-5"><p className="text-sm font-semibold">{existingPayment.payoutRequestId ? 'Included in requested bundle' : 'Payment scheduled'}</p><p className="mt-1 text-sm text-zinc-500">{formatMoney(existingPayment.amountCents, existingPayment.currency)} · {statusLabel(existingPayment.status)}</p>{existingPayment.payoutRequestId ? <Link href="/admin/payments" className="mt-2 inline-block text-xs text-[#007aff]">Review and record the complete bundle in Payments →</Link> : null}</div> : creator?.bundledPayouts ? <p className="mt-5 text-xs text-zinc-500">Save the review as usual. The creator can request these earnings from Money when ready.</p> : <CreatePayment submission={target.item} payments={submissionPayments} totalCents={payoutTotalCents} awaitingReachVerification={awaitingPayoutEvidence} availableCents={availableContentCents} unsavedAdjustment={Boolean(adjustmentError) || (amount?.trim() ? payoutTotalCents !== target.item.approvedAmountCents : target.item.approvedAmountCents != null && target.item.approvedAmountCents !== calculatedTotalCents)} selection={adminPayoutSelection} onCreated={onSaved} />}
                <SubmissionPayoutSummary
                  totalCents={Number.isFinite(payoutTotalCents) ? payoutTotalCents : null}
                  referralSharePercent={sharePercent}
                  reduction={payoutReduction}
                  payments={submissionPayments}
                  bonuses={submissionBonusPayments(target.item, payments)}
                  projectedBonuses={projectedBonuses}
                  pendingReach={awaitingPayoutEvidence && status !== 'rejected' ? { estimateCents: estimatedTotalCents } : undefined}
                  additionalToPayOverrideCents={status === 'rejected' ? 0 : payoutTotalCents === previouslyApprovedCents ? availableContentCents : undefined}
                />
              </Tabs.Content>
              <Tabs.Content value="warnings" className="outline-none">{creator ? <CreatorWarningPanel creator={creator} submissionId={target.item.id} onRefresh={onRefresh} /> : <p className="mt-5 text-sm text-zinc-500">Creator details unavailable.</p>}</Tabs.Content>
              <Tabs.Content forceMount value="attribution" className="outline-none data-[state=inactive]:hidden"><AttributionEvidence submission={target.item} metrics={metrics.find(item => item.submissionId === target.item.id)} /></Tabs.Content>
              <Tabs.Content forceMount value="history" className="outline-none data-[state=inactive]:hidden"><SubmissionHistory submissionId={target.item.id} active={tab === 'history'} /></Tabs.Content>
              <Tabs.Content forceMount value="messages" className="outline-none data-[state=inactive]:hidden"><SubmissionConversation submissionId={target.item.id} viewerRole="team" active={tab === 'messages'} className="h-[min(50dvh,440px)] min-h-[280px]" /></Tabs.Content>
            </div>
            <div data-review-footer className="mt-3 grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-t border-zinc-100 bg-white pt-3"><p role="status" className="col-span-2 min-w-0 text-xs text-zinc-500">{analyticsRequest ? 'Review is paused until the creator uploads a new analytics video.' : reviewError || (status === 'rejected' ? `${reviewChecklist.filter(item => !item.met).length} rejection reasons selected` : adminViewCountThreshold ? `${reviewChecklist.filter(item => item.met).length}/${reviewChecklist.length} requirements met` : 'Set verified views in Earnings before saving.')}</p><div className="grid gap-1"><span className="sr-only">Review status</span><Select value={status} onValueChange={changeReviewStatus} disabled={Boolean(analyticsRequest) || sendingRequest}><SelectTrigger aria-label="Review status"><SelectValue /></SelectTrigger><SelectContent>{statusOptions('submission').map(option => <SelectItem key={option} value={option} disabled={Boolean(target.item.sprintId) && option === 'paid'}>{statusLabel(option)}</SelectItem>)}</SelectContent></Select></div><Button className="shrink-0 rounded-full" onClick={() => void save()} disabled={saving || sendingRequest || Boolean(analyticsRequest)}>{saving ? <Loader2 className="animate-spin" /> : <ShieldCheck />}{saving ? 'Saving…' : 'Save review'}</Button></div>
          </Tabs.Root> : <>
          <ReviewDetails target={target} />
          {target.resource === 'creator' && warningCreator ? <CreatorWarningPanel creator={warningCreator} onRefresh={onRefresh} /> : null}
          {canReview && target.resource !== 'account' ? <div className="mt-6 grid gap-2">
            <span className="text-sm font-medium">{target.resource === 'creator' ? 'Creator access' : 'Review status'}</span>
            <Select value={status} onValueChange={(value) => setStatus(value as typeof status)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{statusOptions(target.resource).map((option) => <SelectItem key={option} value={option}>{target.resource === 'creator' && option === 'verified' ? 'Active' : statusLabel(option)}</SelectItem>)}</SelectContent></Select>
          </div> : null}
          {canReview && target.resource === 'creator' ? <label className="mt-5 flex items-center gap-3 text-sm"><input type="checkbox" checked={videoStudioAccess} onChange={event => setVideoStudioAccess(event.target.checked)} className="size-4 rounded" />Creator Video Studio access</label> : null}
          {target.resource === 'account' ? <label className="mt-5 grid gap-2 text-sm font-medium">Review note<textarea value={reviewNote} onChange={(event) => setReviewNote(event.target.value.slice(0, 1000))} className="min-h-24 resize-y rounded-xl border border-zinc-200 p-3 text-sm outline-none transition-[border-color,box-shadow] duration-150 ease-out focus:border-zinc-400 focus:ring-4 focus:ring-zinc-100" placeholder="Visible to the creator" /></label> : null}
          {waitingForPayoutRequest ? <p role="note" className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Bundled payouts enabled. Hold this payment until the creator requests it through Pay me now in Money.</p> : null}
          {target.resource === 'payment' ? <div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="grid gap-2 text-sm font-medium">Amount (USD)<input type="number" min="0" step="0.01" value={amount ?? ''} disabled={!canReview} onChange={(event) => setAmount(event.target.value)} className="h-12 rounded-xl border border-zinc-200 px-3.5 outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-100" /></label><label className="grid gap-2 text-sm font-medium">Provider reference<input value={providerReference} disabled={!canReview} onChange={(event) => setProviderReference(event.target.value)} className="h-12 rounded-xl border border-zinc-200 px-3.5 outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-100" placeholder="Transaction ID" /></label></div> : null}
          {target.resource === 'payment' && target.item.hasReceipt ? <a href={`/api/admin/creator/payments/${target.item.id}/receipt`} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-[#00A8EF]">View PayPal receipt ↗</a> : null}
          <div className="mt-7 flex justify-end gap-2"><Button variant="ghost" className="rounded-xl" onClick={() => onOpenChange(false)}>Cancel</Button>{canReview ? <Button className="rounded-xl" onClick={() => void save()} disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <ShieldCheck />}{saving ? 'Saving…' : target.resource === 'account' ? 'Save note' : target.resource === 'creator' ? 'Save access' : 'Save review'}</Button> : null}</div>
          </>}
      </DialogContent>
    </Dialog>
  )
}

function AdminSubmissionEvidence({ submission }: { submission: AdminSubmission }) {
  const [open, setOpen] = useState(false)
  const [zoom, setZoom] = useState(1)
  if (submission.analyticsScreenshotUrl && submission.analyticsContentType?.startsWith('video/')) {
    return <div className="bg-zinc-950 p-4"><video src={submission.analyticsScreenshotUrl} controls playsInline preload="metadata" className="max-h-[600px] w-full" /><p className="mt-3 text-xs leading-5 text-white/70">Verify this is one continuous physical recording filmed with a second device. The screen, account username, post, views, traffic sources, and audience locations must be readable.</p></div>
  }
  if (submission.analyticsScreenshotUrl) {
    return <>
      <button type="button" className="group relative block aspect-video w-full overflow-hidden rounded-t-[27px] bg-zinc-950" onClick={() => { setZoom(1); setOpen(true) }} aria-label="Zoom analytics screenshot">
        <Image src={submission.analyticsScreenshotUrl} alt="Submitted video analytics screenshot" fill unoptimized className="object-contain" sizes="672px" />
        <span className="absolute bottom-3 right-3 flex items-center gap-2 rounded-full bg-black/75 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-sm transition-transform duration-150 ease-out group-active:scale-[0.97]"><ZoomIn className="size-3.5" />Zoom screenshot</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex h-[92vh] max-w-[96vw] flex-col overflow-hidden rounded-[28px] border-zinc-200 bg-zinc-950 p-0 text-white sm:max-w-[96vw]">
          <DialogHeader className="flex-row items-center justify-between gap-4 border-b border-white/10 px-5 py-4 text-left">
            <div><DialogTitle className="text-base text-white">Analytics screenshot</DialogTitle><DialogDescription className="mt-1 text-xs text-white/50">Zoom in to verify views and audience details.</DialogDescription></div>
            <div className="mr-8 flex items-center gap-1 rounded-xl bg-white/10 p-1">
              <button type="button" className="grid size-9 place-items-center rounded-lg text-white/70 transition-[background-color,color,transform] duration-150 ease-out hover:bg-white/10 hover:text-white active:scale-[0.96]" onClick={() => setZoom((value) => Math.max(1, value - 0.25))} aria-label="Zoom out"><ZoomOut className="size-4" /></button>
              <span className="w-12 text-center text-xs font-semibold tabular-nums">{Math.round(zoom * 100)}%</span>
              <button type="button" className="grid size-9 place-items-center rounded-lg text-white/70 transition-[background-color,color,transform] duration-150 ease-out hover:bg-white/10 hover:text-white active:scale-[0.96]" onClick={() => setZoom((value) => Math.min(3, value + 0.25))} aria-label="Zoom in"><ZoomIn className="size-4" /></button>
            </div>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
            <Image src={submission.analyticsScreenshotUrl} alt="Submitted video analytics screenshot enlarged" width={2000} height={2000} unoptimized className="mx-auto h-auto max-w-none rounded-xl object-contain shadow-2xl" style={{ width: `${zoom * 100}%` }} />
          </div>
          <div className="flex items-center justify-between border-t border-white/10 px-5 py-3 text-xs text-white/45"><span>Use the controls to inspect fine print.</span><a href={submission.analyticsScreenshotUrl} target="_blank" rel="noreferrer" className="font-semibold text-white underline decoration-white/30 underline-offset-4">Open original</a></div>
        </DialogContent>
      </Dialog>
    </>
  }
  return null
}

function AttributionEvidence({ submission, metrics }: { submission: AdminSubmission; metrics?: AdminAttributionMetrics }) {
  return <div className="mt-6 space-y-3 text-sm leading-6 text-zinc-500"><p>Clicks and revenue are derived from referral records and verified billing. Open Economics for post-level attribution and unmatched payment reasons.</p><p>Submitted {formatDate(submission.createdAt)}. {metrics ? `Historical manual metrics were last updated ${formatDate(metrics.updatedAt)}; they are retained for reference and excluded from live economics.` : 'No historical manual metrics.'}</p><Link className="inline-flex min-h-11 items-center font-medium text-sky-700 underline" href="/admin/economics">Open automatic economics</Link></div>
}

export function AdminPayoutDecision({
  submission,
  selection,
  onViewCountChange,
  onAudienceChange,
  audienceReadOnly = false,
}: {
  submission: AdminSubmission
  selection: { viewCountThreshold: string; usAudiencePercent: string }
  onViewCountChange: (value: string) => void
  onAudienceChange: (value: string) => void
  audienceReadOnly?: boolean
}) {
  const estimate = getSubmissionPayoutEstimate({
    viewCountThreshold: Number(selection.viewCountThreshold),
    usAudiencePercent: selection.usAudiencePercent === 'base' ? null : Number(selection.usAudiencePercent),
  }, submission)
  return <section className="mt-6">
    <div><p className="text-sm font-semibold">Final payout decision</p><p className="mt-1 text-xs leading-5 text-zinc-500">{audienceReadOnly ? 'Verify the view count. Audience review is managed in the audience check above.' : 'Verify the analytics evidence, then choose the values that determine the total earned for this video.'}</p></div>
    <div className="mt-4 rounded-xl bg-zinc-50 p-3"><p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-400">Creator submitted</p><div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-600"><span><strong className="font-semibold text-zinc-900">{submission.viewCountThreshold ? formatViewCount(submission.viewCountThreshold) : 'Not recorded'}</strong> views</span><span><strong className="font-semibold text-zinc-900">{submission.usAudiencePercent != null ? `${submission.usAudiencePercent}% Tier 1` : '20%+ combined Tier-1'}</strong> audience</span></div></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <label className="grid gap-2 text-xs font-semibold text-zinc-700">Admin-approved views{submission.sprintTerms ? <input type="number" min="0" max="2000000000" className="creator-field" value={selection.viewCountThreshold} onChange={event => onViewCountChange(event.target.value)} /> : <Select value={selection.viewCountThreshold ? String(selection.viewCountThreshold) : undefined} onValueChange={onViewCountChange}><SelectTrigger aria-label="Admin-approved view count"><SelectValue placeholder="Choose final views" /></SelectTrigger><SelectContent>{CREATOR_VIEW_THRESHOLDS.map((threshold) => <SelectItem key={threshold.views} value={String(threshold.views)}>{threshold.label} views</SelectItem>)}</SelectContent></Select>}</label>
      <label className="grid gap-2 text-xs font-semibold text-zinc-700">Admin-approved audience{submission.sprintTerms ? <input type="number" min="0" max="100" step="0.1" className="creator-field" value={selection.usAudiencePercent} readOnly={audienceReadOnly} aria-readonly={audienceReadOnly} onChange={event => onAudienceChange(event.target.value)} /> : <Select value={selection.usAudiencePercent} onValueChange={onAudienceChange}><SelectTrigger aria-label="Admin-approved audience"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="base">20%+ combined Tier-1 · base</SelectItem>{CREATOR_TIER1_AUDIENCE_TIERS.map((percentage) => <SelectItem key={percentage} value={String(percentage)}>{percentage === 40 ? '40%+ Tier 1' : `${percentage}% Tier 1`}</SelectItem>)}</SelectContent></Select>}</label>
    </div>
    {submission.sprintTerms ? <p className="mt-3 text-xs leading-5 text-zinc-500">Automatic payout uses the saved rates for <strong className="font-semibold text-zinc-700">{submission.sprintName || (submission.sprintTerms.mgcSourceCampaignId ? 'Mogging Detailed Analysis MGC' : 'this submission’s campaign')}</strong>.</p> : null}
    <p className="mt-3 text-[11px] leading-5 text-zinc-500">These admin-approved values override the creator’s selection for payment.{estimate?.isCapped ? ' The $325 payout cap is applied.' : ''}</p>
  </section>
}

function CreatePayment({ submission, payments, totalCents, availableCents, selection, unsavedAdjustment, awaitingReachVerification, onCreated }: { availableCents?: number; awaitingReachVerification: boolean; unsavedAdjustment: boolean; submission: AdminSubmission; payments: AdminDashboard['payments']; totalCents: number | null; selection: AdminPayoutSelection; onCreated: () => Promise<void> }) {
  const amountCents = availableCents ?? remainingCreatorPaymentCents(creatorReferralSplit(totalCents || 0, submission.referralSharePercent).netCents, payments)
  const needsApproval = unsavedAdjustment || (submission.status !== 'approved' || selection.viewCountThreshold !== submission.adminViewCountThreshold || selection.usAudiencePercent !== submission.adminUsAudiencePercent)
  const [creating, setCreating] = useState(false)
  async function create() {
    if (totalCents === null) return toast.error('Choose the final payout values')
    setCreating(true)
    try {
      await apiPost('/api/admin/creator/payments', {
        submissionId: submission.id,
        expectedAmountCents: amountCents,
        adminViewCountThreshold: selection.viewCountThreshold,
        adminUsAudiencePercent: selection.usAudiencePercent,
        status: 'pending',
      })
      toast.success('Payment created')
      await onCreated()
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Could not create payment')
    } finally {
      setCreating(false)
    }
  }
  return <div className="mt-5 border-t border-zinc-100 pt-5"><p className="text-xs leading-5 text-zinc-500">{totalCents === null ? (awaitingReachVerification ? 'Complete the missing Total Viewers and Views above before scheduling payment.' : 'Choose the final views and audience tier above before creating payment.') : needsApproval ? 'Approve and save this review first. Post earnings and automatic bonus awards are recorded separately in Payments.' : amountCents ? 'This schedules post earnings only. Automatic bonus awards appear separately in Payments.' : 'No additional post payment is due for this milestone.'}</p><Button variant="outline" className="mt-4 h-10 w-full rounded-xl bg-white" onClick={() => void create()} disabled={creating || totalCents === null || !amountCents || needsApproval}>{creating ? <Loader2 className="animate-spin" /> : <CircleDollarSign />}{creating ? 'Creating…' : 'Schedule additional payment'}</Button></div>
}

function SubmissionVideo({ submission }: { submission: AdminSubmission }) {
  const embedUrl = publishedVideoEmbedUrl(submission.postUrl)
  return <section className="mt-6 overflow-hidden rounded-2xl border border-violet-200 bg-violet-50/40">
    <div className="p-4"><h3 className="text-base font-semibold">Published video</h3><p className="mt-1 text-xs text-zinc-500">{capitalize(submission.platform)} · Submitted {formatDate(submission.createdAt)}</p></div>
    {submission.videoUrl ? <video src={submission.videoUrl} controls playsInline preload="metadata" className="max-h-[55dvh] w-full bg-black" aria-label="Submitted video" /> : embedUrl ? <iframe src={embedUrl} title="Published submission video" className="h-[520px] max-h-[65dvh] w-full border-0 bg-white" allow="fullscreen" allowFullScreen /> : <p className="px-4 pb-3 text-sm text-zinc-500">Open the published post to watch this video.</p>}
    {submission.postUrl ? <a href={submission.postUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 p-4 text-sm font-medium text-violet-700 underline underline-offset-4"><span className="[overflow-wrap:anywhere]">{submission.postUrl}</span><ArrowUpRight className="size-4 shrink-0" /></a> : <p className="p-4 text-sm text-zinc-500">Published post URL not provided.</p>}
    {embedUrl && !submission.videoUrl ? <p className="px-4 pb-4 text-xs text-zinc-500">If the platform blocks playback, open the post above.</p> : null}
  </section>
}

function PayoutAccountDetails({ creator }: { creator: AdminCreator }) {
  const crypto = creator.paymentOption === 'crypto'
  const destination = creatorPayoutDestination(creator)
  const explorer = crypto ? walletExplorerUrl(creator.cryptoNetwork, creator.cryptoWalletAddress) : null
  return <section className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
    <div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><Wallet className="size-6" /></span><div><h3 className="text-lg font-semibold">{creator.paymentOption === 'bank_transfer' ? 'Bank transfer' : crypto ? 'Crypto wallet' : 'PayPal account'}</h3><p className="mt-1 text-xs text-zinc-500">Payout destination for {creator.displayName}</p></div></div>
    <Details rows={[['Method', creatorPaymentLabel(creator.paymentOption)], ...(crypto ? [['Network', creator.cryptoNetwork || 'Not provided'] as [string, string]] : []), [creator.paymentOption === 'bank_transfer' ? 'Bank details' : crypto ? 'Wallet address' : 'PayPal email', destination || 'Not provided']]} />
    {destination ? <Button type="button" variant="outline" className="mt-4 rounded-full" onClick={() => void navigator.clipboard.writeText(destination).then(() => toast.success('Payout destination copied')).catch(() => toast.error('Select and copy the payout destination'))}><Copy className="size-4" />Copy {creator.paymentOption === 'bank_transfer' ? 'bank details' : crypto ? 'wallet address' : 'PayPal email'}</Button> : null}
    {explorer ? <a href={explorer} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-emerald-700 underline underline-offset-4">View wallet on {creator.cryptoNetwork}<ArrowUpRight className="size-4" /></a> : crypto ? <p className="mt-4 text-sm text-zinc-500">{creator.cryptoNetwork ? 'No supported block explorer for this network.' : 'Choose a network before reviewing this wallet.'}</p> : creator.paymentOption === 'bank_transfer' ? <p className="mt-4 text-xs text-amber-800">High fees · confirm transfer fees with the creator before paying.</p> : <div className="mt-4"><a href={creator.paypalMeUrl || 'https://www.paypal.com/myaccount/transfer/homepage'} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-emerald-700 underline underline-offset-4">{creator.paypalMeUrl ? 'View PayPal account' : 'Open PayPal'}<ArrowUpRight className="size-4" /></a>{!creator.paypalMeUrl ? <p className="text-xs leading-5 text-zinc-500">Use the email above to find the recipient. Ask the creator to add their PayPal.Me link for direct profile access.</p> : null}</div>}
  </section>
}

function ReviewDetails({ target }: { target: ReviewTarget }) {
  if (target.resource === 'creator') return <>{hasPayoutDestination(target.item) ? <PayoutAccountDetails creator={target.item} /> : <p className="mt-6 text-sm text-zinc-500">No payment method submitted. Creator registration does not require approval.</p>}<Details rows={[["Creator", target.item.displayName], ['Email', target.item.email], ['Primary contact', target.item.primaryContact || 'Not provided']]} /></>
  if (target.resource === 'account') return <>
    <Details rows={[
      ['Creator', target.item.creatorName],
      ['Platform', capitalize(target.item.platform)],
      ['Username', target.item.displayName || target.item.handle || 'Not provided'],
      ['Handle', target.item.handle ? `@${target.item.handle.replace(/^@/, '')}` : 'Not provided'],
      ['Connection', target.item.connectionMethod === 'oauth' ? 'OAuth connected' : 'Manual'],
      ['Analytics window', target.item.analyticsPeriodDays ? `Past ${target.item.analyticsPeriodDays} days` : 'Not provided'],
      ['Profile', accountProfileUrl(target.item) || 'Not provided'],
    ]} links={accountProfileUrl(target.item) ? { 6: accountProfileUrl(target.item)! } : undefined} />
    <h3 className="mt-6 text-base font-semibold">Account metrics</h3>
    <CreatorAttributionReport report={target.item.attribution} accountCount={1} />
    <p className="mt-2 text-xs text-zinc-500">Follower counts and platform audience metrics are available in the recording below.</p>
    <p className="mt-4 text-sm text-zinc-500">Review the linked publishing profile. Analytics evidence is collected for individual video submissions.</p>
  </>
  if (target.resource === 'submission') {
    return <Details rows={[
      ['Creator', target.item.creatorName],
      ['Account', target.item.socialHandle ? `@${target.item.socialHandle}` : 'Not connected'],
      ['Account connection', target.item.socialAccountId ? 'Connected' : 'Not connected'],
      ['Creator-submitted views', target.item.viewCountThreshold ? `${formatViewCount(target.item.viewCountThreshold)} views` : 'Not recorded'],
      ['Creator-submitted audience', target.item.usAudiencePercent != null ? `${target.item.usAudiencePercent}% Tier 1` : '20%+ combined Tier-1'],
      ['Requirements', target.item.requirementsConfirmedAt ? `Confirmed ${formatDate(target.item.requirementsConfirmedAt)}` : 'Not recorded'],
    ]} />
  }
  return <Details rows={[['Creator', target.item.creatorName], ['Submission', target.item.submissionTitle || 'Manual payment'], ['Method', creatorPaymentLabel(target.item.paymentOption)], ['Reference', target.item.providerReference || 'Not provided']]} links={target.item.cryptoChain && target.item.providerReference ? { 3: payoutNetworks[target.item.cryptoChain].explorer + target.item.providerReference } : undefined} />
}

function Details({ rows, links }: { rows: Array<[string, string]>; links?: Record<number, string> }) {
  return <div className="mt-6 grid gap-3 rounded-2xl bg-zinc-50 p-4 text-sm">{rows.map(([label, value], index) => <div key={label} className="flex min-w-0 items-start justify-between gap-4"><span className="shrink-0 text-zinc-500">{label}</span>{links?.[index] ? <Link className="flex min-w-0 items-center gap-1 text-right font-medium [overflow-wrap:anywhere] underline decoration-zinc-300 underline-offset-4" href={links[index]} target="_blank" rel="noopener noreferrer">{value} <ArrowUpRight className="size-3.5" /></Link> : <span className="min-w-0 max-w-[65%] text-right font-medium [overflow-wrap:anywhere]">{value}</span>}</div>)}</div>
}

function StatusPill({ status }: { status: string }) {
  return <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold', (status === 'approved' || status === 'verified' || status === 'paid') && 'bg-emerald-50 text-emerald-700', (status === 'pending' || status === 'in_review' || status === 'processing') && 'bg-amber-50 text-amber-700', (status === 'rejected' || status === 'failed' || status === 'suspended' || status === 'cancelled' || status === 'missing_information' || status === 'needs_verification') && 'bg-red-50 text-red-700')}>{statusLabel(status)}</span>
}

function EmptyState({ title, description }: { title: string; description: string }) { return <div className="grid min-h-64 place-items-center rounded-[28px] border border-dashed border-zinc-300 bg-white p-8 text-center"><div><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-zinc-100"><ShieldCheck className="size-5" /></span><h3 className="mt-4 text-sm font-semibold">{title}</h3><p className="mt-2 text-sm text-zinc-500">{description}</p></div></div> }
function CenteredLoader() { return <div className="grid min-h-[55vh] place-items-center"><Loader2 className="size-5 animate-spin text-zinc-400" /></div> }
function reviewTitle(target: ReviewTarget) { return target.resource === 'creator' ? target.item.displayName : target.resource === 'account' ? creatorAccountLabel(target.item) : target.resource === 'submission' ? target.item.title : formatMoney(target.item.amountCents, target.item.currency) }
function reviewSubtitle(target: ReviewTarget) { return target.resource === 'creator' ? target.item.email : target.item.creatorEmail }
function statusOptions(resource: ReviewTarget['resource']) { return resource === 'creator' ? ['verified', 'suspended'] : resource === 'account' ? ['pending', 'approved', 'missing_information'] : resource === 'submission' ? ['pending', 'in_review', 'approved', 'rejected', 'paid'] : ['pending', 'processing', 'paid', 'failed', 'cancelled'] }
function statusLabel(status: string) { return status.split('_').map(capitalize).join(' ') }
function capitalize(value: string) { return value.charAt(0).toUpperCase() + value.slice(1) }
function formatMoney(cents: number, currency: string) { return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100) }
function formatDate(value: string) { return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value)) }
function formatViewCount(views: number) { return views === 1_000_000 ? '+1M' : new Intl.NumberFormat('en-US', { notation: views >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 0 }).format(views) }
function initialPayoutAmount(submission: AdminSubmission) {
  if (submission.reviewRequestedAt || submission.approvedAmountCents == null || !submission.reviewNote) return ''
  const estimate = getSubmissionPayoutEstimate({ viewCountThreshold: submission.adminViewCountThreshold || 0, usAudiencePercent: submission.adminUsAudiencePercent }, submission)
  return estimate && Math.round(estimate.payout * 100) === submission.approvedAmountCents ? '' : (submission.approvedAmountCents / 100).toFixed(2)
}

function normalizeAdminDashboard(data: AdminDashboard): AdminDashboard {
  return {
    ...data,
    creators: data.creators.map((creator) => ({ ...creator, accountCount: creator.accountCount || 0, attribution: normalizeAttributionReport(creator.attribution) })),
    accounts: data.accounts.map((account) => ({ ...account, attribution: normalizeAttributionReport(account.attribution) })),
    attributionMetrics: data.attributionMetrics || [],
    settings: data.settings || {
      id: 'default',
      monthlySubscriptionCents: 999,
      ninetyDayContributionMarginCents: 0,
      updatedAt: new Date(0).toISOString(),
    },
    rules: data.rules || {
      compensationCapRate: 0.35,
      conversionBonusCapRate: 0.25,
    },
  }
}

function normalizeAttributionReport(report?: Partial<AdminAttributionReport>): AdminAttributionReport {
  return {
    clicks: report?.clicks || 0,
    uniqueClicks: report?.uniqueClicks || 0,
    botClicks: report?.botClicks || 0,
    signups: report?.signups || 0,
    installs: report?.installs || 0,
    paywallViews: report?.paywallViews || 0,
    checkouts: report?.checkouts || 0,
    purchases: report?.purchases || 0,
    paidCustomers: report?.paidCustomers || 0,
    refunds: report?.refunds || 0,
    disputes: report?.disputes || 0,
    grossRevenueCents: report?.grossRevenueCents || 0,
    reversedRevenueCents: report?.reversedRevenueCents || 0,
    revenueCents: report?.revenueCents || 0,
    firstTouchSignups: report?.firstTouchSignups || 0,
    firstTouchPaywallViews: report?.firstTouchPaywallViews || 0,
    firstTouchPaidCustomers: report?.firstTouchPaidCustomers || 0,
    firstTouchRevenueCents: report?.firstTouchRevenueCents || 0,
    recentClicks: report?.recentClicks || 0,
    recentSignups: report?.recentSignups || 0,
    recentInstalls: report?.recentInstalls || 0,
    recentPaywallViews: report?.recentPaywallViews || 0,
    recentPaidCustomers: report?.recentPaidCustomers || 0,
    recentRevenueCents: report?.recentRevenueCents || 0,
  }
}

const bioCheckDate = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles',
})

type BioResult = { check: AdminSubmission['bioLinkCheck']; unavailable?: string }

function SubmissionBioLinkStatus({ submission, data, error, checking: isValidating, onRecheck }: {
  submission: AdminSubmission; data?: BioResult; error: boolean; checking: boolean; onRecheck: () => Promise<void>
}) {
  const [checking, setChecking] = useState(false)
  const check = data?.check
  const handle = check?.handle ?? submission.socialHandle
  const busy = checking || isValidating
  const status = check?.status === 'verified' ? 'Verified'
    : check?.status === 'missing' ? 'Mogging link missing'
    : check?.reason === 'no_tracking_link' ? 'No active Mogging tracking link'
    : check ? 'Could not verify'
    : data?.unavailable ?? (error ? 'Check failed' : 'Checking…')

  async function recheck() {
    setChecking(true)
    try {
      await onRecheck()
    } catch {
      toast.error('Could not recheck the bio link')
    } finally {
      setChecking(false)
    }
  }

  return <section aria-label="Link in bio" className="my-2 flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm">
    <div className="min-w-0" aria-live="polite">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="font-semibold">Link in bio</h3>
        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
          check?.status === 'verified' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')}>
          {check?.status === 'verified' ? <BadgeCheck className="size-3.5" aria-hidden="true" /> : <AlertTriangle className="size-3.5" aria-hidden="true" />}
          {status}
        </span>
      </div>
      <p className="mt-1 break-words text-xs text-zinc-600">
        {handle ? `@${handle} · ` : ''}{submission.platform}
        {check ? <> · Checked <time dateTime={check.checkedAt}>{bioCheckDate.format(new Date(check.checkedAt))} PT</time></> : null}
      </p>
    </div>
    {!data?.unavailable && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void recheck()}>
      {busy ? 'Checking…' : 'Check again'}
    </Button>}
  </section>
}

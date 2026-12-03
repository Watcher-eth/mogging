import { MissingPaymentData } from '@/components/creator/missing-payment-data'
import { CampaignAnchorLink } from '@/components/creator/campaign-publishing-requirements'
import { SubmissionCard, StatusStamp } from '@/components/creator/submission-card'
import { SubmissionBonusBreakdown, CampaignBonusAwards } from '@/components/creator/submission-bonuses'
import { submissionBonusPayments, campaignBonusPayments, bonusPaymentTotal, type BonusPayment } from '@/lib/creator/bonus-payments'
import { SubmissionReviewFeedback } from '@/components/creator/submission-review-feedback'
import { CREATOR_REREVIEW_GUIDANCE } from '@/lib/creator/post-guidance'
import { isFacialSubmissionWaitingForReview } from '@/lib/creator/facial-campaign-update'
import { AnimatedDialogPanel } from '@/components/ui/animated-dialog-panel'
import { SubmissionDialog as AnalyticsSubmissionDialog } from '@/components/creator/submission-dialog'
import { SubmissionConversation } from '@/components/creator/submission-conversation'
import { SubmissionPostPreview } from '@/components/creator/submission-post-preview'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useMemo, useState } from 'react'
import { ArrowUpRight, ChevronDown, SlidersHorizontal, CircleAlert, Clock3, Loader2, RotateCcw, XCircle } from '@/components/ui/mogging-glyphs'
import { creatorSetupStatusPath } from '@/components/creator/types'
import useSWR, { useSWRConfig } from 'swr'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CreatorHeader, CreatorShell } from '@/components/creator/creator-shell'
import { SubmissionReviewAnimation } from '@/components/creator/submission-review-animation'
import type { CreatorDashboard, CreatorPayment, CreatorSubmission } from '@/components/creator/types'
import type { CreatorPostPreview } from '@/lib/creator/post-preview'
import { apiGet } from '@/lib/api/client'
import { mergeCreatorSubmissionReviewResults, withAudienceRejectionReason } from '@/lib/creator/submission-review'
import { sprintReviewItems } from '@/lib/creator/sprints'
import { creatorMissingPaymentData, creatorEarnedCents } from '@/lib/creator/money'
import { cn } from '@/lib/utils'
import { TooltipProvider } from '@/components/ui/tooltip'
import { groupSubmissionDays } from '@/lib/creator/submission-timeline'

const filters = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_review', label: 'In Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'paid', label: 'Paid' },
  { value: 'rejected', label: 'Rejected' },
] as const

export default function CreatorSubmissionsPage() {
  return <CreatorShell><SubmissionsContent /></CreatorShell>
}

function SubmissionsContent() {
  const router = useRouter()
  const { mutate: revalidate } = useSWRConfig()
  const newSubmissionOpen = router.query.new === '1'
  async function closeNewSubmission() {
    const { new: _, sprint: __, ...query } = router.query
    await router.replace({ pathname: router.pathname, query }, undefined, { shallow: true })
  }
  const { data, isLoading, mutate } = useSWR<CreatorDashboard>(router.pathname === '/creator/submissions' ? '/api/creator?view=submissions' : '/api/creator', apiGet, { refreshInterval: 30_000 })
  const [filter, setFilter] = useState<(typeof filters)[number]['value']>('all')
  const selectedId = typeof router.query.submission === 'string' ? router.query.submission : null
  function setSelectedId(id: string | null) {
    const { submission: _, ...query } = router.query
    void router.replace({ pathname: router.pathname, query: id ? { ...query, submission: id } : query }, undefined, { shallow: true })
  }
  const [analyticsId, setAnalyticsId] = useState<string | null>(null)
  const analyticsSubmission = data?.submissions.find(item => item.id === analyticsId)
  const selected = data?.submissions.find(item => item.id === selectedId) || null
  const submissions = useMemo(() => data?.submissions || [], [data?.submissions])
  const visible = useMemo(() => filter === 'all' ? submissions : submissions.filter((item) => item.status === filter), [filter, submissions])
  const days = groupSubmissionDays(visible)
  const paymentBySubmission = useMemo(() => {
    const payments = new Map<string, CreatorPayment>()
    for (const payment of data?.payments || []) {
      if (!payment.submissionId) continue
      const current = payments.get(payment.submissionId)
      if (!current || (payment.paidAt && (!current.paidAt || payment.paidAt > current.paidAt))) payments.set(payment.submissionId, payment)
    }
    return payments
  }, [data?.payments])
  const accountStatusById = useMemo(() => new Map((data?.socialAccounts || []).map((account) => [account.id, account.status])), [data?.socialAccounts])

  return (
    <div className="creator-submissions-history">
      <CreatorHeader eyebrow="History & Payments" eyebrowAccessory={
        <span className="relative inline-flex h-9 items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 text-zinc-600 transition-colors hover:bg-zinc-100 focus-within:ring-2 focus-within:ring-zinc-400 focus-within:ring-offset-2">
          <SlidersHorizontal aria-hidden="true" className="size-3.5" />
          <ChevronDown aria-hidden="true" className="size-3" />
          {filter !== 'all' ? <span aria-hidden="true" className="absolute right-0 top-0 size-1.5 rounded-full bg-zinc-900" /> : null}
          <select aria-label="Filter submissions by status" title={`Status: ${filters.find(item => item.value === filter)?.label}`} className="creator-status-filter absolute inset-0 size-full cursor-pointer opacity-0" value={filter} onChange={event => setFilter(event.target.value as typeof filter)}>
            {filters.map(item => <option key={item.value} value={item.value}>{item.label} ({item.value === 'all' ? submissions.length : submissions.filter(submission => submission.status === item.value).length})</option>)}
          </select>
        </span>
      } title="Submissions" description="Follow every video from review through approval and payout." action={<Button asChild className="h-11 rounded-full px-5"><Link href="/creator/submissions?new=1">New Submission</Link></Button>} />
      <MissingPaymentData data={data} />
      <div className="mb-5"><CampaignAnchorLink /></div>
      <CampaignBonusAwards bonuses={campaignBonusPayments(data?.payments || [])} />
      <TooltipProvider delayDuration={150}>
        {isLoading ? <div className="grid min-h-64 place-items-center"><Loader2 className="size-5 animate-spin text-zinc-400" /></div> : days.length ? <div className="grid gap-4">{days.map(day => <section key={day.key} aria-label={day.label}>
          <h2 className="mb-2 px-1 text-[11px] font-medium text-zinc-400">{day.label}</h2>
          <div className="grid gap-2">{day.submissions.map(submission => <SubmissionCard missingPaymentData={Boolean(data && creatorMissingPaymentData(data.profile, [submission], data.payments))} key={submission.id} submission={submission} bonuses={submissionBonusPayments(submission, data?.payments || [])} payment={paymentBySubmission.get(submission.id)} accountHandle={data?.socialAccounts.find(account => account.id === submission.socialAccountId)?.handle} onClick={() => setSelectedId(submission.id)} />)}</div>
        </section>)}</div> : <EmptyState filtered={filter !== 'all'} />}
      </TooltipProvider>
      <SubmissionDialog key={selected?.id || "closed"} submission={selected} bonuses={selected ? submissionBonusPayments(selected, data?.payments || []) : []} payment={selected ? paymentBySubmission.get(selected.id) : undefined} payments={selected ? (data?.payments || []).filter(payment => payment.submissionId === selected.id) : []} linkedToApprovedAccount={Boolean(selected?.socialAccountId && accountStatusById.get(selected.socialAccountId) === 'approved')} open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelectedId(null) }} onUpdateAnalytics={() => { setAnalyticsId(selected!.id); setSelectedId(null) }} />
      {newSubmissionOpen ? <AnalyticsSubmissionDialog
        open
        initialSprintId={typeof router.query.sprint === 'string' ? router.query.sprint : undefined}
        onOpenChange={open => { if (!open) void closeNewSubmission() }}
        onSubmitted={async () => {
          await Promise.all([mutate(), revalidate(creatorSetupStatusPath)])
          await closeNewSubmission()
        }}
      /> : null}
      {analyticsSubmission ? <AnalyticsSubmissionDialog key={analyticsSubmission.id} open existingSubmission={analyticsSubmission} onOpenChange={open => { if (!open) setAnalyticsId(null) }} onSubmitted={async () => { await mutate() }} /> : null}
    </div>
  )
}


function SubmissionDialog({ submission, payment, payments, linkedToApprovedAccount, open, onOpenChange, onUpdateAnalytics, bonuses }: { bonuses: BonusPayment[]; submission: CreatorSubmission | null; payment?: CreatorPayment; payments: CreatorPayment[]; linkedToApprovedAccount: boolean; open: boolean; onOpenChange: (open: boolean) => void; onUpdateAnalytics: () => void }) {
  const [tab, setTab] = useState<'conversation' | 'details'>('conversation')
  const { data: post } = useSWR<CreatorPostPreview>(open && submission?.postUrl ? `/api/creator/submissions/${submission.id}/preview` : null, apiGet, { dedupingInterval: 300_000, revalidateOnFocus: false })
  const caption = post?.caption || submission?.caption
  const evidenceSize = submission?.analyticsSizeBytes || submission?.videoSizeBytes
  const waitingForFacialViews = submission && isFacialSubmissionWaitingForReview(submission)
  const paymentInProgress = payments.some(item => ['pending', 'processing'].includes(item.status))
  const canUpdateAnalytics = submission?.sprintId && !paymentInProgress && (waitingForFacialViews
    || (!submission.reviewRequestedAt && (['approved', 'paid', 'rejected'].includes(submission.status) || !submission.analyticsScreenshotUrl)))
  const analyticsRequest = submission?.analyticsVideoRequest
  const { data: rereview, isLoading: checkingRereview } = useSWR<{ restriction: string | null; tiktok?: { ready: boolean; views: number | null } | null }>(
    open && !analyticsRequest && canUpdateAnalytics && submission
      ? `/api/creator/submissions/${submission.id}/rereview` : null,
    apiGet,
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="creator-dialog max-h-[90vh] max-w-2xl overflow-y-auto border-zinc-200 bg-white p-0">
        <AnimatedDialogPanel contentKey={tab}>
        {submission && tab === 'details' ? <SubmissionEvidence submission={submission} /> : null}
        {submission ? (
          <div className="p-5 sm:p-7">
            <DialogHeader className="creator-dialog-header text-left">
              <div className="flex items-center gap-2 pr-10"><StatusStamp status={submission.status} /><span className="text-xs text-zinc-400">{formatDate(submission.createdAt)}</span></div>
              <div className="flex items-center justify-between gap-3 pt-2">
                <DialogTitle className="creator-dialog-title min-w-0 flex-1 break-words text-xl">{caption || `${submission.platform} submission`}</DialogTitle>
                {!analyticsRequest && canUpdateAnalytics && !rereview?.restriction ? <Button variant="outline" className="min-h-10 max-w-[60%] shrink-0 whitespace-normal rounded-full px-3 text-xs sm:text-sm" disabled={checkingRereview} onClick={onUpdateAnalytics}><RotateCcw className="size-4 shrink-0" aria-hidden="true" />{rereview?.tiktok?.ready ? 'Upload analytics' : waitingForFacialViews ? 'Add analytics' : submission.analyticsScreenshotUrl ? 'Request rereview' : submission.studioGenerationId ? 'Review' : 'Add analytics & update views'}</Button> : null}
              </div>
              <DialogDescription>{analyticsRequest ? 'The review team needs a new analytics video for this post.' : waitingForFacialViews ? 'Your post is saved. Add a fresh analytics recording when it reaches 20K views to send it for review.' : submission.studioGenerationId && !submission.analyticsScreenshotUrl ? 'Your post is registered. Once it reaches the first campaign milestone, choose Review and add your analytics recording.' : rereview?.restriction || (rereview?.tiktok ? rereview.tiktok.ready ? 'TikTok confirmed a new milestone. Upload your analytics recording to request review.' : 'Mogging checks TikTok for new milestones.' : CREATOR_REREVIEW_GUIDANCE)}</DialogDescription>
            </DialogHeader>
            {rereview?.tiktok?.views != null ? <p className="mt-3 text-xs text-zinc-500">{rereview.tiktok.views.toLocaleString('en-US')} views verified by TikTok</p> : null}
            {analyticsRequest ? <section aria-label="Analytics video request" className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <h3 className="text-sm font-semibold text-amber-950">New analytics video requested</h3>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-amber-950">{analyticsRequest.description}</p>
              <Button className="mt-3 rounded-full" disabled={paymentInProgress} onClick={onUpdateAnalytics}>Upload new analytics video</Button>
            </section> : null}
            {paymentInProgress ? <p className="mt-3 text-xs text-zinc-500">{analyticsRequest ? 'You can upload the new video once your scheduled payout has finished processing.' : 'You can request rereview once your scheduled payout has finished processing.'}</p> : null}
            {!analyticsRequest && submission.reviewRequestedAt && !waitingForFacialViews ? <p className="mt-3 text-xs text-zinc-500">Updated analytics are awaiting review. Prior payouts remain unchanged.</p> : null}
            <SubmissionBonusBreakdown contentCents={creatorEarnedCents(submission)} bonuses={bonuses} />
            {submission.status === 'rejected' ? <CreatorReviewChecklist submission={submission} /> : null}
            <div className="mt-4 flex gap-1 rounded-full bg-zinc-100 p-1" aria-label="Submission view">{(['conversation', 'details'] as const).map(value => <button key={value} aria-pressed={tab === value} className={cn('min-h-10 flex-1 rounded-full text-sm font-medium capitalize', tab === value ? 'bg-white shadow-sm' : 'text-zinc-500')} onClick={() => setTab(value)}>{value === 'conversation' ? <>Messages{submission.unreadMessages ? <span className="ml-2 inline-flex min-w-5 items-center justify-center rounded-lg bg-[#007aff] px-1.5 py-0.5 text-[10px] text-white">{submission.unreadMessages}</span> : null}</> : 'Details'}</button>)}</div>
            {tab === 'conversation' ? <SubmissionConversation submissionId={submission.id} viewerRole="creator" /> : <>
            {!linkedToApprovedAccount && !submission.sprintId ? <div className="mt-6 flex gap-3 rounded-2xl creator-warning px-4 py-3 text-sm leading-6"><CircleAlert className="mt-0.5 size-4 shrink-0 text-zinc-600" /><p><strong className="font-semibold">Account Not Approved.</strong> This video is not currently connected to an approved TikTok or Instagram account.</p></div> : null}
            <div className="mt-6 grid gap-3 rounded-2xl bg-zinc-50 p-4 text-sm">
              <Detail label="Review Status" value={statusLabel(submission.status)} />
              {!submission.sprintId ? <Detail label="Account Eligibility" value={linkedToApprovedAccount ? 'Approved account' : 'Not approved'} /> : null}
              <Detail label="Evidence" value={submission.analyticsContentType?.startsWith('video/') ? 'Second-device analytics recording' : submission.analyticsScreenshotUrl ? 'Analytics screenshot' : submission.videoUrl ? 'Legacy video' : 'Not provided'} />
              <Detail label="Evidence Size" value={evidenceSize ? formatBytes(evidenceSize) : 'Not recorded'} />
              <Detail label="View Count Threshold" value={submission.viewCountThreshold ? `${formatViewCount(submission.viewCountThreshold)} views` : 'Not recorded'} />
              <Detail label="Tier 1 Audience" value={submission.usAudiencePercent !== null ? `${submission.usAudiencePercent}%` : 'Not recorded'} />
              <Detail label="Your approved earnings" value={formatMoney(creatorEarnedCents(submission) + bonusPaymentTotal(bonuses), 'USD')} />
              {submission.referralSharePercent ? <Detail label="Referral payout split" value={`${100 - submission.referralSharePercent}% to you · ${submission.referralSharePercent}% to your inviter`} /> : null}
              {payments.length ? payments.map(item => <Detail key={item.id} label={item.paidAt ? `Payment · ${formatDate(item.paidAt)}` : 'Payment'} value={`${formatMoney(item.amountCents, item.currency)} · ${item.status}`} />) : <Detail label="Payment" value="Not scheduled" />}
              <Detail label="Payment Method" value={payment ? (payment.paymentOption === 'paypal' ? 'PayPal' : 'Crypto') : '—'} />
            </div>
            {caption ? <div className="mt-6"><p className="text-xs font-semibold uppercase tracking-[0.15em] text-zinc-400">Caption</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-zinc-600">{caption}</p></div> : null}
            {submission.status !== 'rejected' && submission.reviewChecklist?.length ? <CreatorReviewChecklist submission={submission} /> : null}
            {submission.postUrl ? <Button asChild variant="outline" className="mt-6 h-10 rounded-xl"><a href={submission.postUrl} target="_blank" rel="noreferrer">Open Published Post <ArrowUpRight /></a></Button> : null}
            </>}
          </div>
        ) : null}
        </AnimatedDialogPanel>
      </DialogContent>
    </Dialog>
  )
}

function CreatorReviewChecklist({ submission }: { submission: CreatorSubmission }) {
  const items = submission.sprintTerms
    ? sprintReviewItems(submission.sprintTerms, submission.formatId || '', false, submission.createdAt).map(item => ({ ...item, met: submission.reviewChecklist?.find(result => result.id === item.id)?.met || false, note: submission.reviewChecklist?.find(result => result.id === item.id)?.note || null }))
    : mergeCreatorSubmissionReviewResults(submission.formatId, submission.reviewChecklist, submission.createdAt)
  // Missing entries in historical checklists were never reviewed; do not invent failures.
  const storedIds = new Set(submission.reviewChecklist?.map(item => item.id) || [])
  return <SubmissionReviewFeedback items={withAudienceRejectionReason(items, submission.status, submission.reviewChecklist).filter(item => storedIds.has(item.id))} status={submission.status} note={submission.reviewNote} />
}

function SubmissionEvidence({ submission }: { submission: CreatorSubmission }) {
  if (submission.analyticsScreenshotUrl && submission.analyticsContentType?.startsWith('video/')) return <div className="aspect-video overflow-hidden rounded-t-[31px] bg-black"><video className="size-full object-contain" src={submission.analyticsScreenshotUrl} controls preload="metadata" /></div>
  if (submission.analyticsScreenshotUrl) {
    return <div role="img" aria-label="Submitted video analytics screenshot" className="aspect-video rounded-t-[31px] bg-zinc-950 bg-contain bg-center bg-no-repeat" style={{ backgroundImage: `url(${JSON.stringify(submission.analyticsScreenshotUrl)})` }} />
  }
  if (submission.videoUrl) return <div className="aspect-video overflow-hidden rounded-t-[31px] bg-black"><video className="size-full object-contain" src={submission.videoUrl} controls preload="metadata" /></div>
  return <div className="grid aspect-video place-items-center rounded-t-[31px] bg-zinc-950 text-sm text-white/50">No Media Evidence</div>
}


function EmptyState({ filtered }: { filtered: boolean }) { return <div className="creator-surface grid min-h-72 place-items-center px-4 py-8 sm:px-8 text-center"><div className="w-full">{filtered ? <span className="mx-auto grid size-12 place-items-center rounded-[16px] bg-[#f7f8f9] text-[#00A8EF]"><Clock3 className="size-5" /></span> : <SubmissionReviewAnimation />}<h2 className="mt-4 text-sm font-semibold">{filtered ? 'Nothing in This Status' : 'No Submissions Yet'}</h2><p className="mt-0.5 text-sm text-[#73777d]">{filtered ? 'Choose another filter to see more videos.' : 'Your submitted videos and payments will appear here.'}</p>{!filtered ? <Button asChild className="mt-6 h-10 rounded-full px-4"><Link href="/creator/submissions?new=1">Submit Your First Video</Link></Button> : null}</div></div> }
function Detail({ label, value }: { label: string; value: string }) { return <div className="flex items-center justify-between gap-4"><span className="text-zinc-500">{label}</span><span className="text-right font-medium capitalize">{value}</span></div> }
function statusLabel(status: CreatorSubmission['status']) { return status === 'in_review' ? 'In Review' : status.slice(0, 1).toUpperCase() + status.slice(1) }
function formatMoney(cents: number, currency: string) { return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100) }
function formatDate(value: string) { return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value)) }
function formatBytes(bytes: number) { return `${(bytes / 1024 / 1024).toFixed(1)} MB` }

function formatViewCount(views: number) { return new Intl.NumberFormat('en-US', { notation: views >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(views) }

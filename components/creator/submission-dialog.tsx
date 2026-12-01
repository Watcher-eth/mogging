import { CREATOR_TIKTOK_CONNECTION_CHANNEL } from '@/lib/creator/tiktok-permissions'
import { ANCHOR_GRACE_ACKNOWLEDGEMENT, BIO_LINK_GRACE_ACKNOWLEDGEMENT, CAMPAIGN_BIO_LINK_REQUIREMENT, campaignPublishingChecklistRules } from '@/lib/creator/campaign-publishing-policy'
import { useRouter } from 'next/router'
import { successCue, useQuietCue } from '@/lib/audio/sounds'
import { CampaignAnchorLink, ImmediateSubmissionNotice } from './campaign-publishing-requirements'
import { ANCHOR_REQUIREMENT, TIKTOK_ANCHOR_URL } from '@/lib/creator/facial-campaign-update'
import { campaignBudgetState, requestedIncrementCents, canReserveSubmission } from '@/lib/creator/campaign-budget-state'
import { CampaignSubmissionBudget } from './campaign-submission-budget'
import { campaignVersionGroups } from '@/lib/creator/campaign-versions'
import { CampaignVersionToggle } from './campaign-version-toggle'
import { launchCampaign } from '@/lib/creator/campaign-launch'
import { Disclosure, DisclosureSummary, AccordionContent } from '@/components/ui/accordion'
import { TikTokAccountDialog } from './tiktok-anchor-onboarding'
import { TikTokAnchorPriorityCheckbox } from './tiktok-anchor-priority-checkbox'
import { publishingTikTokHandle, tiktokAnchorEligible } from '@/lib/creator/tiktok-anchor'
import { detectPostingAccount } from '@/lib/creator/post-account'
import { creatorContentRestriction } from '@/lib/creator/content-policy'
import { CreatorReferralBioGuidance, CreatorReferralBioLink } from './referral-details'
import { creatorCampaignRules, creatorSubmissionRules, CREATOR_REREVIEW_GUIDANCE } from '@/lib/creator/post-guidance'
import { campaignAnalyticsRecordingRules, TIKTOK_ANALYTICS_RECORDING_RULES } from '@/lib/creator/analytics-recording-rules'
import { PublishedPostPlayer } from './published-post-player'
import { SocialPlatformLogo } from '@/components/brand/social-platform-logo'
import { AnalyticsRecordingPreview } from './analytics-recording-preview'
import { CampaignRegionHelp } from './campaign-region-help'
import { MinimumViewsDialog } from './minimum-views-dialog'
import Link from 'next/link'
import { campaignRegionRates } from '@/lib/creator/sprint-defaults'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatedDialogPanel } from '@/components/ui/animated-dialog-panel'
import {
  Check,
  ChevronLeft,
  Eye,
  Info,
  Users,
  Loader2,
  UploadCloud,
} from '@/components/ui/mogging-glyphs'
import useSWR from 'swr'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, fieldClass } from './creator-shell'
import { creatorAccountLabel, type CreatorDashboard, type CreatorSubmission } from './types'
import { apiGet, apiPost, ApiClientError } from '@/lib/api/client'
import {
  minimumSubmissionViews,
  creatorPostPlatformLabels,
  creatorPostUrlSchema,
} from '@/lib/creator/validation'
import {
  creatorVideoContentType,
  CREATOR_VIDEO_ACCEPT,
  MAX_CREATOR_ANALYTICS_VIDEO_BYTES,
} from '@/lib/creator/video-types'
import { uploadAnalyticsRecording } from '@/lib/creator/analytics-upload'
import {
  sprintPhase,
  sprintFormat,
  sprintMoney,
  sprintViews,
  sprintPayoutCents,
  type CreatorSprint,
} from '@/lib/creator/sprints'
import { cn } from '@/lib/utils'
const labels = ['Campaign', 'Link', 'Analytics', 'Review']
const titles = [
  'Pick a campaign',
  'Link your post',
  'Verify your analytics',
  'Review and submit',
]
const descriptions = [
  'Choose an active campaign below. Submit as soon as your post reaches its first milestone.',
  'Paste a published post URL from an accepted platform.',
  'Upload one continuous recording filmed with a second device.',
  'Confirm the campaign requirements before sending your post for review.',
]
export function SubmissionDialog({
  open,
  onOpenChange,
  initialSprintId,
  existingSubmission,
  onSubmitted,
  previewOnly = false,
  afterDownload = false,
}: {
  open: boolean
  onOpenChange: (value: boolean) => void
  initialSprintId?: string
  existingSubmission?: CreatorSubmission
  onSubmitted: () => Promise<void>
  previewOnly?: boolean
  afterDownload?: boolean
}) {
  const analyticsRequest = existingSubmission?.analyticsVideoRequest
  const { data: campaigns, error: sprintError, mutate: refreshCampaigns } = useSWR<{
    sprints: CreatorSprint[]
  }>(open && !analyticsRequest ? '/api/creator/sprints' : null, apiGet)
  const { pathname } = useRouter()
  const { data, error: dashboardError, mutate: refreshDashboard } = useSWR<CreatorDashboard>(
    open && !analyticsRequest ? pathname.includes('__') ? '/api/creator' : '/api/creator?view=submit' : null,
    apiGet,
  )
  const [step, setStep] = useState(existingSubmission ? 3 : 1)
  const [stepDirection, setStepDirection] = useState<1 | -1>(1)
  function changeStep(value: number) {
    setStepDirection(value > step ? 1 : -1)
    setStep(value)
  }
  const [sprintId, setSprintId] = useState(existingSubmission?.sprintId || initialSprintId || '')
  const [selectedAccountId, setAccountId] = useState(existingSubmission?.socialAccountId || '')
  const [anchorSetupOpen, setAnchorSetupOpen] = useState(false)
  const [usedRefCode, setUsedRefCode] = useState(false)
  const [tiktokAnchorLinked, setTikTokAnchorLinked] = useState(false)
  const [postUrl, setPostUrl] = useState(existingSubmission?.postUrl || '')
  const [recording, setRecording] = useState<File | null>(null)
  const [physicalConfirmed, setPhysicalConfirmed] = useState(false)
  const [connectingTikTok, setConnectingTikTok] = useState(false)
  const [checkingTikTok, setCheckingTikTok] = useState(false)
  const [tiktokVerification, setTikTokVerification] = useState<{ key: string; views?: number; error?: string; reconnect?: boolean }>()
  const [manualVerificationKey, setManualVerificationKey] = useState<string | null>(null)
  const [manualViews, setViews] = useState(existingSubmission?.viewCountThreshold?.toString() || '')
  const [rejectedViews, setRejectedViews] = useState<number | null>(null)
  const [audience, setAudience] = useState(existingSubmission?.usAudiencePercent?.toString() || '')
  const [confirmed, setConfirmed] = useState<string[]>([])
  const canCheckAll = (data?.approvedCount ?? data?.submissions.filter(item => item.status === 'approved' || item.status === 'paid').length ?? 0) >= 5
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)
  const tiktokConsentTab = useRef<Window | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const previousStep = useRef(step)
  useEffect(() => {
    if (previousStep.current === step) return
    previousStep.current = step
    if (contentRef.current) contentRef.current.scrollTop = 0
    headingRef.current?.focus({ preventScroll: true })
  }, [step])
  const campaign = campaigns?.sprints.find((item) => item.id === sprintId && (existingSubmission || sprintPhase(item) === 'active'))
  const sprint = campaign && { ...campaign, terms: existingSubmission?.sprintTerms || campaign.terms }
  const earlySubmission = Boolean(sprint?.terms.submitOnPublish && !existingSubmission)
  const stepLabels = existingSubmission ? labels.slice(2) : earlySubmission ? ['Campaign', 'Link', 'Review'] : labels
  const visibleStep = existingSubmission ? step - 2 : earlySubmission && step === 4 ? 3 : step
  const detected = detectPostingAccount(postUrl, data?.socialAccounts || [], selectedAccountId)
  const { platform } = detected
  const tiktokAvailable = !analyticsRequest && !previewOnly && platform === 'tiktok' && Boolean(data?.featureFlags.tiktokAnalyticsEnabled)
  const unlabelledAccounts = tiktokAvailable ? detected.candidates.filter(account => !account.handle && account.connectionMethod === 'oauth') : []
  const publishingAccount = detected.account ?? unlabelledAccounts.find(account => account.id === selectedAccountId) ?? (unlabelledAccounts.length === 1 ? unlabelledAccounts[0] : undefined)
  const accountId = publishingAccount?.id || ''
  const verificationKey = JSON.stringify([postUrl, accountId])
  const automaticTikTok = tiktokAvailable && manualVerificationKey !== verificationKey
  const verification = tiktokVerification?.key === verificationKey ? tiktokVerification : undefined
  const views = automaticTikTok ? verification?.views?.toString() ?? '' : manualViews
  const isTikTok = platform === 'tiktok' || (!platform && existingSubmission?.platform?.toLowerCase() === 'tiktok')
  const expectedCents = sprint ? sprintPayoutCents(sprint.terms, Number(views), Number(audience)) : 0
  const budgetRequestBlocked = sprint && !canReserveSubmission(campaignBudgetState(sprint).availableCents,
    existingSubmission ? requestedIncrementCents(expectedCents, existingSubmission.approvedAmountCents ?? 0) : expectedCents, Boolean(existingSubmission))
  const minimumViews = minimumSubmissionViews(sprint?.terms)
  const format = sprint ? existingSubmission
    ? sprintFormat(sprint.terms, existingSubmission.formatId || '')
    : sprint.terms.formats.find(item => item.active) : undefined
  const formatId = format?.id || ''
  const activeSprints =
    campaigns?.sprints.filter(
      (item) =>
        sprintPhase(item) === 'active' && (!afterDownload || item.id === initialSprintId),
    ) || []
  useEffect(() => {
    if (initialSprintId) setSprintId(initialSprintId)
  }, [initialSprintId])
  const anchorEligibility = tiktokAnchorEligible(publishingAccount)
  const anchorAvailable = !existingSubmission && platform === 'tiktok' && anchorEligibility === true
  const checklist =
    format && sprint
      ? [
          ...campaignPublishingChecklistRules([...creatorCampaignRules(format.requirements), ...creatorCampaignRules(sprint.terms.rules)]),
          ...(!earlySubmission && isTikTok ? TIKTOK_ANALYTICS_RECORDING_RULES : []),
          ...format.notAllowed.map((item) => `My post avoids: ${creatorContentRestriction(item)}`),
        ]
      : []
  const accountRequired =
    platform !== 'youtube' && (platform === 'tiktok' || Boolean(data?.featureFlags.creatorAccountRequiredForSubmission))
  function checkMinimumViews() {
    if (earlySubmission || analyticsRequest) return true
    const count = Number(views)
    if (
      views.trim() &&
      Number.isInteger(count) &&
      count >= 0 &&
      count < minimumViews
    ) {
      setRejectedViews(count)
      return false
    }
    return true
  }
  const verifyTikTok = useCallback(async () => {
    setCheckingTikTok(true)
    try {
      const result = await apiPost<{ views: number }>('/api/creator/submission-tiktok-views', { postUrl, socialAccountId: accountId || null })
      setTikTokVerification({ key: verificationKey, views: result.views })
      return result.views
    } catch (error) {
      const reconnect = error instanceof ApiClientError && error.status === 412
      const message = error instanceof ApiClientError ? error.message : 'Could not check TikTok views'
      setTikTokVerification({ key: verificationKey, error: message, reconnect })
      if (reconnect && accountId) {
        const promptKey = `mogging-tiktok-reconnect:${accountId}`
        try {
          if (!localStorage.getItem(promptKey)) {
            localStorage.setItem(promptKey, 'shown')
            toast.info('Reconnect TikTok once to verify views and unlock automatic rereview.')
          }
        } catch { /* The inline reconnect button remains available. */ }
      }
      return null
    } finally {
      setCheckingTikTok(false)
    }
  }, [accountId, postUrl, verificationKey])

  useEffect(() => {
    if (open && step === 3 && automaticTikTok && existingSubmission && !verification && !checkingTikTok) void verifyTikTok()
  }, [open, step, automaticTikTok, existingSubmission, verification, checkingTikTok, verifyTikTok])

  useEffect(() => {
    if (!open || !automaticTikTok || !verification?.reconnect) return
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CREATOR_TIKTOK_CONNECTION_CHANNEL)
    function resume() {
      if (!tiktokConsentTab.current) return
      tiktokConsentTab.current = null
      void refreshDashboard()
      void verifyTikTok().then(count => {
        if (count !== null && step === 2) {
          setStepDirection(1)
          setStep(earlySubmission ? 4 : 3)
        }
      })
    }
    function resumeAfterClosing() {
      if (tiktokConsentTab.current?.closed) resume()
    }
    if (channel) channel.onmessage = event => {
      if (event.data?.accountId === accountId) resume()
    }
    window.addEventListener('focus', resumeAfterClosing)
    return () => {
      channel?.close()
      window.removeEventListener('focus', resumeAfterClosing)
    }
  }, [open, automaticTikTok, verification?.reconnect, accountId, refreshDashboard, verifyTikTok, step, earlySubmission])

  async function connectTikTok() {
    const tab = window.open('about:blank', '_blank')
    if (!tab) return toast.error('Your browser blocked the TikTok window. You can continue without it.')
    setConnectingTikTok(true)
    tab.opener = null
    tiktokConsentTab.current = tab
    try {
      const { url } = await apiPost<{ url: string }>('/api/creator/oauth/tiktok/start', { destination: 'submission', postUrl, socialAccountId: accountId || null })
      tab.location.replace(url)
    } catch (error) {
      tab.close()
      tiktokConsentTab.current = null
      toast.error(error instanceof ApiClientError ? error.message : 'Could not connect TikTok')
    } finally {
      setConnectingTikTok(false)
    }
  }

  function continueWithoutTikTok() {
    tiktokConsentTab.current = null
    setManualVerificationKey(verificationKey)
    if (step === 2) changeStep(earlySubmission ? 4 : 3)
  }

  const tiktokStatus = automaticTikTok && <div className="space-y-2 rounded-xl bg-zinc-100 p-3 text-sm" aria-live="polite">
    {verification?.views != null ? <p><strong>{verification.views.toLocaleString('en-US')} views</strong> verified by TikTok</p>
      : <p>{verification?.error ?? 'Mogging checks the view count directly with TikTok.'}</p>}
    {verification?.reconnect ? <Button type="button" variant="outline" disabled={connectingTikTok || checkingTikTok} onClick={() => void connectTikTok()}>{connectingTikTok ? 'Opening TikTok…' : 'Connect TikTok'}</Button> : null}
    {verification?.error ? <Button type="button" variant="ghost" onClick={continueWithoutTikTok}>{earlySubmission ? 'Continue without TikTok' : 'Use recording instead'}</Button> : null}
    {step === 3 && verification?.views == null ? <Button type="button" variant="outline" disabled={checkingTikTok} onClick={() => void verifyTikTok()}>{checkingTikTok ? 'Checking…' : 'Check again'}</Button> : null}
  </div>

  async function next(event: FormEvent) {

    event.preventDefault()
    if (
      step === 1 &&
      (!sprint || campaignBudgetState(sprint).locked || !activeSprints.some((item) => item.id === sprint.id))
    )
      return toast.error('Choose an active campaign with available budget')
    if (step === 2) {

      const parsed = creatorPostUrlSchema.safeParse(postUrl)
      if (!parsed.success) return toast.error(parsed.error.issues[0].message)
      if (
        !platform || !sprint?.terms.platforms.includes(platform)
      )
        return toast.error('The post link must match an accepted platform')
      const account = publishingAccount
      if (detected.handle && !account)
        return toast.error(`Connect @${detected.handle} in Accounts before submitting`)
      if (accountRequired && !account)
        return toast.error('Choose the publishing account')
      if (account && account.platform !== platform)
        return toast.error('The account must match the post platform')
      if (platform === 'tiktok') {
        const handle = publishingTikTokHandle(parsed.data)
        if (handle && account?.handle && account.handle.toLowerCase() !== handle) return toast.error('Choose the TikTok account that published this post')
      }
      if (automaticTikTok && await verifyTikTok() === null) return
    }
    if (step === 3 && automaticTikTok && verification?.views == null) {
      await verifyTikTok()
      return
    }
    if (step === 3 && sprint && !existingSubmission && sprintPayoutCents(sprint.terms, Number(views), Number(audience)) > campaignBudgetState(sprint).availableCents) return toast.error('Your expected payout exceeds the available campaign budget. Pending requests reserve funds.')
    if (step === 3 && !checkMinimumViews()) return
    if (step === 3 && (!recording || !physicalConfirmed || !views || !audience))
      return toast.error(
        'Add your recording and analytics, and confirm it was filmed with a second device',
      )
    changeStep(step === 2 && earlySubmission ? 4 : step + 1)
  }
  const playSuccess = useQuietCue(successCue)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!checkMinimumViews() || busy) return
    if (sprint && !existingSubmission && (campaignBudgetState(sprint).locked || sprintPayoutCents(sprint.terms, Number(views), Number(audience)) > campaignBudgetState(sprint).availableCents)) return toast.error('Not enough campaign budget remains for this request. Refresh the campaign to see availability.')
    if (
      !earlySubmission && (!recording || !physicalConfirmed || !views || !audience)
      || (!analyticsRequest && (!sprint || !format || confirmed.length !== checklist.length))
    )
      return
    if (previewOnly) {
      toast.success('Preview complete. No video was submitted.')
      await onSubmitted()
      onOpenChange(false)
      return
    }
    const contentType = recording ? creatorVideoContentType(recording) : null
    if (!earlySubmission && !contentType) return toast.error('Choose a supported recording')
    setBusy(true)
    try {
      let evidence = {}
      if (!earlySubmission && recording && contentType) {
        const intent = await apiPost<{
          key: string
          publicUrl: string
          uploadUrl: string
          method: 'PUT' | 'POST'
        }>('/api/creator/submission-analytics-upload-intent', {
          contentType,
          sizeBytes: recording.size,
        })
        await uploadAnalyticsRecording(
          intent,
          recording,
          contentType,
          setProgress,
        )
        evidence = { analyticsVideoUrl: intent.publicUrl, analyticsPhysicalRecordingConfirmed: true, analyticsStorageKey: intent.key, analyticsContentType: contentType, analyticsSizeBytes: recording.size, ...(automaticTikTok ? {} : { viewCountThreshold: Number(views) }), usAudiencePercent: Number(audience) }
      }
      await apiPost(existingSubmission ? `/api/creator/submissions/${encodeURIComponent(existingSubmission.id)}/rereview` : '/api/creator/submissions', {
        sprintId,
        formatId,
        requirementsConfirmed: true,
        socialAccountId: accountId || null,
        postUrl,
        ...(!existingSubmission && platform === 'tiktok' ? { tiktokAnchorLinked } : {}),
        ...(earlySubmission ? { earlySubmission: true, verifyTikTokViews: automaticTikTok } : evidence),
        ...(analyticsRequest ? { analyticsVideoRequestId: analyticsRequest.id } : {}),
      })
      playSuccess()
      toast.success(existingSubmission ? 'Updated analytics submitted for review' : 'Video submitted for review')
      await onSubmitted()
      onOpenChange(false)
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.status === 409) void refreshCampaigns()
        if (automaticTikTok && [412, 422, 503].includes(error.status)) {
          setTikTokVerification({ key: verificationKey, error: error.message, reconnect: error.status === 412 })
          changeStep(earlySubmission ? 2 : 3)
        }
      }
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Could not submit video',
      )
    } finally {
      setBusy(false)
    }
  }
  const postingStep = afterDownload && step === 1 && !existingSubmission
  return (
    <>
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy) {
          if (!value) setRejectedViews(null)
          onOpenChange(value)
        }
      }}
    >
      <DialogContent className="creator-dialog creator-submission-dialog flex gap-0 max-h-[92dvh] w-[calc(100%-2rem)] max-w-3xl flex-col overflow-hidden p-0">
        <DialogHeader className="creator-dialog-header shrink-0 border-b border-zinc-100 px-5 py-5 text-left sm:px-7">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
            {analyticsRequest ? 'Requested update' : existingSubmission ? 'Update analytics' : 'Submit a post'}
          </p>
          <DialogTitle ref={headingRef} tabIndex={-1} className="creator-dialog-title pr-7 text-xl outline-none">{analyticsRequest ? 'Upload new analytics video' : postingStep ? 'Post it, then submit' : titles[step - 1]}</DialogTitle>
          <DialogDescription>{analyticsRequest ? 'Show the requested details for the same post and send the recording back for review.' : existingSubmission ? automaticTikTok ? 'Mogging checks your views with TikTok. Upload a fresh analytics recording so we can review your audience.' : CREATOR_REREVIEW_GUIDANCE : postingStep ? 'Publish your downloaded video, then follow the campaign’s submission requirements.' : earlySubmission ? 'Submit immediately after upload. Add fresh analytics at each view milestone.' : step === 1 ? 'Choose an active campaign below. Follow the selected campaign’s publishing and analytics requirements.' : descriptions[step - 1]}</DialogDescription>
        </DialogHeader>
        {!analyticsRequest && (!data || !campaigns) ? (
          <div className="min-h-48 p-8 text-center">
            {sprintError || dashboardError ? (
              <p role="alert">
                Could not load submission settings. Close and try again.
              </p>
            ) : (
              <Loader2 className="mx-auto animate-spin" />
            )}
          </div>
        ) : (
          <form
            onSubmit={analyticsRequest || step === 4 ? submit : next}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div ref={contentRef} className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-7">
              <AnimatedDialogPanel contentKey={step} motionStyle="swish" direction={stepDirection} contentClassName="grid gap-4">
                  {analyticsRequest ? <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                    <p className="font-semibold">What the review team requested</p>
                    <p className="mt-1 whitespace-pre-wrap break-words">{analyticsRequest.description}</p>
                  </div> : <CampaignAnchorLink />}
                  {earlySubmission ? <ImmediateSubmissionNotice /> : null}
                  {sprint && step !== 1 ? <CampaignSubmissionBudget sprint={sprint} /> : null}
                  {step === 1 ? (
                    <>
                      {campaignVersionGroups(activeSprints).map((versions) => {
                        const item = versions.find(version => version.id === sprintId) || versions[0]
                        const isLaunch = Boolean(launchCampaign(item.terms))
                        const budgetCents = item.budgetCents + (isLaunch ? item.terms.bonusBudgetCents ?? 0 : 0)
                        const usedCents = campaignBudgetState(item).allocatedCents + (isLaunch ? item.bonusUsedCents ?? 0 : 0)
                        return (
                        <div key={versions[0].id} className="grid gap-3">
                        <CampaignVersionToggle campaigns={versions} selectedId={item.id} onChange={id => { setSprintId(id); setConfirmed([]); setAccountId('') }} />
                        <CampaignSubmissionBudget sprint={item} />
                        <button
                          type="button"
                          disabled={campaignBudgetState(item).locked}
                          onClick={() => {
                            setSprintId(item.id)
                            setConfirmed([])
                            setAccountId('')
                          }}
                          className={cn(
                            'rounded-2xl border p-4 text-left disabled:cursor-not-allowed disabled:opacity-60',
                            sprintId === item.id
                              ? 'creator-choice-selected'
                              : 'border-zinc-200',
                          )}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <strong className="text-sm">{item.name}</strong>
                            {sprintId === item.id ? (
                              <Check className="size-4 text-zinc-950" />
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs text-zinc-500">
                            {sprintMoney(Math.max(0, budgetCents - usedCents))}{' '}
                            remaining · {sprintMoney(budgetCents)} total
                            budget
                          </p>
                          <p className="mt-3 text-sm text-zinc-500">
                            {item.description}
                          </p>
                        </button>
                        </div>
                        )
                      })}
                      {!activeSprints.length ? (
                        <p className="py-8 text-center text-sm text-zinc-500">
                          No active campaigns with available budget. Check back
                          for new campaigns.
                        </p>
                      ) : null}
                      {sprint ? (
                        <Disclosure className="rounded-xl bg-[#f5f6f7] p-4">
                          <DisclosureSummary className="cursor-pointer text-sm font-semibold">
                            Rates & campaign rules
                          </DisclosureSummary><AccordionContent>
                          <p className="mt-3 text-xs text-zinc-500">
                            {campaignRegionRates(sprint.terms)}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-4">
                            {sprint.terms.milestones.map((rate) => (
                              <div key={rate.views} className="text-sm">
                                <strong>{sprintMoney(rate.amountCents)}</strong>
                                <p className="text-xs text-zinc-500">
                                  {sprintViews(rate.views)} views
                                </p>
                              </div>
                            ))}
                          </div>
                          <ul className="mt-4 list-inside list-disc space-y-2 text-sm text-zinc-500">
                            {[...campaignAnalyticsRecordingRules(sprint.terms), ...creatorSubmissionRules(sprint.terms.rules)].map((rule) => (
                              <li key={rule}>{rule === CAMPAIGN_BIO_LINK_REQUIREMENT ? <CreatorReferralBioGuidance newTab /> : rule}</li>
                            ))}
                          </ul>
                        </AccordionContent></Disclosure>
                      ) : null}
                    </>
                  ) : null}
                  {step === 2 ? (
                    <>
                      <div className="flex items-center justify-between gap-4 pb-1">
                        <div><p className="text-xs text-zinc-500">Selected campaign</p><p className="mt-1 text-sm font-semibold">{sprint?.name}</p></div>
                        <button type="button" onClick={() => changeStep(1)} className="min-h-11 text-xs font-medium text-zinc-500 underline underline-offset-4">Change</button>
                      </div>
                      <PublishedPostPlayer postUrl={postUrl} />
                      <div className="grid gap-2">
                      <Field label="Video URL">
                        <input
                          className={fieldClass}
                          type="url"
                          value={postUrl}
                          onChange={event => {
                            if (event.target.value.trim() !== postUrl.trim()) setTikTokAnchorLinked(false)
                            setPostUrl(event.target.value)
                            setAccountId('')
                            setConfirmed([])
                          }}
                          placeholder={sprint?.terms.platforms.includes('youtube') ? 'Paste your TikTok, Instagram or YouTube link' : 'Paste your TikTok or Instagram link'}
                          required
                        />
                      </Field>
                      {((detected.handle && !publishingAccount && !unlabelledAccounts.length) || (platform && platform !== 'youtube' && !detected.candidates.length)) ? <div aria-live="polite">
                        {detected.handle && !publishingAccount ? <p className="text-xs leading-5 text-amber-700">This post is from @{detected.handle}. <Link href="/creator/accounts" className="font-semibold underline">Connect this account</Link> before submitting.</p> : platform && !detected.candidates.length ? <p className="text-xs text-amber-700"><Link href="/creator/accounts" className="underline">Connect a {platform} account</Link> before submitting.</p> : null}
                      </div> : null}
                      {(!detected.handle && detected.candidates.length > 1) || (!detected.account && unlabelledAccounts.length > 1) ? <div className="mt-4"><Field label="Published from" hint="This link doesn’t include a username. Choose the posting account."><select className={fieldClass} value={accountId} onChange={event => { setAccountId(event.target.value); setConfirmed([]) }} required={accountRequired}><option value="">Choose account</option>{detected.candidates.map(item => <option key={item.id} value={item.id}>{creatorAccountLabel(item)}</option>)}</select></Field></div> : null}
                      {tiktokStatus}
                      {platform && !sprint?.terms.platforms.includes(platform) ? <p role="alert" className="mt-3 text-xs text-red-600">This campaign does not accept {platform} posts.</p> : null}
                    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 px-1 text-sm text-zinc-600">
                      <span className="relative grid size-[18px] shrink-0 place-items-center">
                        <input type="checkbox" checked={usedRefCode} onChange={event => setUsedRefCode(event.target.checked)} className="peer size-[18px] appearance-none rounded-[5px] border border-zinc-300 bg-white checked:border-black checked:bg-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2" />
                        <Check aria-hidden="true" className="pointer-events-none absolute size-3 text-white opacity-0 peer-checked:opacity-100" strokeWidth={2.5} />
                      </span>
                      <span>Did you use a ref code <span className="text-zinc-400">(optional)</span></span>
                    </label>
                      </div>
                      {platform === 'tiktok' ? (
                        <TikTokAnchorPriorityCheckbox checked={tiktokAnchorLinked} onChange={setTikTokAnchorLinked} />
                      ) : null}
                      {anchorAvailable && publishingAccount ? (
                        <div className="rounded-xl bg-zinc-100 p-4 text-sm leading-6">
                          <strong>TikTok app anchor · Required</strong>
                          <p className="mt-1 text-zinc-600">Publish through the required Mogging anchor link above. TikTok reviews videos before publishing; we approve videos within 24 hours after TikTok’s review.</p>
                          <button type="button" onClick={() => setAnchorSetupOpen(true)} className="mt-2 min-h-11 font-medium text-zinc-950 underline underline-offset-4">View anchor setup →</button>
                        </div>
                      ) : null}

                    </>
                  ) : null}
                  {step === 3 ? (
                    <>
                      <aside role="note" className="creator-info-bubble">
                        <Info aria-hidden="true" className="size-8 shrink-0" fill="white" stroke="#202123" strokeWidth={1.7} />
                        <div className="min-w-0">
                          <p><strong>Film your analytics with a second device.</strong> Show your handle, post, views, traffic sources and all audience locations in one unedited take. No screenshots or screen recordings.</p>
                          {isTikTok ? (
                            <ul className="mt-2 list-disc space-y-2 pl-4">
                              {TIKTOK_ANALYTICS_RECORDING_RULES.map(rule => <li key={rule}>{rule}</li>)}
                            </ul>
                          ) : null}
                        </div>
                      </aside>
                      <div className="grid items-start gap-4 sm:grid-cols-2">
                        {automaticTikTok ? tiktokStatus : <Field label={<span className="flex items-center justify-between gap-2"><span className="inline-flex items-center gap-2"><Eye aria-hidden="true" className="size-4 shrink-0" />Views shown in recording</span><span title="Use the total views visible in your analytics recording"><Info aria-hidden="true" className="size-3.5 shrink-0 text-zinc-400" /></span></span>}>
                          <input
                            className={fieldClass}
                            type="number"
                            min="0"
                            max="2000000000"
                            step="1"
                            value={views}
                            onChange={(e) => setViews(e.target.value)}
                            required
                          />
                          {!analyticsRequest ? <p className="mt-1 text-xs text-zinc-500">
                            {sprint?.terms.retainer ? `Retainer: $${(sprint.terms.retainer.amountCents / 100).toFixed(2)} per approved video with at least ${sprint.terms.minimumTier1Percent}% Tier 1 audience. No minimum views.` : <>Submit as soon as you reach {minimumViews.toLocaleString('en-US')} views. Request rereview at each new milestone.</>}
                          </p> : null}
                        </Field>}
                        <div className="creator-field-label">
                          <div className="flex items-center justify-between gap-2">
                            <label htmlFor="submission-tier-one-audience" className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#3a3a3c]"><Users aria-hidden="true" className="size-4 shrink-0" />Combined Tier 1 audience (%)</label>
                            <CampaignRegionHelp monochrome />
                          </div>
                          <input
                            id="submission-tier-one-audience"
                            className={fieldClass}
                            type="number"
                            min="0"
                            max="100"
                            step="0.1"
                            value={audience}
                            onChange={(e) => setAudience(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                      <input
                        ref={fileRef}
                        className="sr-only"
                        type="file"
                        accept={CREATOR_VIDEO_ACCEPT}
                        aria-label="Analytics recording"
                        onChange={(e) => {
                          const file = e.target.files?.[0]
                          e.target.value = ''
                          if (!file) return
                          if (
                            !file.size ||
                            !creatorVideoContentType(file) ||
                            file.size > MAX_CREATOR_ANALYTICS_VIDEO_BYTES
                          )
                            return toast.error(
                              'Choose a supported, non-empty recording up to 250 MB',
                            )
                          setRecording(file)
                          setPhysicalConfirmed(false)
                          setConfirmed([])
                        }}
                      />
                      {recording ? <AnalyticsRecordingPreview file={recording} onChoose={() => fileRef.current?.click()} /> : <button type="button" onClick={() => fileRef.current?.click()} className="flex min-h-28 items-center justify-center gap-3 rounded-2xl border border-dashed border-zinc-300 bg-white p-4 text-sm">
                        <UploadCloud className="size-5 shrink-0 text-zinc-950" />
                        <span>Choose recording<span className="mt-1 block text-xs text-zinc-400">MP4, MOV, M4V, WebM · up to 250 MB</span></span>
                      </button>}
                      <label className="flex items-start gap-3 text-sm text-zinc-600">
                        <input
                          type="checkbox"
                          checked={physicalConfirmed}
                          onChange={(e) =>
                            setPhysicalConfirmed(e.target.checked)
                          }
                          className="mt-1 size-4 shrink-0 accent-black"
                        />
                        This unedited physical recording was filmed with a
                        second device and shows this post’s analytics and
                        audience locations.
                      </label>
                      {sprint && views && audience ? (
                        <p className="text-sm text-zinc-500">
                          Estimated earnings:{' '}
                          <strong className="text-zinc-900">
                            {sprintMoney(
                              sprintPayoutCents(
                                sprint.terms,
                                Number(views),
                                Number(audience),
                              ),
                            )}
                          </strong>{' '}
                          · subject to review and remaining budget
                        </p>
                      ) : null}
                    </>
                  ) : null}
                  {step === 4 ? (
                    <>
                      <dl className="grid gap-3 rounded-2xl bg-[#f5f6f7] p-4 text-sm">
                        {[
                          ['Campaign', sprint?.name],
                          ['Platform', platform],
                          ['Video', postUrl],
                          ...(usedRefCode ? [['Ref code', 'Used']] : []),
                        ].map(([name, value]) => (
                          <div
                            className="flex items-start justify-between gap-4"
                            key={name}
                          >
                            <dt className="shrink-0 text-zinc-500">{name}</dt>
                            <dd className="break-all text-right">{name === 'Platform' && platform ? <span className="inline-flex items-center gap-2"><span>{creatorPostPlatformLabels[platform]}</span><span className="grid size-6 shrink-0 place-items-center rounded-full bg-white"><SocialPlatformLogo platform={platform} className="size-3.5" /></span></span> : value}</dd>
                          </div>
                        ))}
                      </dl>
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Creator-guide requirements</p>
                        {canCheckAll ? <button type="button" disabled={!checklist.length || confirmed.length === checklist.length} onClick={() => setConfirmed(checklist.map((_, i) => String(i)))} className="min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold text-zinc-950 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black disabled:cursor-default disabled:text-zinc-400 disabled:hover:bg-transparent">Check all</button> : null}
                      </div>
                      {checklist.map((rule, i) => (
                        <div key={i} className="text-sm leading-6 text-zinc-600">
                          <label className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              className="mt-1 size-4 shrink-0 accent-black"
                              checked={confirmed.includes(String(i))}
                              onChange={(e) =>
                                setConfirmed((current) =>
                                  e.target.checked
                                    ? [...current, String(i)]
                                    : current.filter(
                                        (item) => item !== String(i),
                                      ),
                                )
                              }
                            />
                            <span>{rule}{(rule === ANCHOR_REQUIREMENT || rule === ANCHOR_GRACE_ACKNOWLEDGEMENT) ? <> <a href={TIKTOK_ANCHOR_URL} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">Open anchor link ↗</a></> : null}</span>
                          </label>
                          {rule === CAMPAIGN_BIO_LINK_REQUIREMENT || rule === BIO_LINK_GRACE_ACKNOWLEDGEMENT ? <div className="pl-7"><CreatorReferralBioLink newTab /></div> : null}
                        </div>
                      ))}
                      <p className="text-xs text-zinc-500">
                        Your campaign terms are saved with this submission.
                        Reviewed earnings appear in Money.
                      </p>
                    </>
                  ) : null}
              </AnimatedDialogPanel>
            </div>
            <div className="flex shrink-0 flex-col gap-3 border-t border-zinc-100 p-4 sm:px-7">
              <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  step === (existingSubmission ? 3 : 1)
                    ? onOpenChange(false)
                    : changeStep(step === 4 && earlySubmission ? 2 : step - 1)
                }
              >
                {step === (existingSubmission ? 3 : 1) ? (
                  'Cancel'
                ) : (
                  <>
                    <ChevronLeft className="size-4" />
                    Back
                  </>
                )}
              </Button>
              <Button
                disabled={
                  busy || checkingTikTok ||
                  (Boolean(analyticsRequest) && (!recording || !physicalConfirmed)) ||
                  (step === 1 && (!sprint || !format || budgetRequestBlocked)) ||
                  (step === 4 && (confirmed.length !== checklist.length || budgetRequestBlocked))
                }
              >
                {busy ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Uploading {progress}%
                  </>
                ) : analyticsRequest || step === 4 ? (
                  existingSubmission ? 'Submit for review' : 'Submit post'
                ) : (
                  'Continue'
                )}
              </Button>
              </div>
              {!analyticsRequest ? <ol aria-label={`Submission progress: step ${visibleStep} of ${stepLabels.length}`} className="flex h-3 items-center justify-center gap-1.5">
                {stepLabels.map((label, index) => <li key={label} aria-current={index + 1 === visibleStep ? 'step' : undefined} className="flex items-center">
                  <span aria-hidden="true" className={cn('block h-1.5 rounded-full transition-[width,background-color] duration-200 ease-out motion-reduce:transition-none', index + 1 === visibleStep ? 'w-5 bg-black' : index + 1 < visibleStep ? 'w-1.5 bg-black/40' : 'w-1.5 bg-zinc-200')} />
                  <span className="sr-only">{label}{index + 1 < visibleStep ? ', complete' : index + 1 === visibleStep ? ', current step' : ''}</span>
                </li>)}
              </ol> : null}
            </div>
          </form>
        )}
      </DialogContent>
      <MinimumViewsDialog
        views={rejectedViews}
        minimumViews={minimumViews}
        onClose={() => setRejectedViews(null)}
      />
    </Dialog>
    {publishingAccount && anchorAvailable && anchorSetupOpen ? <TikTokAccountDialog key={publishingAccount.id} account={publishingAccount} mode="anchor" open onOpenChange={setAnchorSetupOpen} onSaved={() => refreshDashboard()} /> : null}
    </>
  )
}

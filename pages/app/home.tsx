import { restoreWebJourney } from '@/lib/analytics/web-journey'
import { flushWebAnalytics, trackWebEvent } from '@/lib/analytics/client'
import { takeStripeAttempt, readStripeAttempt, clearStripeAttempt, stripeAttemptProperties, rememberStripeAttempt } from '@/lib/client/stripe-attempt'
import { ScoreDistribution } from '@/components/analysis/score-distribution'
import { pslToOverallScore } from '@/lib/analysis/score-scale'
import { MobileScoreGauge } from '@/components/members/mobile-score-gauge'
import sampleEntries from '@/lib/analysis-v2/sample-entries.json'
import type { GetServerSideProps } from 'next'
import Head from 'next/head'
import Link from 'next/link'
import { useRouter } from 'next/router'
import dynamic from 'next/dynamic'
import { LoginDialog } from '@/components/app/login-dialog'
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react'
import { useSession } from 'next-auth/react'
import useSWR, { preload, unstable_serialize, useSWRConfig } from 'swr'
import { SkeletonBox } from 'skullet/react'
import { toast } from 'sonner'
import { ScanCreditSheet, scanBalanceKey, type ScanAccess } from '@/components/members/scan-credit-sheet'
import useSWRInfinite from 'swr/infinite'
import { AnimatePresence, LayoutGroup, MotionConfig, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useIsPresent, type MotionStyle } from 'motion/react'
import { MoggingIcon } from '@/components/ui/mogging-icon'
import { TextMorph } from 'torph/react'
import { ScanPwaHead } from '@/components/app/scan-pwa-head'
import { DesktopMemberPreview, sampleMemberProfile, sampleMemberEvaluations } from '@/components/landing/desktop-member-preview'
import { usePhoneLayout } from '@/hooks/use-phone-layout'
import { isPhoneUserAgent } from '@/lib/analysis/phone-layout'
import { RetentionActions } from '@/components/members/retention-actions'
import ProtocolPage from '@/components/members/protocol'
import ProgressPage from '@/components/members/progress'
import { ProgressPortrait } from '@/components/members/progress-portrait'
import { ProgressGateBackdrop } from '@/components/members/progress-gate-backdrop'
import { apiGet, apiPost, ApiClientError } from '@/lib/api/client'
import { getAuthSession } from '@/lib/auth/session'
import { getMemberProfile, getMemberFeature, type MemberProfile } from '@/lib/users/member-pages'
import { MemberAccountMenu, type AccountPanel } from '@/components/members/member-account-menu'
import { DesktopEvaluations } from '@/components/members/desktop-evaluations'
import { ensureAnalysisWebInstallId } from '@/lib/client/analysis-install'
import { MemberLeaderboard } from '@/components/members/member-leaderboard'

import { FeatureInstrument } from '@/components/members/feature-instrument'
import { ReportHistoryPortrait } from '@/components/members/report-history-portrait'
import { featureMeasurements, formatFeatureMeasurement, readFeatureMeasurements } from '@/lib/analysis-v2/feature-history'
import type { SkinAgeComparison } from '@/lib/analysis-v2/skin-age-cohort'
import sampleLandmarks from '@/components/analysis/scan-welcome-landmarks.json'

const ScanCourses = dynamic(() => import('@/components/members/scan-courses'))

const tabs = [
  { id: 'courses', title: 'Courses', icon: 'courses' },
  { id: 'protocol', title: 'Protocol', icon: 'protocol' },
  { id: 'evaluation', title: 'Evaluation', icon: 'evaluation' },
  { id: 'progress', title: 'Progress', icon: 'progress' },
  { id: 'leaderboard', title: 'Leaderboard', icon: 'leaderboard' },
] as const
type Tab = typeof tabs[number]['id']
type MemberTabData = Pick<Props, 'hasBasic' | 'protocol' | 'progress'>
type FeatureKey = readonly [path: string, userId: string]
const featureForTab = (tab: Tab) => tab === 'protocol' ? 'protocol' : tab === 'progress' || tab === 'evaluation' ? 'progress' : null
const featureKey = (userId: string): FeatureKey => ['/api/user/member-feature', userId]
const loadFeature = ([path]: FeatureKey) => apiGet<MemberTabData>(path)
const desktopSlide = { duration: .28, ease: [.25, .72, .3, 1] as const }
const desktopPanel = {
  enter: (direction: number) => ({ x: direction * 64, opacity: direction === 0 ? 1 : 0 }),
  visible: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: -direction * 64, opacity: 0 }),
}
const mobilePanel = {
  enter: (direction: number) => ({ opacity: 0, x: direction * 18 }),
  visible: { opacity: 1, x: 0 },
  exit: (direction: number) => ({ opacity: 0, x: -direction * 12 }),
}

function MemberTabPanel(props: ComponentProps<typeof motion.div>) {
  const present = useIsPresent()
  return <motion.div {...props} inert={!present || undefined} aria-hidden={!present || undefined} />
}
type Props = {
  tab: Tab; preview: boolean; userId: string; signedIn: boolean; now: number; phoneEntry: boolean; previewPhone?: boolean; previewLockedProgress?: boolean;
  profile?: MemberProfile; hasBasic?: boolean; protocol?: ComponentProps<typeof ProtocolPage>; progress?: ComponentProps<typeof ProgressPage>;
}

export const getServerSideProps: GetServerSideProps<Props> = async (context) => {
  const { req, res, query } = context
  res.setHeader('Cache-Control', 'private, no-store')
  const tab = tabs.find(item => item.id === query.tab)?.id ?? 'evaluation'
  const preview = process.env.NODE_ENV === 'development' && query.preview === '1'
  const session = preview ? null : await getAuthSession(req, res)
  const userId = session?.user?.id ?? ''
  const phoneEntry = isPhoneUserAgent(req.headers['user-agent'] ?? '', req.headers['sec-ch-ua-mobile']?.toString())
  const props: Props = { tab, preview, userId, signedIn: Boolean(userId), now: Date.now(), phoneEntry }
  if (preview && query.device === 'phone') props.previewPhone = true
  if (preview && tab === 'progress' && query.locked === '1') props.previewLockedProgress = true
  if (userId) {
    const memberTab = featureForTab(tab)
    const [profile, member] = await Promise.all([
      getMemberProfile(userId),
      memberTab ? getMemberFeature(userId, phoneEntry ? memberTab : 'all') : null,
    ])
    props.profile = profile
    if (member) {
      props.hasBasic = member.subscription.tier === 'basic'
      if (member.progress) props.progress = member.progress
      if (member.protocol) props.protocol = member.protocol
    }
  }
  return { props }
}

export default function ScanHome({ tab: serverTab, preview, userId, signedIn, now, phoneEntry, previewPhone, previewLockedProgress, profile, progress: serverProgress, protocol: serverProtocol, hasBasic: serverBasic }: Props) {
  const router = useRouter()
  const { status, data: session } = useSession()
  const tab = tabs.find(item => item.id === router.query.tab)?.id ?? serverTab
  const phone = usePhoneLayout(phoneEntry)
  const desktop = !previewPhone && !phone
  const courseNav = desktop && tab === 'courses'
  const reduce = useReducedMotion()
  const navTarget = useMotionValue(0)
  const navSpring = useSpring(navTarget, { stiffness: 360, damping: 38, mass: 1 })
  const navShift = useMotionTemplate`${reduce ? navTarget : navSpring}px`
  const lastCourseScroll = useRef(0)
  const topbar = useRef<HTMLElement>(null)
  useEffect(() => {
    lastCourseScroll.current = 0
    navTarget.jump(0)
    navSpring.jump(0)
  }, [courseNav, navSpring, navTarget])
  const { mutate, cache } = useSWRConfig()
  const [creditOpen, setCreditOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [confirmationError, setConfirmationError] = useState<string | null>(null)
  const [upgradeError, setUpgradeError] = useState<string | null>(null)
  const [startingUpgrade, setStartingUpgrade] = useState(false)
  const upgradeLock = useRef(false)
  const [signInRequired, setSignInRequired] = useState(false)
  const attemptedCheckout = useRef<string | null>(null)
  const [loginOpen, setLoginOpen] = useState(false)
  const [accountPanel, setAccountPanel] = useState<AccountPanel | null>(null)
  const reminder = typeof router.query.reminder === 'string' && /^[a-f0-9-]{36}$/.test(router.query.reminder)
    ? router.query.reminder : null
  useEffect(() => {
    if (!userId || !reminder) return
    const key = 'mogging:reminder-open:' + reminder
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch { /* The link still works with storage disabled. */ }
    trackWebEvent('push_opened', { push_id: reminder, destination: tab, delivery: 'email' })
  }, [reminder, tab, userId])
  const href = (id: Tab) => `/app/home?tab=${id}${preview ? '&preview=1' : ''}${previewPhone ? '&device=phone' : ''}${previewLockedProgress ? '&locked=1' : ''}`
  const current = tabs.findIndex(item => item.id === tab)
  const previousTab = useRef(current)
  const direction = Math.sign(current - previousTab.current)
  useEffect(() => { previousTab.current = current }, [current])
  const accountReady = signedIn && status !== 'unauthenticated' && !signInRequired
    && (status !== 'authenticated' || session?.user?.id === userId)
  const initialFeature = featureForTab(serverTab)
  const currentFeature = featureForTab(tab)
  const serverData = initialFeature && (!phoneEntry || initialFeature === currentFeature)
    ? { progress: serverProgress, protocol: serverProtocol, hasBasic: serverBasic }
    : undefined
  const key = accountReady && !preview && currentFeature && (desktop && !phoneEntry || !serverData)
    ? featureKey(userId) : null
  const feature = useSWR(key, loadFeature, {
    fallbackData: !phoneEntry ? serverData : undefined,
    revalidateIfStale: false,
    revalidateOnFocus: true,
    focusThrottleInterval: 60_000,
  })
  const { progress, protocol, hasBasic } = feature.data ?? serverData ?? {}
  const featurePending = Boolean(key && !feature.data && !serverData)
  function warmTab(id: Tab) {
    if (!desktop || !accountReady || preview || !featureForTab(id) || initialFeature && !phoneEntry) return
    const target = featureKey(userId)
    if (cache.get(unstable_serialize(target))?.data === undefined) {
      void preload(target, loadFeature).catch(() => { /* The destination owns retry and error state. */ })
    }
  }
  const membershipReturn = router.query.membership_checkout === 'success' && typeof router.query.session_id === 'string'
  const sessionId = (membershipReturn || router.query.scan_checkout === 'success') && typeof router.query.session_id === 'string'
    ? router.query.session_id : null
  const checkoutSurface = membershipReturn ? 'scan_app_membership' : 'scan_app_credits'
  const returnPath = `/app/home?tab=${tab}`
  useEffect(() => { if (!preview) trackWebEvent('screen_viewed', { screen: `web_app_${tab}`, tab, surface: 'scan_app' }) }, [preview, tab])

  const requestSignIn = useCallback(() => {
    setCreditOpen(false)
    setSignInRequired(true)
    setLoginOpen(true)
  }, [])

  const confirmPurchase = useCallback(async (id: string) => {
    if (!membershipReturn) setCreditOpen(true)
    setConfirming(true)
    setConfirmationError(null)
    try {
      const confirmed = await apiPost<ScanAccess>('/api/payments/confirm', { sessionId: id })
      if (membershipReturn && !confirmed.entitlements.subscription?.active) throw new Error('Pro access is still being confirmed.')
      const purchase = readStripeAttempt(checkoutSurface, id)
      const flowId = confirmed.analytics?.flow_id || purchase?.flow_id
      if (flowId) restoreWebJourney(flowId)
      trackWebEvent('purchase_activated', { surface: checkoutSurface, provider: 'stripe', ...stripeAttemptProperties(purchase), ...confirmed.analytics })
      await mutate(scanBalanceKey(userId), confirmed, { revalidate: false })
      if (membershipReturn) {
        await mutate(featureKey(userId), undefined, { revalidate: false })
      }
      await router.replace(returnPath, undefined, { shallow: !membershipReturn, scroll: false })
      clearStripeAttempt(checkoutSurface)
      toast.success(membershipReturn ? 'Mogging Pro is ready.' : 'Your scan balance is ready.')
    } catch (caught) {
      trackWebEvent('purchase_activation_failed', { surface: checkoutSurface, provider: 'stripe', ...stripeAttemptProperties(readStripeAttempt(checkoutSurface, id)), purchase_stage: 'checkout_return', reason_code: caught instanceof ApiClientError ? caught.code : 'request_failed' })
      if (caught instanceof ApiClientError && (caught.status === 401 || caught.status === 403)) requestSignIn()
      else setConfirmationError(membershipReturn ? 'Couldn’t confirm Pro access yet.' : 'Couldn’t confirm your purchase yet.')
    } finally {
      setConfirming(false)
    }
  }, [checkoutSurface, membershipReturn, mutate, requestSignIn, returnPath, router, userId])

  useEffect(() => {
    if (!router.isReady || !accountReady || preview) return
    if (sessionId && attemptedCheckout.current !== sessionId) {
      attemptedCheckout.current = sessionId
      void confirmPurchase(sessionId)
    } else if (router.query.scan_checkout === 'cancelled' || router.query.membership_checkout === 'cancelled') {
      const cancelledUpgrade = router.query.membership_checkout === 'cancelled'
      const surface = cancelledUpgrade ? 'scan_app_membership' : 'scan_app_credits'
      const purchase = takeStripeAttempt(surface)
      if (purchase) trackWebEvent('purchase_cancelled', { surface, provider: 'stripe', reason_code: 'checkout_return', ...stripeAttemptProperties(purchase) })
      if (!cancelledUpgrade) setCreditOpen(true)
      void router.replace(returnPath, undefined, { shallow: true, scroll: false })
    }
  }, [accountReady, confirmPurchase, preview, returnPath, router, sessionId])

  useEffect(() => {
    if (status === 'authenticated' && (!signedIn || session?.user?.id !== userId)) {
      void router.replace(router.asPath, undefined, { scroll: false })
    }
  }, [router, session?.user?.id, signedIn, status, userId])

  const openCredits = () => {
    if (!preview) trackWebEvent('paywall_viewed', { surface: 'scan_app_credits', paywall_id: 'scan_credit_sheet', provider: 'stripe', tab })
    setCreditOpen(true)
  }
  const startScan = () => {
    setCreditOpen(false)
    void router.push(`/analysis?start=1&from=app${preview ? `&preview=${desktop ? 'desktop' : 'mobile'}&walkthrough=1` : ''}`)
  }
  async function startUpgrade() {
    if (upgradeLock.current || preview || (tab !== 'protocol' && tab !== 'progress')) return
    upgradeLock.current = true
    setStartingUpgrade(true)
    setUpgradeError(null)
    const attemptId = crypto.randomUUID()
    const surface = 'scan_app_membership'
    const product = 'web_pro_monthly'
    const event = { surface, product, tab, provider: 'stripe', attempt_id: attemptId }
    trackWebEvent('purchase_started', event)
    try {
      const checkout = await apiPost<{ url: string; sessionId: string }>('/api/payments/web-checkout', {
        product, attemptId, mobileInstallId: ensureAnalysisWebInstallId(), returnTo: `scan-app-upgrade-${tab}`,
        ...(desktop ? {} : { webPriceVariant: 'mobile' }),
      })
      rememberStripeAttempt(surface, { attempt_id: attemptId, product, sessionId: checkout.sessionId })
      trackWebEvent('purchase_stage_changed', { ...event, purchase_stage: 'checkout_redirect' })
      void flushWebAnalytics()
      window.location.assign(checkout.url)
    } catch (error) {
      upgradeLock.current = false
      setStartingUpgrade(false)
      trackWebEvent('purchase_failed', { ...event, purchase_stage: 'checkout_create', reason_code: error instanceof ApiClientError ? error.code : 'request_failed' })
      if (error instanceof ApiClientError && error.status === 401) return requestSignIn()
      setUpgradeError(error instanceof Error ? error.message : 'Couldn’t open checkout. Try again.')
    }
  }

  const lockedFeature = !featurePending && (tab === 'protocol' || tab === 'progress')
    && (preview ? Boolean(previewLockedProgress) : !(tab === 'protocol' ? protocol : progress))
  return <motion.div className="scan-home" data-desktop={desktop || undefined}
    data-course-nav={courseNav || undefined}
    style={courseNav ? { '--course-nav-shift': navShift } as MotionStyle : undefined}>
    <ScanPwaHead mobile={!desktop && !preview} />
    <Head><title>{desktop ? `${tabs[current].title} | Mogging` : 'Mogging.com'}</title><meta name="robots" content="noindex, nofollow" /></Head>
    <MotionConfig reducedMotion="user">
      {!accountReady && !preview ? <section className="scan-home-auth">
        <img src="/scan/icon-192.png" width={72} height={72} alt="" /><h1>Welcome to Mogging</h1>
        <p>Sign in with the account you used at checkout to open your evaluations and access your plan.</p>
        <button type="button" className="scan-home-primary" onClick={() => setLoginOpen(true)}>Sign in</button>
        {!desktop && !sessionId && <Link href="/analysis" className="scan-home-start">Start an evaluation</Link>}
        <LoginDialog audience="scan" open={loginOpen} onOpenChange={setLoginOpen} callbackUrl={sessionId ? `${returnPath}&${membershipReturn ? 'membership_checkout' : 'scan_checkout'}=success&session_id=${encodeURIComponent(sessionId)}` : href(tab) + (reminder ? `&reminder=${reminder}` : '')} />
      </section> : <>
        <div className="scan-home-panels">
        <AnimatePresence initial={false} mode={desktop ? 'sync' : 'wait'} custom={reduce ? 0 : direction}>
          <MemberTabPanel key={tab} className="scan-home-screen" data-evaluations={tab === 'evaluation' || undefined} data-locked-preview={lockedFeature && (desktop || tab === 'progress') || undefined} data-course-screen={courseNav || undefined}
            onScroll={courseNav ? event => {
              const screen = event.currentTarget
              const current = Math.max(0, Math.min(screen.scrollTop, screen.scrollHeight - screen.clientHeight))
              const delta = current - lastCourseScroll.current
              lastCourseScroll.current = current
              const height = topbar.current?.offsetHeight ?? 0
              navTarget.set(current === 0 || accountPanel ? 0 : Math.max(-height, Math.min(0, navTarget.get() - delta)))
            } : undefined}
            data-full-protocol={desktop && tab === 'protocol' && Boolean(preview || protocol) || undefined} custom={reduce ? 0 : direction}
            variants={desktop ? desktopPanel : mobilePanel}
            initial="enter" animate="visible" exit="exit" transition={reduce ? { duration: 0 } : desktop ? desktopSlide : { duration: .22, ease: [.23, 1, .32, 1] }}>
            {featurePending && <MemberTabLoading tab={tab} error={feature.error} onRetry={() => void feature.mutate()} />}
            {!featurePending && signedIn && !preview && (tab === 'evaluation' || tab === 'progress') && <RetentionActions
              userId={userId} hasProtocol={Boolean(progress?.evaluations.length) && tab === 'evaluation'}
              scan={openCredits} showPreferences={tab === 'evaluation'} />}
            {tab === 'evaluation' && !featurePending && <Evaluations preview={preview} desktop={desktop} onNewScan={openCredits}
              progress={progress} />}
            {tab === 'courses' && <ScanCourses desktop={desktop} userId={userId || 'preview'} />}
            {tab === 'leaderboard' && <MemberLeaderboard preview={preview} profile={preview ? sampleMemberProfile : profile} onInvite={() => setAccountPanel('invite')} onSettings={() => setAccountPanel('settings')} mobile={!desktop} />}
            {tab === 'protocol' && !lockedFeature && (preview ? <DesktopMemberPreview view="protocol" now={now} desktop={desktop} />
              : protocol ? <ProtocolPage {...protocol} desktop={desktop} /> : null)}
            {tab === 'progress' && !lockedFeature && (preview ? <DesktopMemberPreview view="progress" now={now} desktop={desktop} onNewScan={openCredits} />
              : progress ? <ProgressPage {...progress} desktop={desktop} onNewScan={openCredits} /> : null)}
            {lockedFeature && <MemberFeatureGate view={tab} now={now} desktop={desktop} basic={hasBasic}
              busy={startingUpgrade || (membershipReturn && !confirmationError)}
              error={membershipReturn ? confirmationError : upgradeError}
              restoring={membershipReturn} onUpgrade={startUpgrade} onManage={() => setAccountPanel('settings')}
              onRetry={() => { if (sessionId) void confirmPurchase(sessionId) }} />}
          </MemberTabPanel>
        </AnimatePresence>
        </div>
        <header ref={topbar} className="scan-home-topbar" onFocus={event => {
          if (courseNav && event.target.matches(':focus-visible')) navTarget.set(0)
        }}>
          {desktop && <div className="scan-home-brand"><img src="/scan/icon-192.png" width={34} height={34} alt="" /><span>Mogging</span></div>}
          <nav className="scan-home-nav" aria-label="Mogging app">
            <LayoutGroup id="scan-home-tabs">
              {tabs.map(({ id, title, icon }) => {
                return <Link key={id} href={href(id)} scroll={false} prefetch={desktop ? false : undefined} aria-current={tab === id ? 'page' : undefined}
                  onPointerEnter={() => warmTab(id)} onFocus={() => warmTab(id)} onClick={event => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                  event.preventDefault()
                  if (id === tab) return
                  warmTab(id)
                  void router.push(href(id), undefined, { shallow: desktop, scroll: false }).catch(error => {
                    if (!error?.cancelled) toast.error('Couldn’t open this tab. Try again.')
                  })
                }}>
                  {tab === id && <motion.span aria-hidden="true" layoutId="selected" className="scan-home-selected" transition={{ type: 'spring', damping: 30, stiffness: 360 }} />}
                  {!desktop && <MoggingIcon name={icon} size={21} variant={tab === id ? "accent" : "quiet"} />}
                  <span>{title}</span>
                </Link>
              })}
            </LayoutGroup>
            {!desktop && <button type="button" aria-haspopup="dialog" aria-expanded={accountPanel === 'settings'}
              onClick={() => setAccountPanel('settings')}>
              <MoggingIcon name="settings" size={21} />
              <span>Settings</span>
            </button>}
          </nav>
          <MemberAccountMenu panel={accountPanel} onPanel={setAccountPanel} profile={preview ? sampleMemberProfile : profile} preview={preview} mobile={!desktop} onScans={openCredits} />
        </header>
        <ScanCreditSheet open={creditOpen} onOpenChange={setCreditOpen}
          tab={tab === 'progress' ? 'progress' : 'evaluation'} userId={userId} preview={preview}
          confirming={!membershipReturn && (confirming || Boolean(sessionId && !confirmationError))}
          confirmationError={membershipReturn ? null : confirmationError} onRetry={() => { if (sessionId) void confirmPurchase(sessionId) }}
          onStart={startScan} onSignIn={requestSignIn} onInvite={() => { setCreditOpen(false); setAccountPanel('scan-invite') }} />
      </>}
    </MotionConfig>
  </motion.div>
}

function MemberTabLoading({ tab, error, onRetry }: { tab: Tab; error: unknown; onRetry: () => void }) {
  const title = tabs.find(item => item.id === tab)?.title
  if (error) return <div className="scan-home-auth" role="alert">
    <h1>{title}</h1>
    <p>Couldn’t load this tab.</p>
    <button type="button" className="scan-home-primary" onClick={onRetry}>Try again</button>
  </div>
  return <div className="member-tab-loading" data-protocol={tab === 'protocol' || undefined} role="status" aria-label={`Loading ${title}`}>
    <h1>{title}</h1>
    <div aria-hidden="true">
      {[0, 1, 2, 3].map(index => <SkeletonBox key={index} width="100%" height={tab === 'protocol' ? 56 : 124} radius="18px" />)}
    </div>
  </div>
}

function MemberFeatureGate({ view, now, desktop, basic, busy, error, restoring, onUpgrade, onManage, onRetry }: {
  view: 'protocol' | 'progress'; now: number; desktop: boolean; basic?: boolean; busy: boolean; error: string | null;
  restoring: boolean; onUpgrade: () => void; onManage: () => void; onRetry: () => void
}) {
  const protocol = view === 'protocol'
  const expanded = desktop || !protocol
  return <section className="member-feature-gate" data-expanded-preview={expanded || undefined} aria-labelledby="member-feature-title">
    {protocol ? <div className="member-feature-sample" aria-hidden="true" inert>
      <DesktopMemberPreview view="protocol" now={now} desktop={desktop} compact />
    </div> : <ProgressGateBackdrop />}
    <div className="member-feature-offer">
      {expanded ? <ProgressPortrait /> : <MoggingIcon name="protocol" size={25} variant="accent" />}
      <h1 id="member-feature-title">{protocol ? 'Unlock your Protocol' : 'Track your Progress over time'}</h1>
      <p>{protocol ? 'Get a daily routine tailored to your evaluation and goals.' : 'Compare your scans to see what’s changing and use those insights to focus your Protocol on your goals.'}</p>
      {basic && !restoring && <p>Manage your current plan in Settings before switching to Pro.</p>}
      {error && <p role="alert">{error}</p>}
      <button type="button" className="scan-home-primary" disabled={busy}
        onClick={restoring ? onRetry : basic ? onManage : onUpgrade}>
        {restoring ? busy ? 'Confirming Pro…' : 'Retry confirmation' : basic ? 'Manage subscription' : busy ? 'Opening checkout…' : 'Upgrade to Pro'}
        {expanded && !busy && <MoggingIcon name="forward" size={16} />}
      </button>
    </div>
  </section>
}

const sampleSkinAge = { age: 28, group: '25–34', counts: { younger: 21, same: 14, older: 17 } }

type SavedScores = { potential?: { score?: number } | null }

type ReportPage = {
  processing?: boolean
  skinAge?: SkinAgeComparison
  total?: number
  reports: {
    photo: { imageUrl: string; location?: { latitude: number; longitude: number } }
    analysis: {
      id: string
      createdAt: string
      landmarks?: unknown
      pslScore?: number | null
      metrics?: {
        webReportV2?: SavedScores & { overallScore?: number; skinAgeYears?: number | null; categories?: { id: string; score: number }[]; entries?: { id: string; value: unknown }[] }
        report?: SavedScores & { categories?: { id: string; score: number }[] }
      }
    }
  }[]
  next: string | null
}
const evaluationReadings = [
  { area: 'skin', id: 'skin.pores', title: 'Skin', label: 'Pore appearance' },
  { area: 'eyes', id: 'eyes.under-eye-fullness', title: 'Eye area', label: 'Under-eye fullness' },
  { area: 'cheeks', id: 'cheeks.contour', title: 'Cheeks', label: 'Contour' },
  { area: 'face', id: 'face.shape', title: 'Face shape', label: 'Shape' },
  { area: 'jaw', id: 'jaw.jaw-shape', title: 'Jaw & chin', label: 'Jaw shape' },
  { area: 'symmetry', id: 'symmetry.eyes-height', title: 'Symmetry', label: 'Eye height difference' },
] as const
const historicScoreAliases: Record<string, string> = { eye_area: 'eyes', cheekbones: 'cheeks', face_shape: 'face', jaw_chin: 'jaw' }

function scoreFromReport(report: ReportPage['reports'][number]['analysis']) {
  const metrics = report.metrics
  return metrics?.webReportV2?.overallScore
    ?? metrics?.report?.categories?.find(category => category.id === 'overall')?.score
    ?? (typeof report.pslScore === 'number' && report.pslScore >= 0 && report.pslScore <= 8 ? pslToOverallScore(report.pslScore) : undefined)
}

function reportMeasurements(report: ReportPage['reports'][number]['analysis']) {
  const { id, createdAt: date, metrics } = report
  const scores = Object.fromEntries((metrics?.webReportV2?.categories ?? metrics?.report?.categories ?? []).flatMap(({ id, score }) =>
    Number.isFinite(score) ? [[historicScoreAliases[id] ?? id, score]] : []))
  const overall = scoreFromReport(report)
  if (overall != null && Number.isFinite(overall)) scores.overall = overall
  const potential = metrics?.report?.potential?.score ?? metrics?.webReportV2?.potential?.score
  return { id, date, scores, measurements: readFeatureMeasurements(metrics?.webReportV2?.entries),
    ...(typeof potential === 'number' && potential >= 1 && potential <= 8 ? { potential: pslToOverallScore(potential) } : {}),
  }
}
const sampleEvaluationDate = Date.UTC(2026, 10, 7, 12)
const evaluationDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const evaluationEntrance = {
  hidden: { opacity: 0, y: 7 },
  visible: (index: number) => ({ opacity: 1, y: 0, transition: { duration: .24, delay: Math.min(index, 6) * .028, ease: [.22, 1, .36, 1] as const } }),
}
const EvaluationLink = motion.create(Link)
function Evaluations({ preview, desktop, onNewScan, progress }: {
  preview: boolean; desktop: boolean; onNewScan: () => void; progress?: Props['progress']
}) {
  const reduced = useReducedMotion()
  const animateCards = !reduced
  const { data, error, setSize, isValidating } = useSWRInfinite<ReportPage>((index, previous) => preview || (index > 0 && !previous?.next) ? null : index === 0 ? '/api/mobile/reports?includeWebReports=1&includeEvaluationDetails=1' : `/api/mobile/reports?includeWebReports=1&includeEvaluationDetails=1&before=${encodeURIComponent(previous!.next!)}`, apiGet, { refreshInterval: pages => pages?.some(page => page.processing) ? 5000 : 0 })
  const samples = preview ? sampleMemberEvaluations(sampleEvaluationDate, 0) : []
  const reports: ReportPage['reports'] = samples.length ? samples.map(item => ({
    photo: { imageUrl: desktop ? sampleMemberProfile.imageUrl : '/scan/welcome.jpg' },
    analysis: { id: item.id, createdAt: item.date, landmarks: sampleLandmarks, metrics: { webReportV2: { overallScore: item.scores.overall, skinAgeYears: 26, potential: { score: 7.1 }, entries: sampleEntries } } },
  })) : data?.flatMap(page => page.reports) ?? []
  const latest = reports[0]
  const score = latest && scoreFromReport(latest.analysis)
  const potentialPsl = latest?.analysis.metrics?.report?.potential?.score ?? latest?.analysis.metrics?.webReportV2?.potential?.score
  const potential = typeof potentialPsl === 'number' && potentialPsl >= 1 && potentialPsl <= 8 ? pslToOverallScore(potentialPsl) : undefined
  const showDistribution = score != null && Number.isFinite(score)
  const entries = latest?.analysis.metrics?.webReportV2?.entries ?? []
  const observations = evaluationReadings.map(({ area, id, title, label }) => {
    const value = entries.find(entry => entry.id === id)?.value
    return { area, id, title, label, value: typeof value === 'string' && value.trim().length <= 55 ? value.trim() : '' }
  })
  const reportHref = (id: string) => preview ? `/analysis?preview=${desktop ? 'desktop' : 'mobile'}&walkthrough=1&report=sample` : `/analysis?analysisId=${encodeURIComponent(id)}&from=app`
  const history = preview ? samples : progress?.evaluations.length ? progress.evaluations : reports.slice(0, 1).map(({ analysis }) => reportMeasurements(analysis))
  if (desktop) {
    const findings = Object.fromEntries(observations.flatMap(item => item.value ? [[item.area, item]] : []))
    return <DesktopEvaluations reports={reports.map(report => ({ ...report, score: scoreFromReport(report.analysis) }))} reportTotal={data?.[0]?.total ?? (data?.at(-1)?.next ? undefined : reports.length)} evaluations={history}
      skinAgeEstimate={latest?.analysis.metrics?.webReportV2?.skinAgeYears} skinAgeComparison={preview ? sampleSkinAge : data?.[0]?.skinAge}
      latestLandmarks={latest?.analysis.landmarks} chinWidth={entries.find(entry => entry.id === 'jaw.chin-width')?.value}
      focusIds={preview ? ['skin', 'jaw'] : progress?.focusIds ?? []} observations={findings} preview={preview}
      reportHref={reportHref}
      onNewScan={onNewScan} processing={Boolean(data?.[0]?.processing)} loading={!preview && !data && !error} error={Boolean(error)}
      more={data?.at(-1)?.next ? { loading: isValidating, load: () => void setSize(size => size + 1) } : undefined} />
  }
  return <section className="scan-evaluations">
    <header><h1>Evaluations</h1><button type="button" className="scan-home-primary" onClick={onNewScan}><MoggingIcon name="plus" size={19} /> New</button></header>
    {data?.[0]?.processing && <p role="status">Your new analysis is being prepared. It will appear here automatically.</p>}
    {latest && <div className="scan-evaluation-overview">
      {showDistribution && <EvaluationLink className="scan-evaluation-overall" href={reportHref(latest.analysis.id)}
        aria-label="Open latest evaluation" variants={evaluationEntrance} custom={0} initial={animateCards ? 'hidden' : false} animate="visible">
        <MobileScoreGauge score={score} light semicircle />
      </EvaluationLink>}
      <h2 className="scan-evaluation-grid-title">Your face</h2>
      <div className="scan-evaluation-observations">
        {showDistribution && <motion.div className="scan-evaluation-distribution" variants={evaluationEntrance} custom={1}
          initial={animateCards ? 'hidden' : false} animate="visible"><ScoreDistribution score={score} potential={potential} showSurvey compact /></motion.div>}
        {observations.map(({ area, id, title, label, value }, index) => {
          const measurement = featureMeasurements[area]
          const measured = history.flatMap(item => {
            const reading = item.measurements?.[measurement.id]
            return typeof reading === 'number' ? [{ id: item.id, date: item.date, score: reading }] : []
          }).reverse()
          const scored = history.flatMap(item => {
            const reading = item.scores[area]
            return typeof reading === 'number' ? [{ id: item.id, date: item.date, score: reading }] : []
          }).reverse()
          const isMeasured = measured.length > 0
          const readings = isMeasured ? measured : scored
          const format = (number: number) => isMeasured ? formatFeatureMeasurement(area, number) : number.toFixed(1)
          const reading = isMeasured ? format(measured.at(-1)!.score) : value || (scored.length ? format(scored.at(-1)!.score) : '—')
          const wide = index === 2 || index === 5
          return <EvaluationLink key={id} data-wide={wide || undefined} href={reportHref(latest.analysis.id)}
            variants={evaluationEntrance} custom={index + 2} initial={animateCards ? 'hidden' : false} animate="visible">
            <span className="scan-evaluation-tile-caption"><b>{title}</b><small>{isMeasured ? measurement.label : value ? label : 'Category score'}</small></span>
            <strong className="scan-evaluation-tile-value">{animateCards ? <TextMorph>{reading}</TextMorph> : reading}</strong>
            {readings.length > 0 && <FeatureInstrument area={area} readings={readings} measured={isMeasured} wide={wide}
              caption={isMeasured ? measurement.label : 'Category score'} format={format} />}
          </EvaluationLink>
        })}
      </div>
    </div>}
    {error ? <p role="alert">Couldn’t load your evaluations. Reconnect and try again.</p> : !preview && !data ? <div className="scan-evaluation-skeleton" aria-label="Loading evaluations" /> : reports.length ? <div className="scan-evaluation-list">
      <div className="scan-evaluation-history-title"><h2>Report history</h2><small>{animateCards ? <TextMorph>{`${reports.length} saved`}</TextMorph> : `${reports.length} saved`}</small></div>
      {reports.map(({ photo, analysis }, index) => <EvaluationLink key={analysis.id} className="scan-evaluation-card" data-latest={index === 0 || undefined} href={reportHref(analysis.id)}
        variants={evaluationEntrance} custom={index} initial={animateCards ? 'hidden' : false} animate="visible">
        <ReportHistoryPortrait imageUrl={photo.imageUrl} landmarks={analysis.landmarks} />
        <span><small>{index === 0 ? 'Latest evaluation' : 'Prior evaluation'}</small><b>{evaluationDate.format(new Date(analysis.createdAt))}</b></span><MoggingIcon name="external" size={18} />
      </EvaluationLink>)}
      {data?.at(-1)?.next && <button type="button" disabled={isValidating} onClick={() => void setSize(size => size + 1)}>Load more</button>}
    </div> : <p>Your saved reports will appear here after your first evaluation.</p>}
  </section>
}

import Head from 'next/head'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { flushWebAnalytics, trackWebEvent } from '@/lib/analytics/client'
import { recordServerEvent } from '@/lib/analytics/events'
import { SkeletonAvatar } from '@/components/ui/skeleton-avatar'
import type { GetServerSideProps, NextApiRequest, NextApiResponse } from 'next'
import { ArrowRight, Check, Copy, Ellipsis, Sparkles } from '@/components/ui/mogging-glyphs'
import { Button } from '@/components/ui/button'
import { MoggingWordmark } from '@/components/brand/mogging-wordmark'
import { getOrSetAnonymousActorId } from '@/lib/auth/anonymous'
import { createCreatorAttributionClick, setCreatorAttributionCookie } from '@/lib/creator/attribution'
import { EvaluationChoices } from '@/components/landing/evaluation-choices'
import { creatorBrowserHandoffUrl, creatorLinkPlatform, creatorLinkRedirect, creatorStoreCampaignToken, isTikTokCreatorBrowser } from '@/lib/creator/link-routing'
import { appStoreUrl, siteUrl } from '@/lib/seo'

type CreatorLinkPageProps = {
  creator: string
  avatarUrl: string | null
  url: string
  imageUrl: string
  code: string
  deepLinkUrl: string
  storeUrl: string | null
  iosStoreUrl: string | null
  webUrl: string
  clickId: string
  trackingLinkId: string
  ios: boolean
  android: boolean
  tiktokBrowser: boolean
  browserHandoffToken: string | null
}

export default function CreatorLinkPage(props: CreatorLinkPageProps) {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const [copyError, setCopyError] = useState(false)
  const { status } = useSession()
  const [accountSaved, setAccountSaved] = useState(false)
  useEffect(() => {
    if (status !== 'authenticated') return
    let active = true
    void fetch('/api/attribution/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      .then(response => { if (active) setAccountSaved(response.ok) }).catch(() => undefined)
    return () => { active = false }
  }, [status, props.clickId])
  const eventContext = { creator_tracking_link_id: props.trackingLinkId, creator_click_id: props.clickId, surface: 'creator_landing' }
  useEffect(() => {
    if (!props.browserHandoffToken) return
    try {
      // TikTok may reopen either the original URL or the current URL in the system browser.
      window.history.replaceState(window.history.state, '', creatorBrowserHandoffUrl(window.location.href, props.browserHandoffToken))
    } catch {}
  }, [props.browserHandoffToken])
  async function copyBrowserLink() {
    if (!props.browserHandoffToken) return
    try {
      await navigator.clipboard.writeText(creatorBrowserHandoffUrl(window.location.href, props.browserHandoffToken))
      setCopied('link')
      setCopyError(false)
      trackWebEvent('attribution_diagnostic', { ...eventContext, action: 'tiktok_handoff_copied', browser_family: 'tiktok' })
      void flushWebAnalytics()
    } catch {
      setCopyError(true)
    }
  }
  useEffect(() => { trackWebEvent('attribution_diagnostic', { creator_tracking_link_id: props.trackingLinkId, creator_click_id: props.clickId, surface: 'creator_landing', provider: 'mogging', action: 'creator_landing_viewed' }) }, [props.clickId, props.trackingLinkId])
  async function copyAndInstall() {
    const signed = new URL(props.url)
    signed.searchParams.set('attribution_token', new URL(props.deepLinkUrl).searchParams.get('attribution_token') || '')
    try { await navigator.clipboard.writeText(signed.toString()); setCopied('link') }
    catch { setCopyError(true); return }
    trackWebEvent('app_store_redirected', { ...eventContext, destination: 'app_store', placement: 'copy_and_install' })
    if (props.storeUrl) window.location.assign(props.storeUrl)
  }
  const title = `${props.creator} invited you to Mogging`
  const description = 'Start your ascent with a personalized plan to improve your looks, build better habits, and track your progress with Mogging.'
  async function copyCode() {
    try { await navigator.clipboard.writeText(props.code); setCopied('code') } catch { setCopied(null) }
  }
  return <div className="relative isolate min-h-dvh overflow-hidden bg-white text-[#181a1d]">
    <Head>
      <title key="title">{title}</title>
      <meta key="description" name="description" content={description} />
      <meta key="robots" name="robots" content="noindex, nofollow" />
      <meta name="referrer" content="no-referrer" />
      <link key="canonical" rel="canonical" href={props.url} />
      <meta key="og:title" property="og:title" content={title} />
      <meta key="og:description" property="og:description" content={description} />
      <meta key="og:url" property="og:url" content={props.url} />
      <meta key="og:image" property="og:image" content={props.imageUrl} />
      <meta key="og:image:width" property="og:image:width" content="1200" />
      <meta key="og:image:height" property="og:image:height" content="630" />
      <meta key="twitter:card" name="twitter:card" content="summary_large_image" />
      <meta key="twitter:title" name="twitter:title" content={title} />
      <meta key="twitter:description" name="twitter:description" content={description} />
      <meta key="twitter:image" name="twitter:image" content={props.imageUrl} />
    </Head>
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-dvh">
      <Image src="/creator-referral-background.png" alt="" fill priority sizes="100vw" className="object-cover opacity-[0.12]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_40%,white_100%)]" />
    </div>
    {props.tiktokBrowser ? (
      <main className="mx-auto max-w-[420px] px-6 pb-12 pt-16 text-center" aria-labelledby="tiktok-handoff-title">
        <Image src="/favicon.png" alt="Mogging" width={64} height={64} className="mx-auto rounded-2xl" />
        <h1 id="tiktok-handoff-title" className="mt-7 text-4xl font-medium tracking-tight">Open in your browser</h1>
        <p className="mt-4 text-base leading-7 text-[#535861]">
          Tap the three dots <Ellipsis aria-hidden="true" className="inline size-5 align-text-bottom text-[#181a1d]" /> at the top of TikTok’s browser, then choose <strong className="text-[#181a1d]">Open in browser</strong>.
        </p>
        <p className="mt-4 text-sm leading-6 text-[#535861]">
          If the option is missing, copy the link and paste it into Safari or Chrome.
        </p>
        <Button type="button" variant="outline" onClick={() => void copyBrowserLink()} className="mt-5 min-h-11 rounded-full"><Copy />{copied === 'link' ? 'Link copied' : 'Copy link'}</Button>
        {copyError && <p role="status" className="mt-3 text-sm text-[#535861]">Use Copy link in TikTok’s three-dot menu.</p>}
      </main>
    ) : <>
    <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6 sm:px-10 sm:py-8">
      <Link href="/" aria-label="Mogging home" className="flex items-center gap-2.5 text-xl"><Image src="/favicon.png" alt="" width={36} height={36} className="rounded-[10px]" /><MoggingWordmark /></Link>
      <Link href="/support" className="text-sm text-[#73777d] hover:text-black">Need help?</Link>
    </header>
    <section className="mx-auto flex w-full max-w-[520px] flex-col items-center px-6 pb-10 pt-9 text-center sm:pt-12">
      <div className="relative mb-7">
        <SkeletonAvatar src={props.avatarUrl} alt={props.creator} size={160} referrerPolicy="no-referrer" className="size-36 rounded-full border-[5px] border-white bg-[#eef0f2] shadow-[0_6px_24px_rgba(24,26,29,0.10)] sm:size-40" fallback={<span className="grid size-full place-items-center text-5xl font-medium text-[#73777d]">{Array.from(props.creator)[0]}</span>} />
        <Image src="/favicon.png" alt="Mogging" width={48} height={48} className="absolute -bottom-1 -right-1 rounded-[15px] border-[3px] border-white shadow-sm" />
      </div>
      <p className="flex max-w-full items-center gap-2 rounded-full border border-black/[0.05] bg-white/90 px-4 py-2.5 text-sm shadow-[0_2px_8px_rgba(24,26,29,0.03)]"><Sparkles className="size-4 shrink-0 text-[#00A8EF]" /><span className="truncate">An invite from <strong className="font-medium">{props.creator}</strong></span></p>
      <h1 className="mt-7 text-[clamp(2.75rem,10vw,3.6rem)] font-medium leading-[1.05] tracking-[-0.065em]">Mogging.<br /><span className="text-[#00A8EF]">Your face, in focus.</span></h1>
      <p className="mt-5 max-w-[350px] text-[15px] leading-6 text-[#73777d]">{description}</p>
      <div className="mt-8 w-full">
        <p className="mb-3 text-sm text-[#73777d]">{props.creator}’s creator code</p>
        <button type="button" onClick={() => void copyCode()} className="flex min-h-20 w-full items-center justify-center gap-4 rounded-[20px] border-2 border-dashed border-[#d9dde2] bg-white/80 px-5 py-5 text-[#00A8EF]" aria-label="Copy creator code">
          <span className="break-all font-mono text-2xl font-medium tracking-tight sm:text-3xl">{props.code}</span>
          {copied ? <Check className="size-5 shrink-0" /> : <Copy className="size-5 shrink-0" />}
        </button>
        <span role="status" className="sr-only">{copied === 'code' ? 'Creator code copied' : copied === 'link' ? 'Referral link copied' : ''}</span>
      </div>
      <div className="mt-6">
        <EvaluationChoices preferAppStore={props.ios} androidOnServer={props.android} storeHref={props.iosStoreUrl || appStoreUrl} webHref={props.webUrl}
          track={destination => {
            trackWebEvent(destination === 'app_store' ? 'app_store_redirected' : 'landing_cta_clicked', { ...eventContext, destination, placement: 'creator_landing' })
            void flushWebAnalytics()
          }} />
      </div>
      {props.storeUrl ? <>
        <Button type="button" variant="ghost" onClick={() => void copyAndInstall()} className="mt-3 min-h-11 rounded-full text-sm">Copy referral and install<ArrowRight /></Button>
        <p className="mt-2 text-xs leading-5 text-[#73777d]">After installing, paste this link in the app’s creator field to recover your referral.</p>
        {copyError ? <p role="alert" className="mt-2 text-xs text-red-700">Copying is unavailable in this browser. Keep your creator code or reopen this link after installing.</p> : null}
      </> : null}
      <Link href={`/r/${encodeURIComponent(props.code)}?login=1&next=${encodeURIComponent(`/r/${props.code}?fallback=1`)}`} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-[#00A8EF]">{accountSaved ? 'Referral saved to your account' : 'Save my referral to my account'}</Link>
      <a href={props.deepLinkUrl} className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium">Already have the app? Open Mogging<ArrowRight className="size-4" /></a>
      <p className="mt-3 max-w-[360px] text-xs leading-5 text-[#93979d]">After installing, reopen this link or enter this creator code in the app before purchasing so your creator gets credit.</p>
      <nav aria-label="Legal" className="mt-8 flex gap-5 text-xs text-[#93979d]"><Link href="/privacy">Privacy</Link><Link href="/tos">Terms</Link></nav>
    </section>
    </>}
  </div>
}

export const getServerSideProps: GetServerSideProps<CreatorLinkPageProps> = async ({ params, query, req, res }) => {
  // Each response contains a visitor-specific signed token. Never cache or leak it in referrers.
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  const userAgent = req.headers['user-agent'] || ''
  const slug = typeof params?.slug === 'string' ? params.slug : ''
  const anonymousActorId = getOrSetAnonymousActorId(req as NextApiRequest, res as NextApiResponse)
  const attribution = await createCreatorAttributionClick({
    slug,
    source: 'browser',
    resumeToken: typeof query?.attribution_token === 'string' ? query.attribution_token : null,
    placement: typeof query?.placement === 'string' && ['bio', 'story', 'qr', 'caption', 'video'].includes(query.placement) ? query.placement : null,
    anonymousActorId,
    referrer: req.headers.referer || null,
    userAgent,
  })
  if (!attribution) return { notFound: true }
  setCreatorAttributionCookie(res as NextApiResponse, attribution.token)
  const device = creatorLinkPlatform(userAgent)
  const tiktokBrowser = !attribution.isBot && isTikTokCreatorBrowser(userAgent)
  const matchedHandoff = !attribution.isBot && !tiktokBrowser
    && query.attribution_token === attribution.token && attribution.click.source === 'browser'
    && isTikTokCreatorBrowser(attribution.click.userAgent || '')
  const campaign = matchedHandoff && device === 'ios' ? creatorStoreCampaignToken(attribution.link.id, true) : undefined
  const storeUrl = device === 'ios' ? attribution.link.iosAppStoreUrl : null
  const webUrl = new URL('/analysis', siteUrl)
  const account = await import('@/lib/db').then(({ db }) => db.query.creatorSocialAccounts.findFirst({
    where: (accounts, { eq }) => eq(accounts.id, attribution.link.socialAccountId),
    columns: { handle: true, displayName: true, platform: true, avatarUrl: true },
  }))
  if (!account) return { notFound: true }
  webUrl.searchParams.set('utm_source', account.platform)
  webUrl.searchParams.set('utm_medium', attribution.click.isBot ? 'preview' : 'creator')
  webUrl.searchParams.set('utm_campaign', attribution.link.slug)
  webUrl.searchParams.set('utm_content', account.handle || attribution.link.socialAccountId)

  if (!attribution.isBot) webUrl.searchParams.set('creator_entry', 'direct')
  const destination = creatorLinkRedirect(device, query, attribution.isBot || tiktokBrowser, webUrl, storeUrl, campaign)
  if (tiktokBrowser || matchedHandoff) {
    const storeRedirect = Boolean(destination?.startsWith('https://apps.apple.com/'))
    await recordServerEvent({
      eventName: storeRedirect ? 'app_store_redirected' : 'attribution_diagnostic',
      source: 'creator_tiktok_handoff',
      properties: {
        action: tiktokBrowser ? 'tiktok_instructions_served' : 'tiktok_external_browser',
        destination: storeRedirect ? 'app_store' : destination ? 'web_analysis' : undefined,
        device_platform: device,
        creator_click_id: attribution.click.id,
        creator_tracking_link_id: attribution.link.id,
        campaign_id: storeRedirect ? campaign : undefined,
      },
    })
  }
  if (destination) return { redirect: { destination, permanent: false } }

  return {
    props: {
      clickId: attribution.click.id,
      trackingLinkId: attribution.link.id,
      ios: device === 'ios',
      android: device === 'android',
      tiktokBrowser,
      browserHandoffToken: tiktokBrowser ? attribution.token : null,
      creator: account.displayName || account.handle || 'Your creator',
      avatarUrl: account.avatarUrl,
      url: `${siteUrl}/r/${slug}`,
      imageUrl: `${siteUrl}/api/og/creator-referral?slug=${encodeURIComponent(slug)}`,
      code: slug,
      deepLinkUrl: attribution.deepLinkUrl,
      storeUrl,
      iosStoreUrl: attribution.link.iosAppStoreUrl,
      webUrl: webUrl.pathname + webUrl.search,
    },
  }
}

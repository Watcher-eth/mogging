import { appStoreUrl } from '@/lib/seo'
import { TikTokBrowserHandoff } from '@/components/landing/tiktok-browser-handoff'
import { webRequestContext } from '@/lib/analytics/web-context'
import { recordServerEvent } from '@/lib/analytics/events'
import { flushWebAnalytics, trackWebEvent } from '@/lib/analytics/client'
import { InAppWebEntry } from '@/components/landing/in-app-web-entry'
import { AppStoreHandoff } from '@/components/landing/app-store-handoff'
import { Showcase } from '@/components/prototypes/allo-home/showcase'
import { PortraitHero } from '@/components/landing/portrait-hero'
import { useDesktop } from '@/components/landing/use-desktop'
import { EvaluationChoices, StickyMobileScan } from "@/components/landing/evaluation-choices";
import { isAndroidDevice } from "@/components/landing/android-download";
import { useHomepageEntrance } from '@/components/landing/use-homepage-entrance'
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent, AccordionChevron } from '@/components/ui/accordion'
import { useTranslation } from 'react-i18next';
import { useRouter } from 'next/router';
import dynamic from "next/dynamic";
import { useLandingTracking } from "@/components/landing/use-landing-tracking";
import type { GetServerSideProps, NextApiRequest, NextApiResponse } from "next";
import { useRef, type ReactNode } from "react";
import {
  EvaluationPreview,
  ProtocolPreview,
  ProgressPreview,
} from "@/components/landing/mobile-preview";
import { LazyMotion, domAnimation } from "motion/react";
import * as m from "motion/react-m";
import { WebCheckout } from "@/components/landing/web-checkout";
import { AnalysisStory } from "@/components/landing/analysis-story";
import { EvaluationStats } from "@/components/landing/evaluation-stats";
import { SeoHead } from "@/components/app/seo-head";
import { FooterLinks, PublicFooter } from "@/components/app/public-footer";
import { appStoreCampaigns, homepageBrowserHandoff, homepageHandoffCampaign, installCampaignUrl, mobileWebEntryPath, phonePwaEntryPath, signedInHomepagePath, tagAppStoreUrl, type SocialInAppBrowser } from '@/lib/homepage-routing';
import { isPhoneUserAgent } from '@/lib/analysis/phone-layout';
import { usePhoneLayout } from '@/hooks/use-phone-layout';
import footerStyles from '@/components/landing/landing-footer.module.css';
import {
  DEFAULT_LANDING_ARM,
  LANDING_COOKIE,
  landingArms,
  parseLandingAssignment,
  serializeLandingAssignment,
  type LandingAssignment,
} from "@/lib/analytics/landing";

const DesktopMemberPreview = dynamic(() => import('@/components/landing/desktop-member-preview').then(module => module.DesktopMemberPreview))
const LegacyHomepage = dynamic(() => import("@/components/landing/legacy-homepage"));

type Props = { assignment: LandingAssignment | null; preview: boolean; phoneEntry: boolean; ios: boolean; android: boolean; storeHandoff: boolean; tiktokHandoffHref: string | null; inAppWebEntry?: SocialInAppBrowser; webEntry: string };

export default function HomePage(props: Props) {
  if (props.inAppWebEntry) {
    return <><LandingSeo /><InAppWebEntry href={props.webEntry} browser={props.inAppWebEntry} ios={props.ios} /></>
  }
  if (props.tiktokHandoffHref) {
    return <div className="min-h-dvh bg-white"><LandingSeo /><TikTokBrowserHandoff href={props.tiktokHandoffHref} webHref={props.webEntry} onCopy={() => {
      trackWebEvent('attribution_diagnostic', { path: '/', surface: 'landing', action: 'tiktok_handoff_copied', browser_family: 'tiktok' })
      void flushWebAnalytics()
    }} /></div>
  }
  if (props.storeHandoff && props.assignment) {
    return <AppStoreHandoff assignment={props.assignment} storeHref={tagAppStoreUrl(appStoreUrl, appStoreCampaigns.homepageAutomatic)} webHref={props.webEntry} />;
  }
  if (!props.preview || !props.assignment) {
    return <PublicHomepage assignment={props.assignment} preview={props.preview} ios={props.ios} />;
  }
  return <>
    {props.assignment?.arm === landingArms[0]
      ? <><LegacyHomepage assignment={props.assignment} preview={props.preview} ios={props.ios} android={props.android} /><PublicFooter /></>
      : <NewHomepage {...props} />}
    <div aria-hidden="true" className="h-[calc(72px+env(safe-area-inset-bottom))] min-[768px]:hidden" />
  </>;
}

function PublicHomepage({ assignment, preview, ios }: Pick<Props, 'assignment' | 'preview' | 'ios'>) {
  const storeHref = ios ? tagAppStoreUrl(appStoreUrl, appStoreCampaigns.homepage) : appStoreUrl;
  const { sections, trackDestination } = useLandingTracking(assignment, preview, new URL(storeHref).searchParams.get('ct'));
  return <LazyMotion features={domAnimation}>
    <LandingSeo />
    <Showcase sections={sections} trackDestination={trackDestination} storeHref={storeHref} />
  </LazyMotion>;
}

function LandingSeo() {
  const { locale } = useRouter();
  const { t } = useTranslation();
  return (
      <SeoHead
        title={locale === "en" || !locale ? "Mogging App | Face Analysis & Personalized Routines" : t("seo.title")}
        description={t("seo.description")}
        path="/"
      />
  );
}

function NewHomepage({ assignment, preview, phoneEntry, ios, android }: Props) {
  const { t } = useTranslation();
  const entrance = useHomepageEntrance();
  const desktop = useDesktop();
  const phone = usePhoneLayout(phoneEntry);
  const { sections, trackDestination } = useLandingTracking(assignment, preview);
  const hero = useRef<HTMLElement>(null);

  function downloadButton(placement: string) {
    return <EvaluationChoices preferAppStore={ios} androidOnServer={android} track={destination => trackDestination(destination, placement)} />;
  }

  return (
    <LazyMotion features={domAnimation}>
      <LandingSeo />
      <div ref={sections} className="[--feature-spacing:88px] lg:[--feature-spacing:104px]">
        <main
          className="overflow-hidden bg-white text-zinc-950"
        >
          {desktop ? (
            <section ref={hero}>
              <PortraitHero title={t("landing.title")}>
                {downloadButton("hero")}
              </PortraitHero>
            </section>
          ) : (
            <m.section ref={hero} {...entrance} initial={false} className="mx-auto grid max-w-[var(--page-max)] content-center items-center px-6 pb-14 pt-6 sm:px-10 lg:min-h-[730px] lg:grid-cols-2 lg:gap-12 lg:py-12">
              <div className="text-center lg:text-left">
                <p className="mb-4 hidden text-xs font-medium uppercase tracking-[0.16em] text-zinc-400 lg:block">
                  {t("landing.tagline")}
                </p>
                <h1 className="mx-auto max-w-[650px] text-balance text-[clamp(2.5rem,5.5vw,4.75rem)] font-semibold leading-[1.04] tracking-[-0.055em] lg:mx-0">
                  {t("landing.title")}
                </h1>
                <p className="mx-auto mt-5 max-w-lg text-base leading-7 text-zinc-500 sm:text-lg lg:mx-0">
                  {t("landing.description")}
                </p>
                <div className="mt-7">{downloadButton("hero")}</div>
                {!desktop && ios && <p className="mt-3 text-xs text-zinc-400">{t("landing.availability")}</p>}
              </div>
              <div className="mt-10 flex justify-center lg:mt-0">
                <div className="w-full max-w-[320px] lg:max-w-[clamp(270px,25vw,330px)]">
                  <EvaluationPreview playback="still" />
                </div>
              </div>
            </m.section>
          )}

          <AnalysisStory />
          <m.section {...entrance}
            data-landing-section="features"
            aria-labelledby="features-title"
            className="mx-auto max-w-[var(--page-max)] px-6 pb-[var(--feature-spacing)] pt-12 sm:px-10 sm:pt-20"
          >
            <div className="mb-14 text-center">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-zinc-400">
              {t("landing.introduction")}
            </p>
              <h2
                id="features-title"
                className="mt-4 text-4xl font-semibold leading-[1.1] tracking-[-0.045em] sm:text-5xl"
              >
                {t("landing.planTitle")}
              </h2>
            </div>
            <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-24">
              <div className="flex justify-center lg:justify-start">
                <ProgressPreview />
              </div>
              <div className="mx-auto w-full text-center lg:mx-0 lg:text-left">
                <p className="text-xs font-medium uppercase tracking-widest text-zinc-400">
              {t("landing.evaluation")}
            </p>
                <h3 className="mt-4 text-4xl font-semibold leading-[1.1] tracking-[-0.045em]">
                  {t("landing.scoreTitle")}
                </h3>
                <p className="mt-5 text-lg leading-8 text-zinc-500">
              {t("landing.scoreDescription")}
            </p>
                <EvaluationStats />
              </div>
            </div>
            <div className="mt-[calc(2*var(--feature-spacing))] grid items-center gap-10 lg:grid-cols-2 lg:gap-24">
              <div className="order-2 mx-auto w-full text-center lg:order-1 lg:mx-0 lg:text-left">
                <p className="text-xs font-medium uppercase tracking-widest text-zinc-400">
              {t("landing.protocol")}
            </p>
                <h3 className="mt-4 text-4xl font-semibold leading-[1.1] tracking-[-0.045em]">
                  {t("landing.directionTitle")}
                </h3>
                <p className="mt-5 text-lg leading-8 text-zinc-500">
              {t("landing.protocolDescription")}
            </p>
                <div className="mt-7">{downloadButton("features")}</div>
              </div>
              <div className={desktop ? "order-2 min-h-0 self-stretch overflow-auto [contain:size]" : "order-1 flex justify-center lg:order-2 lg:justify-end"}>
                {desktop ? <DesktopMemberPreview view="protocol" compact /> : <ProtocolPreview />}
              </div>
            </div>
          </m.section>

          <m.section {...entrance} data-landing-section="progress" aria-labelledby="progress-title" className="mx-auto grid max-w-[var(--page-max)] items-center gap-10 px-6 py-[var(--feature-spacing)] sm:px-10 lg:grid-cols-2 lg:gap-24">
            <div className={desktop ? "min-h-0 self-stretch overflow-auto [contain:size]" : "flex justify-center lg:justify-start"}>{desktop ? <DesktopMemberPreview view="progress" compact /> : <ProgressPreview />}</div>
            <div className="text-center lg:text-left">
              <p className="text-xs font-medium uppercase tracking-widest text-zinc-400">
              {t("landing.progress")}
            </p>
              <h2 id="progress-title" className="mt-4 text-4xl font-semibold leading-[1.1] tracking-[-.045em] sm:text-5xl">{t("landing.progressTitle")}</h2>
              <p className="mt-5 text-lg leading-8 text-zinc-500">
              {t("landing.progressDescription")}
            </p>
              <p className="mt-4 text-sm leading-6 text-zinc-400">
              {t("landing.progressPrivacy")}
            </p>
              <div className="mt-7">{downloadButton("progress")}</div>
            </div>
          </m.section>
          {!phone && <m.section {...entrance} data-landing-section="web_analysis" aria-labelledby="web-title" data-desktop-offer={desktop ? "" : undefined} className={desktop ? "py-[var(--feature-spacing)]" : "bg-[#f7f7f8] py-[var(--feature-spacing)]"}>
            <div className="mx-auto max-w-[var(--page-max)] px-6 sm:px-10">
              <WebCheckout embedded preview={preview} intro={
                <div className="text-center">
                  <p className="text-xs font-semibold uppercase tracking-[.16em] text-zinc-500">{t("landing.webEyebrow")}</p>
                  <h2 id="web-title" className="mt-4 text-balance text-3xl font-semibold tracking-[-.04em] sm:text-5xl">{t("landing.webTitle")}</h2>
                  <p className="mx-auto mt-4 max-w-2xl text-pretty text-base leading-7 text-zinc-500">{t("landing.webDescription")}</p>
                </div>
              } />
            </div>
          </m.section>}
        </main>
        <LandingFooter actions={downloadButton("footer")} />
      </div>
      <StickyMobileScan hero={hero} preferAppStore={ios} androidOnServer={android} onStart={() => trackDestination('web_analysis', 'sticky_scan')}
        onDownload={() => trackDestination('app_store', 'sticky_app_store')} />
    </LazyMotion>
  );
}

function LandingFooter({ actions }: { actions: ReactNode }) {
  const { t } = useTranslation();
  const entrance = useHomepageEntrance();
  return (
    <footer className={footerStyles.footer}
      onPointerMove={event => {
        if (event.pointerType !== "mouse") return;
        const footer = event.currentTarget;
        const { left, top } = footer.getBoundingClientRect();
        footer.style.setProperty("--cursor-x", `${event.clientX - left}px`);
        footer.style.setProperty("--cursor-y", `${event.clientY - top}px`);
        footer.dataset.cursor = "active";
      }}
      onPointerLeave={event => { delete event.currentTarget.dataset.cursor; }}
    >
      <div aria-hidden="true" className={footerStyles.tiles} />
      <div className="mx-auto max-w-[var(--page-max)] px-6 sm:px-10">
        <div className={footerStyles.content}>
          <LandingFaq />
          <m.section {...entrance} data-landing-section="final_cta" aria-labelledby="final-cta-title" className="text-center">
            <h2 id="final-cta-title" className="text-balance text-4xl font-semibold tracking-[-0.045em] sm:text-5xl">{t("landing.finalTitle")}</h2>
            <p className="mb-6 mt-4 text-pretty text-zinc-500">{t("landing.finalDescription")}</p>
            {actions}
          </m.section>
        </div>
        <div className={footerStyles.resources}>
          <span className="text-lg font-semibold tracking-tight text-zinc-950">Mogging</span>
          <FooterLinks className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-zinc-600" />
        </div>
      </div>
    </footer>
  );
}

function LandingFaq() {
  const { t } = useTranslation();
  const entrance = useHomepageEntrance();
  return (
          <m.section {...entrance}
            data-landing-section="faq"
            aria-labelledby="faq-title"
          >
            <h2
              id="faq-title"
              className="text-3xl font-semibold tracking-tight"
            >
              {t("landing.faqTitle")}
            </h2>
            <Accordion className="mt-4 divide-y divide-zinc-200/80">
              {[
                [
                  t("faq.free.question"),
                  t("faq.free.answer"),
                ],
                [
                  t("faq.evaluation.question"),
                  t("faq.evaluation.answer"),
                ],
                [
                  t("faq.public.question"),
                  t("faq.public.answer"),
                ],
                [
                  t("faq.devices.question"),
                  t("faq.devices.answer"),
                ],
              ].map(([question, answer], index) => (
                <AccordionItem key={question} value={index} className="py-4">
                  <h3><AccordionTrigger className="flex w-full items-center justify-between gap-6 text-left text-base font-medium"><span>{question}</span><AccordionChevron /></AccordionTrigger></h3>
                  <AccordionContent><p className="max-w-2xl pt-3 text-sm leading-7 text-zinc-500">{answer}</p></AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </m.section>
  );
}

export const getServerSideProps: GetServerSideProps<Props> = async ({
  req,
  res,
  query,
  locale,
  resolvedUrl,
}) => {
  const requestedPreview = query.landing_preview;
  const previewMatch = process.env.NODE_ENV !== "production" && typeof requestedPreview === "string"
    ? /^homepage(?:_v[34])?_([ab])$/.exec(requestedPreview)
    : null;
  const previewArm = previewMatch ? landingArms[previewMatch[1] === 'a' ? 0 : 1] : null;
  res.setHeader("Cache-Control", "private, no-store");
  const { getAuthSession } = await import('@/lib/auth/session')
  const session = previewArm ? null : await getAuthSession(req, res)
  if (typeof query.attribution_token === 'string') {
    const { resolveCreatorAttribution, setCreatorAttributionCookie } = await import('@/lib/creator/attribution');
    const referral = await resolveCreatorAttribution({ req: req as NextApiRequest, token: typeof query.attribution_token === 'string' ? query.attribution_token : null });
    if (referral?.creatorSlug) {
      setCreatorAttributionCookie(res as NextApiResponse, referral.token);
    }
  }
  const localized = Boolean(locale && locale !== "en");
  const automated = /bot\b|crawler|spider|slurp|facebookexternalhit|bingpreview|headlesschrome|lighthouse/i.test(req.headers["user-agent"] ?? "");
  const userAgent = req.headers['user-agent'] ?? '';
  const phoneEntry = !automated && isPhoneUserAgent(userAgent, req.headers['sec-ch-ua-mobile']?.toString());
  const ios = /iPhone|iPod|iPad|Macintosh.*Mobile/i.test(userAgent);
  const browser = webRequestContext(userAgent).browser_family;
  const socialBrowser = browser === 'tiktok' || browser === 'instagram';
  const socialOrigin = query.store_entry === 'home-tiktok' ? 'tiktok' : query.store_entry === 'home-instagram' ? 'instagram' : null;
  const measure = !userAgent.includes('Mogging-QA');
  if (socialOrigin && ios && !socialBrowser && !automated && !previewArm && !query.checkout && !query.login && !query.next) {
    const destination = installCampaignUrl(appStoreUrl, query.install ?? '1');
    const campaign = homepageHandoffCampaign(query.store_entry);
    if (destination && campaign) {
      if (measure) await recordServerEvent({
        eventName: 'app_store_redirected', source: `website_${socialOrigin}_handoff`,
        properties: { path: '/', device_platform: 'ios', browser_family: browser, destination: 'app_store', placement: `homepage_${socialOrigin}`, campaign_id: campaign },
      });
      return { redirect: { destination: tagAppStoreUrl(destination, campaign), permanent: false } };
    }
  }
  if (session?.user?.id) {
    const destination = signedInHomepagePath(query)
    if (destination) return { redirect: { destination, permanent: false } }
  }
  const android = isAndroidDevice(userAgent, req.headers['sec-ch-ua-platform']?.toString());
  const webEntry = mobileWebEntryPath(query);
  const handoff = phonePwaEntryPath(query);
  const redirect = phoneEntry && !previewArm && handoff !== '/analysis';
  const cookie = req.cookies[LANDING_COOKIE];
  const saved = parseLandingAssignment(cookie);
  if (redirect) return { redirect: { destination: handoff, permanent: false } };

  const acquire = !session?.user?.id && !automated && !previewArm && !query.checkout && !query.login && !query.next;
  const acquireOnPhone = acquire && phoneEntry && (ios || android);
  const tiktok = acquireOnPhone && browser === 'tiktok';
  const openStoreFromScan = ios && query.store_entry === 'analysis' && query.install === 'face-analysis';
  const installUrl = ios && acquire ? installCampaignUrl(appStoreUrl, query.install) : null;
  if (acquireOnPhone &&
    ((browser === 'tiktok' && !openStoreFromScan) || (browser === 'instagram' && (!installUrl || socialOrigin)))) {
    const source = typeof query.utm_source === 'string' ? query.utm_source : browser;
    const inAppWebUrl = mobileWebEntryPath({ ...query, utm_source: source }, true);
    if (measure) await recordServerEvent({
      eventName: 'attribution_diagnostic',
      source: `website_${browser}_handoff`,
      properties: { path: '/', surface: 'landing', device_platform: ios ? 'ios' : 'android', browser_family: browser, action: `${browser}_web_entry_viewed`, placement: `${browser}_home_web_entry` },
    });
    return { props: { assignment: null, preview: false, phoneEntry, ios, android, storeHandoff: false, tiktokHandoffHref: null, inAppWebEntry: browser, webEntry: inAppWebUrl } };
  }
  if (acquire && android) return { redirect: { destination: webEntry, permanent: false } };
  if (acquire && ios) {
    const campaign = query.store_entry === 'analysis' ? homepageHandoffCampaign(query.store_entry) : undefined;
    if (tiktok && openStoreFromScan) {
      const tiktokHandoffHref = homepageBrowserHandoff(resolvedUrl, 'tiktok');
      if (measure) await recordServerEvent({ eventName: 'attribution_diagnostic', source: 'website_tiktok_handoff',
        properties: { path: '/', device_platform: 'ios', browser_family: 'tiktok', action: 'tiktok_instructions_served', placement: 'analysis_tiktok', campaign_id: campaign } });
      return { props: { assignment: null, preview: false, phoneEntry, ios, android, storeHandoff: false, tiktokHandoffHref, webEntry } };
    }
    if (installUrl && (campaign || /iPhone|iPod/i.test(userAgent))) {
      if (campaign && measure) {
        await recordServerEvent({ eventName: 'app_store_redirected', source: 'website_tiktok_handoff',
          properties: { path: '/', device_platform: 'ios', browser_family: browser, destination: 'app_store', placement: 'analysis_tiktok', campaign_id: campaign } });
      }
      return { redirect: { destination: campaign ? tagAppStoreUrl(installUrl, campaign) : installUrl, permanent: false } };
    }
  }
  const storeHandoff = acquireOnPhone && /iPhone|iPod/i.test(userAgent)
    && req.cookies['mogging.homepage.destination'] !== 'web';
  let assignment: LandingAssignment | null = null;

  if (previewArm && !localized) {
    assignment = { id: crypto.randomUUID(), arm: previewArm };
  } else if (!previewArm && !automated && !redirect) {
    assignment = saved?.arm === DEFAULT_LANDING_ARM ? saved
      : { id: crypto.randomUUID(), arm: DEFAULT_LANDING_ARM };
  }

  if (assignment && !previewArm) {
    const cookieValue = serializeLandingAssignment(assignment);
    if (cookie !== cookieValue) {
      const previous = res.getHeader("Set-Cookie")
      const cookies = Array.isArray(previous) ? previous : previous ? [String(previous)] : []
      res.setHeader("Set-Cookie", [...cookies, `${LANDING_COOKIE}=${cookieValue}; Path=/; Max-Age=7776000; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`]);
    }
  }
  return { props: { assignment, preview: Boolean(previewArm) || automated, phoneEntry, ios, android,
    storeHandoff, tiktokHandoffHref: null, webEntry } };
};

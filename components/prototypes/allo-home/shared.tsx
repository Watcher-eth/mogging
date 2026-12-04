import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { useTranslation } from 'react-i18next'
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useInView } from 'motion/react'
import * as m from 'motion/react-m'
import { AppleMark } from '@/components/landing/evaluation-choices'
import { useAndroidDevice } from '@/components/landing/android-download'
import { EvaluationStats } from '@/components/landing/evaluation-stats'
import { EvaluationPreview, ProgressPreview, ProtocolPreview } from '@/components/landing/mobile-preview'
import { ReportPortraitDemo, measurementExamples } from '@/components/landing/analysis-story'
import { Accordion, AccordionChevron, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { MoggingIcon } from '@/components/ui/mogging-icon'
import { FooterLinks } from '@/components/app/public-footer'
import { Button } from '@/components/ui/button'
import { BorderBeam } from '@/components/ui/border-beam'
import { ArrowRight, Globe2, Pause, Play, ScanFace } from '@/components/ui/mogging-glyphs'
import footerStyles from '@/components/landing/landing-footer.module.css'
import { usePhoneLayout } from '@/hooks/use-phone-layout'
import { appStoreUrl } from '@/lib/seo'
import styles from './home.module.css'

export const chapters = [
  { id: 'evaluation', short: 'Evaluation', label: 'landing.evaluation', title: 'landing.scoreTitle', description: 'landing.scoreDescription', icon: 'scan' },
  { id: 'protocol', short: 'Protocol', label: 'landing.protocol', title: 'landing.directionTitle', description: 'landing.protocolDescription', icon: 'protocol' },
  { id: 'progress', short: 'Progress', label: 'landing.progress', title: 'landing.progressTitle', description: 'landing.progressDescription', icon: 'progress' },
] as const
export type Chapter = typeof chapters[number]['id']
export type TrackDestination = (destination: 'app_store' | 'web_analysis', placement: string) => void
const faq = ['free', 'evaluation', 'public', 'devices', 'cancel'] as const

const MemberPreview = dynamic(() => import('@/components/landing/desktop-member-preview').then(module => module.DesktopMemberPreview))
const ReportMetricDemo = dynamic(() => import('@/components/landing/analysis-story').then(module => module.ReportMetricDemo), { ssr: false })
const previewDate = Date.UTC(2026, 10, 16, 12)

function AppStoreRating() {
  const score = 4.7
  const count = 334

  return <a className={styles.rating} href={appStoreUrl} aria-label={`${score} out of 5, ${count} ratings on the App Store`}>
    <strong>{score}</strong>
    <span className={styles.ratingStars} aria-hidden="true">
      ★★★★★
      <span style={{ width: `${score / 5 * 100}%` }}>★★★★★</span>
    </span>
    <span>{count}</span>
  </a>
}

const subscribeToIOS = () => () => {}
const isIOS = () => /iPhone|iPad|iPod|Macintosh.*Mobile/i.test(navigator.userAgent)
const notIOS = () => false

function EvaluationAction({ className = styles.chapterAction, webLabel = 'Start your analysis', track, storeHref = appStoreUrl }: { className?: string; webLabel?: string; storeHref?: string; track?: (destination: 'app_store' | 'web_analysis') => void }) {
  const phone = usePhoneLayout(false)
  const ios = useSyncExternalStore(subscribeToIOS, isIOS, notIOS)

  return <Button asChild className={`${className} min-h-12 rounded-full motion-reduce:transform-none`}>
    {phone && ios
      ? <a href={storeHref} onClick={() => track?.('app_store')}><AppleMark />Open App Store</a>
      : <Link href="/analysis?start=1" prefetch={false} onClick={() => track?.('web_analysis')}><ScanFace aria-hidden="true" />{webLabel}</Link>}
  </Button>
}

function HomepageChoices({ placement, trackDestination, storeHref = appStoreUrl }: { storeHref?: string; placement: 'hero' | 'footer'; trackDestination?: TrackDestination }) {
  const { t } = useTranslation()
  const phone = usePhoneLayout(false)
  const android = useAndroidDevice()
  const ios = useSyncExternalStore(subscribeToIOS, isIOS, notIOS)
  const beam = placement === 'footer' && !phone
  const pill = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-3 py-2 text-center text-xs font-semibold sm:px-5 sm:text-sm'
  const primary = 'bg-zinc-950 text-white hover:bg-zinc-800'
  const secondary = 'border border-zinc-300 bg-white text-zinc-950 hover:bg-zinc-100'
  const download = !android ? <a href={storeHref} onClick={() => trackDestination?.('app_store', placement)}
        className={`${pill} ${phone ? primary : secondary} relative`}>
          <AppleMark />{ios ? 'Open App Store' : t('landing.download')}
          {beam && <BorderBeam size={42} duration={5} colorFrom="#737373" colorTo="#e5e5e5" className="motion-reduce:hidden" />}
        </a>
      : null
  const downloadFirst = phone && Boolean(download)
  return <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 sm:gap-3">
    {downloadFirst && <>{download}<span className="text-xs text-zinc-500">or</span></>}
    <Link href="/analysis" prefetch={false} onClick={() => trackDestination?.('web_analysis', placement)}
      className={`${pill} ${downloadFirst ? secondary : primary}`}>
      <ScanFace className="size-4 shrink-0" aria-hidden="true" />Start now
    </Link>
    {!downloadFirst && download}
  </div>
}

function GoalBranch() {
  return <svg viewBox="0 0 24 46" aria-hidden="true" fill="none">
    <path d="M21 42C9 36 5 23 7 7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M7 11C2 8 4 3 8 1c2 4 2 7-1 10Zm0 8C1 19 0 15 1 11c4 0 7 4 6 8Zm2 8c-6 1-9-2-9-6 5-1 8 2 9 6Zm4 8c-6 3-10 1-11-3 4-2 9 0 11 3Zm7 6c-5 5-10 3-12 0 4-3 9-3 12 0ZM7 17c0-5 3-7 7-7 1 5-2 8-7 7Zm2 9c-1-5 2-8 6-9 2 5-1 9-6 9Zm4 8c-2-5 0-9 4-11 3 4 2 9-4 11Zm6 6c-3-4-2-8 1-11 4 3 4 8-1 11Z" fill="currentColor" />
  </svg>
}

function LaurelLabel({ children }: { children: ReactNode }) {
  return <p className={`${styles.eyebrow} ${styles.laurelLabel}`}>
    <GoalBranch /><span>{children}</span><GoalBranch />
  </p>
}

export function Intro({ handoff, trackDestination, storeHref }: { handoff?: ReactNode; trackDestination?: TrackDestination; storeHref?: string }) {
  const { t, i18n } = useTranslation()
  const lede = i18n.resolvedLanguage === 'en'
    ? 'Better skin. More confidence. Scan your face and get a plan built for you.'
    : t('landing.description')
  return <header className={styles.intro}>
    <LaurelLabel>{t('landing.tagline')}</LaurelLabel>
    <h1>{t('landing.title')}</h1>
    <p className={styles.lede}>{lede}</p>
    {handoff ?? <>
      <div className={styles.actions}><HomepageChoices storeHref={storeHref} placement="hero" trackDestination={trackDestination} /></div>
      <AppStoreRating />
    </>}
  </header>
}

const revealStart = { opacity: .18, y: 18 }
const revealEnd = { opacity: 1, y: 0 }

export function Reveal({ children, className, hero = false, decorative = false }: { children?: ReactNode; className?: string; hero?: boolean; decorative?: boolean }) {
  return <m.div className={`${styles.reveal} ${className ?? ''}`}
    aria-hidden={decorative || undefined}
    initial={revealStart}
    animate={hero ? revealEnd : undefined}
    whileInView={hero ? undefined : revealEnd}
    viewport={{ once: true, margin: '0px 0px -64px 0px' }}
    transition={{ duration: .28, ease: [.23, 1, .32, 1] }}>
    {children}
  </m.div>
}

export function ChapterCopy({ id, trackDestination, storeHref }: { id: Chapter; trackDestination?: TrackDestination; storeHref?: string }) {
  const { t } = useTranslation()
  const chapter = chapters.find(item => item.id === id)!
  return <div className={styles.chapterCopy}>
    <p className={styles.eyebrow}><MoggingIcon name={chapter.icon} size={16} />{t(chapter.label)}</p>
    <h2>{t(chapter.title)}</h2>
    <p className={styles.body}>{t(chapter.description)}</p>
    {id === 'evaluation' ? <><EvaluationStats /><EvaluationAction storeHref={storeHref} track={destination => trackDestination?.(destination, 'features')} /></> : id === 'progress' ? <p className={styles.privacy}>{t('landing.progressPrivacy')}</p> : null}
  </div>
}

export function PhoneSimulator({ id, interactive = false, liftProgress = false }: { id: Chapter; interactive?: boolean; liftProgress?: boolean }) {
  const [paused, setPaused] = useState(false)
  return <div className={styles.phone}>
    {id === 'evaluation' ? <EvaluationPreview playback={interactive ? 'auto' : 'still'} /> : id === 'protocol' ? <ProtocolPreview /> : <ProgressPreview liftGauge={liftProgress && !paused} />}
    {id === 'progress' && liftProgress && <button type="button" className={styles.progressPause}
      aria-label={paused ? 'Resume progress animation' : 'Pause progress animation'}
      onClick={() => setPaused(value => !value)}>
      {paused ? <Play size={16} /> : <Pause size={16} />}
    </button>}
  </div>
}

export function ProductPreview({ id }: { id: Chapter }) {
  const phone = usePhoneLayout(false)
  return id === 'evaluation' || phone ? <PhoneSimulator id={id} interactive /> :
    <div className={styles.memberSurface}><MemberPreview view={id} now={previewDate} /></div>
}

export function MeasureProof() {
  const [selected, setSelected] = useState(0)
  const metric = measurementExamples[selected]
  return <section className={`${styles.section} ${styles.measureSection} homepage-grid`} id="measurements" aria-labelledby="proof-title">
    <Reveal className={styles.ruler} decorative />
    <Reveal className={styles.measureIntro}>
      <LaurelLabel>Look closer</LaurelLabel>
      <h2 id="proof-title">Every measurement.<br />A little more context.</h2>
      <p className={styles.body}>See the points and proportions behind your report.</p>
    </Reveal>
    <Reveal className={styles.proof}>
      <div className={styles.proofPhoto}><ReportPortraitDemo category={metric.category} narration={metric.narration} metricId={metric.feature.id} /></div>
      <div className={styles.proofTools}>
        <div role="group" aria-label="Explore a measurement" className={styles.featureTabs}>
          {measurementExamples.map((item, index) => <button key={item.title} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>{item.title}</button>)}
        </div>
        <div className={styles.proofChart}><ReportMetricDemo metric={metric.feature} fullWidth /></div>
        <p className={styles.body} aria-live="polite">{metric.description}</p>
        <p className={styles.reference}>{metric.reference}</p>
      </div>
    </Reveal>
  </section>
}

const portraitRows = [
  [
    '/landing/selfies/train-window.webp',
    '/landing/selfies/timothee-chalamet.webp',
    '/landing/selfies/kitchen-window.webp',
    '/landing/selfies/sidewalk.webp',
    '/landing/selfies/brad-pitt.webp',
  ],
  [
    '/landing/selfies/bookshop.webp',
    '/landing/report-city-portrait.webp',
    '/landing/selfies/apartment.webp',
    '/creator/people/jordan-barrett.webp',
    '/landing/selfies/park.webp',
  ],
]

function PortraitRows() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: .15 })
  const [paused, setPaused] = useState(false)

  return <>
    <div className={styles.portraitRows} aria-hidden="true" data-running={inView && !paused} ref={ref}>
      {portraitRows.map(row => <div key={row[0]} className={styles.portraitRow}>
        {[0, 1].map(copy => <div key={copy} className={styles.portraitStrip}>
          {row.map(src => <div key={src} className={styles.portraitCard}>
            <Image src={src} alt="" fill sizes="(max-width: 660px) 144px, (max-width: 1260px) 21vw, 264px" />
          </div>)}
        </div>)}
      </div>)}
    </div>
    <button type="button" className={styles.portraitPause}
      aria-label={paused ? 'Resume portrait animation' : 'Pause portrait animation'}
      onClick={() => setPaused(value => !value)}>
      {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
    </button>
  </>
}

export function End({ trackDestination, storeHref }: { trackDestination?: TrackDestination; storeHref?: string }) {
  const { t } = useTranslation()
  const phone = usePhoneLayout(false)
  return <>
    <section className={styles.webSection} data-landing-section="web_analysis" aria-labelledby="web-title">
      <PortraitRows />
      <Reveal className={`${styles.section} ${styles.webCopy} homepage-grid`}>
        <h2 id="web-title">Discover your potential.</h2>
        <p className={`${styles.body} ${styles.communityLine}`}>
          Join 1000s of others around the <Globe2 size={18} aria-hidden="true" /><span className="sr-only">world.</span>
        </p>
        <Button asChild className="mt-7 min-h-12 gap-3 rounded-full px-5 motion-reduce:transform-none">
          <Link href="/analysis?start=1" prefetch={false} onClick={() => trackDestination?.('web_analysis', 'final_cta')}>
            <ScanFace aria-hidden="true" />Start your analysis<ArrowRight aria-hidden="true" />
          </Link>
        </Button>
        <AppStoreRating />
      </Reveal>
    </section>

    <footer className={`${footerStyles.footer} ${styles.previewFooter}`} role="contentinfo"
      onPointerMove={event => {
        if (event.pointerType !== 'mouse') return
        const footer = event.currentTarget
        const { left, top } = footer.getBoundingClientRect()
        footer.style.setProperty('--cursor-x', `${event.clientX - left}px`)
        footer.style.setProperty('--cursor-y', `${event.clientY - top}px`)
        footer.dataset.cursor = 'active'
      }}
      onPointerLeave={event => { delete event.currentTarget.dataset.cursor }}>
      <div aria-hidden="true" className={`${footerStyles.tiles} ${styles.footerPattern}`} />
      <div className="public-frame public-gutters homepage-grid">
        <div className={`${footerStyles.content} ${styles.footerContent}`}>
          <section className={styles.faq} data-landing-section="faq" aria-labelledby="faq-title">
            <Reveal>
              <h2 id="faq-title">{t('landing.faqTitle')}</h2>
              <Accordion className={styles.answers}>
                {faq.map((topic, index) => <AccordionItem key={topic} value={index}>
                  <h3><AccordionTrigger className={styles.question}><span>{t(`faq.${topic}.question`)}</span><AccordionChevron /></AccordionTrigger></h3>
                  <AccordionContent><p className={styles.answer}>{t(`faq.${topic}.answer`)}</p></AccordionContent>
                </AccordionItem>)}
              </Accordion>
            </Reveal>
          </section>
          <section className={styles.close} data-landing-section="final_cta" aria-labelledby="start-title">
            <Reveal className={styles.closeLayout}>
              <div>
                <h2 id="start-title">Start here.</h2>
                <p className={styles.body}>{phone ? 'Run your first analysis.' : 'Continue in the app.'}</p>
              </div>
              {phone
                ? <EvaluationAction storeHref={storeHref} className={styles.closeAction} webLabel="Start now" track={destination => trackDestination?.(destination, 'footer')} />
                : <div className={styles.actions}><HomepageChoices storeHref={storeHref} placement="footer" trackDestination={trackDestination} /></div>}
            </Reveal>
          </section>
        </div>
        <div className={`${footerStyles.resources} ${styles.footerResources}`}>
          <span className="text-lg font-semibold tracking-tight text-zinc-950">Mogging</span>
          <FooterLinks className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-zinc-600" />
        </div>
      </div>
    </footer>
  </>
}

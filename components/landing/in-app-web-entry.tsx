import { LazyMotion, domAnimation, m, useReducedMotion } from 'motion/react'
import dynamic from 'next/dynamic'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Globe2 } from '@/components/ui/mogging-glyphs'
import { flushWebAnalytics, trackWebEvent } from '@/lib/analytics/client'
import { homepageBrowserHandoff, type SocialInAppBrowser } from '@/lib/homepage-routing'
import styles from './in-app-web-entry.module.css'

const ScanToReportPreview = dynamic(() => import('./scan-to-report-preview').then(module => module.ScanToReportPreview))

// U.S. App Store storefront, verified December 4, 2026.
const appStoreRating = 4.3
const arrowStroke = { duration: 0.72, delay: 0.18, ease: 'easeOut' } as const
const arrowTip = { duration: 0.24, delay: 0.68, ease: 'easeOut' } as const

function BrowserMenuGuide() {
  const reducedMotion = useReducedMotion()
  const hiddenStroke = reducedMotion ? false : { pathLength: 0, opacity: 0 }
  const drawnStroke = { pathLength: 1, opacity: 1 }
  return <div className={styles.browserGuide}>
    <svg className={styles.browserArrow} viewBox="0 0 72 60" fill="none" stroke="currentColor" strokeWidth="3.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <m.path d="M6 53C27 55 44 41 54 24C59 16 62 11 66 6"
        initial={hiddenStroke} animate={drawnStroke} transition={reducedMotion ? { duration: 0 } : arrowStroke} />
      <m.path d="M52 9Q60 7 66 6Q65 12 66 20"
        initial={hiddenStroke} animate={drawnStroke} transition={reducedMotion ? { duration: 0 } : arrowTip} />
    </svg>
    <span className={styles.browserGuideStep}>Tap the three dots, then</span>
    <span className={styles.browserGuideLabel}>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.35" aria-hidden="true">
        <circle cx="10" cy="10" r="8.1" />
        <path d="m13.9 6.1-2 5.8-5.8 2 2-5.8 5.8-2Z" strokeLinejoin="round" />
      </svg>
      <span>Press <strong>“Open in Browser”</strong></span>
    </span>
  </div>
}

export function InAppWebEntry({ href, browser, ios }: { href: string; browser: SocialInAppBrowser; ios: boolean }) {
  const tiktok = browser === 'tiktok'
  const placement = `${browser}_home_web_entry`
  const landingVariant = tiktok ? 'scan_report_browser_menu' : 'scan_report_scroll'
  useEffect(() => {
    if (ios) {
      // The app menu opens the current URL in the external browser.
      const { pathname, search, hash } = window.location
      const current = pathname + search + hash
      const handoff = homepageBrowserHandoff(current, browser)
      if (handoff !== current) window.history.replaceState(window.history.state, '', handoff)
    }
    trackWebEvent('landing_viewed', { path: '/', surface: 'landing', placement, browser_family: browser, variant: landingVariant })
  }, [browser, ios, placement, landingVariant])
  const rating = <span className={styles.rating} aria-label={`${appStoreRating} out of 5 on the U.S. App Store`}>
    <strong>{appStoreRating}</strong>
    <span className={styles.stars} aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => {
        const fill = Math.min(100, Math.max(0, Math.round((appStoreRating - index) * 100)))
        return <span key={index} className={styles.star}>★<span style={{ width: `${fill}%` }}>★</span></span>
      })}
    </span>
  </span>
  return <LazyMotion features={domAnimation}><div className={styles.page}>
    <header className={tiktok ? `${styles.header} ${styles.tiktokHeader}` : styles.header}>
      <span className="mogging-wordmark">Mogging.com</span>
      {tiktok ? <BrowserMenuGuide /> : rating}
    </header>
    <main className={tiktok ? `${styles.entry} ${styles.tiktokEntry}` : styles.entry} aria-labelledby="in-app-web-title">
      <div className={styles.preview} inert>
        <ScanToReportPreview />
      </div>
      <div className={styles.content}>
        {tiktok && <div className={styles.titleRating}>{rating}</div>}
        <h1 id="in-app-web-title">See your face in detail</h1>
        <p>Start with a selfie. Get a face report and a personal Protocol on iOS or in your browser.</p>
        {!tiktok && <Button asChild className="min-h-14 w-full rounded-full bg-zinc-950 px-6 text-base text-white hover:bg-zinc-800 [&_svg]:size-5">
          <a href={href} onClick={() => {
            trackWebEvent('landing_cta_clicked', {
              path: '/', surface: 'landing', destination: 'web_analysis', placement, browser_family: browser, variant: landingVariant,
            })
            void flushWebAnalytics()
          }}><Globe2 />Continue on Web</a>
        </Button>}
      </div>
    </main>
  </div></LazyMotion>
}

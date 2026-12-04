import { LazyMotion, domAnimation } from 'motion/react'
import dynamic from 'next/dynamic'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Globe2 } from '@/components/ui/mogging-glyphs'
import { flushWebAnalytics, trackWebEvent } from '@/lib/analytics/client'
import styles from './in-app-web-entry.module.css'

const ScanToReportPreview = dynamic(() => import('./scan-to-report-preview').then(module => module.ScanToReportPreview))

// U.S. App Store storefront, verified December 4, 2026.
const appStoreRating = 4.3

export type InAppWebEntryBrowser = 'tiktok' | 'instagram'

const landingVariant = 'scan_report_scroll'

export function InAppWebEntry({ href, browser }: { href: string; browser: InAppWebEntryBrowser }) {
  const placement = `${browser}_home_web_entry`
  useEffect(() => {
    trackWebEvent('landing_viewed', { path: '/', surface: 'landing', placement, browser_family: browser, variant: landingVariant })
  }, [browser, placement])
  return <div className={styles.page}>
    <header className={styles.header}>
      <span className="mogging-wordmark">Mogging.com</span>
      <span className={styles.rating} role="img" aria-label={`${appStoreRating} out of 5 on the U.S. App Store`}>
        <strong>{appStoreRating.toFixed(1)}</strong>
        <span className={styles.stars} aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => {
            const fill = Math.min(100, Math.max(0, Math.round((appStoreRating - index) * 100)))
            return <span key={index} className={styles.star}>★<span style={{ width: `${fill}%` }}>★</span></span>
          })}
        </span>
      </span>
    </header>
    <main className={styles.entry} aria-labelledby="in-app-web-title">
      <div className={styles.preview} inert>
        <LazyMotion features={domAnimation}><ScanToReportPreview /></LazyMotion>
      </div>
      <div className={styles.content}>
        <h1 id="in-app-web-title">See your face in detail</h1>
        <p>Start with a selfie. Get a face report and a personal Protocol on iOS or in your browser.</p>
        <Button asChild className="min-h-14 w-full rounded-full bg-zinc-950 px-6 text-base text-white hover:bg-zinc-800 [&_svg]:size-5">
          <a href={href} onClick={() => {
            trackWebEvent('landing_cta_clicked', {
              path: '/', surface: 'landing', destination: 'web_analysis', placement, browser_family: browser, variant: landingVariant,
            })
            void flushWebAnalytics()
          }}><Globe2 />Continue on Web</a>
        </Button>
      </div>
    </main>
  </div>
}

import { LazyMotion, domAnimation } from 'motion/react'
import { EvaluationPreview } from '@/components/landing/mobile-preview'
import { Button } from '@/components/ui/button'
import { Globe2 } from '@/components/ui/mogging-glyphs'
import { flushWebAnalytics, trackWebEvent } from '@/lib/analytics/client'
import styles from './tiktok-web-entry.module.css'

export function TikTokWebEntry({ href }: { href: string }) {
  return <main className={styles.page} aria-labelledby="tiktok-web-title">
    <div className={styles.preview} inert>
      <LazyMotion features={domAnimation}><EvaluationPreview playback="still" /></LazyMotion>
    </div>
    <div className={styles.content}>
      <h1 id="tiktok-web-title">See your face in detail</h1>
      <p>Start with a selfie. Get a face report and a personal Protocol, right in your browser.</p>
      <Button asChild className="min-h-14 w-full rounded-full bg-zinc-950 px-6 text-base text-white hover:bg-zinc-800 [&_svg]:size-5">
        <a href={href} onClick={() => {
          trackWebEvent('landing_cta_clicked', {
            path: '/', surface: 'landing', destination: 'web_analysis', placement: 'tiktok_home_web_entry', browser_family: 'tiktok',
          })
          void flushWebAnalytics()
        }}><Globe2 />Continue on Web</a>
      </Button>
    </div>
  </main>
}

import type { ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ChapterCopy, chapters, End, Intro, MeasureProof, PhoneSimulator, Reveal, type TrackDestination } from './shared'
import styles from './home.module.css'

function ShowcaseHero({ handoff, trackDestination, storeHref }: { handoff?: ReactNode; trackDestination?: TrackDestination; storeHref?: string }) {
  const intro = <Intro storeHref={storeHref} trackDestination={trackDestination} handoff={handoff} />
  const report = <PhoneSimulator id="evaluation" interactive={!handoff} />
  return <section className={styles.showHero}>
    <div className={`${styles.section} ${styles.showHeroInner} ${handoff ? styles.handoffHero : ''} homepage-grid`}>
      {handoff ? intro : <Reveal hero>{intro}</Reveal>}
      {handoff ? <div className={styles.heroPhone}>{report}</div> : <Reveal hero className={styles.heroPhone}>{report}</Reveal>}
    </div>
  </section>
}

export function TikTokShowcase({ children }: { children: ReactNode }) {
  return <main className={`${styles.page} ${styles.showcase}`}><ShowcaseHero handoff={children} /></main>
}

export function Showcase({ sections, trackDestination, storeHref }: { sections?: Ref<HTMLDivElement>; trackDestination?: TrackDestination; storeHref?: string }) {
  const { t } = useTranslation()
  return <div ref={sections} role={sections ? "main" : undefined} className={`${styles.page} ${styles.showcase}`}>
    <ShowcaseHero storeHref={storeHref} trackDestination={trackDestination} />

    <section className={`${styles.section} ${styles.evaluationStrip} homepage-grid`} data-landing-section="features" aria-label={t('landing.evaluation')}>
      <Reveal><ChapterCopy id="evaluation" storeHref={storeHref} trackDestination={trackDestination} /></Reveal>
    </section>
    <MeasureProof />

    <div className={styles.suites}>
      <div className={`${styles.section} homepage-grid`}>
        {chapters.slice(1).map(({ id }) => <section key={id} className={styles.showProduct} data-feature={id} id={id} data-landing-section={id}>
          <Reveal><ChapterCopy id={id} /></Reveal>
          <Reveal className={styles.scene}><PhoneSimulator id={id} liftProgress={id === 'progress'} /></Reveal>
        </section>)}
      </div>
    </div>
    <End storeHref={storeHref} trackDestination={trackDestination} />
  </div>
}

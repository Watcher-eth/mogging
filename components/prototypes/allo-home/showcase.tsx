import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { ChapterCopy, chapters, End, Intro, MeasureProof, PhoneSimulator, Reveal, type TrackDestination } from './shared'
import styles from './home.module.css'

export function Showcase({ sections, trackDestination, storeHref }: { sections?: Ref<HTMLDivElement>; trackDestination?: TrackDestination; storeHref?: string }) {
  const { t } = useTranslation()
  return <div ref={sections} role={sections ? "main" : undefined} className={`${styles.page} ${styles.showcase}`}>
    <section className={styles.showHero}>
      <div className={`${styles.section} ${styles.showHeroInner} homepage-grid`}>
        <Reveal hero><Intro storeHref={storeHref} trackDestination={trackDestination} /></Reveal>
        <Reveal hero className={styles.heroPhone}><PhoneSimulator id="evaluation" interactive /></Reveal>
      </div>
    </section>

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

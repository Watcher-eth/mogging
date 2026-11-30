import { useSystemReducedMotion } from '@/hooks/use-system-reduced-motion'
import { Fragment, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { TextMorph } from 'torph/react'
import { CoursePortrait } from '@/components/courses/course-portrait'
import { AccordionContent, Disclosure, DisclosureSummary } from '@/components/ui/accordion'
import { KateResearchNotice } from '@/components/courses/kate-tolo-case'
import { LessonStagePicker, MemberLessonMedia } from '@/components/courses/member-lesson-media'
import { Check } from '@/components/ui/mogging-glyphs'
import { courseStudyFor, kateProtocolPhotoFor, kateToloCase, type CourseLesson } from '@/lib/courses/originals'
import { originalArtwork } from '@/components/courses/originals'

const toneLabels = ['More visible redness', 'More even tone'] as const
const toneNotes = ['Follow the outline over the cheek. Skin texture, lighting and expression are held constant.', 'Watch the warmth of the cheek change while the face geometry stays fixed. This is an illustration of tone.'] as const
const tabLabels = { lesson: 'Lesson', practice: 'Practice', sources: 'Sources' } as const
type Tab = keyof typeof tabLabels
const easing = [.22, 1, .36, 1] as const
const articleCopy = {
  quiet: { opacity: .65, y: 8 },
  visible: { opacity: 1, y: 0 },
}

function ArticleSection({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reduced = useSystemReducedMotion()
  return (
    <motion.section className={`member-editorial-section ${className}`}
      initial={reduced ? false : 'quiet'}
      whileInView="visible" viewport={{ once: true, amount: .12 }}
      variants={{ quiet: { opacity: .72, y: 10 }, visible: { opacity: 1, y: 0, transition: { duration: reduced ? 0 : .36, ease: easing, staggerChildren: reduced ? 0 : .065 } } }}>
      {children}
    </motion.section>
  )
}

function CaptureChecklist({ lesson }: { lesson: CourseLesson }) {
  const [checked, setChecked] = useState<number[]>([])
  const reduced = useSystemReducedMotion()
  return (
    <div className="member-editorial-checklist">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={originalArtwork(lesson.id)} alt="Three reference photographs being compared before choosing a baseline" />
      <div className="member-editorial-checklist-body">
        <div className="member-editorial-checklist-header">
          <h3>{lesson.guide.title}</h3>
          <span aria-live="polite"><TextMorph respectReducedMotion>{checked.length}</TextMorph> / {lesson.controls.length}</span>
        </div>
        {lesson.controls.map((label, i) => {
          const done = checked.includes(i)
          return (
            <motion.button key={label} whileTap={{ scale: .985 }} type="button" aria-pressed={done}
              onClick={() => setChecked(previous => done ? previous.filter(value => value !== i) : [...previous, i])}>
              <motion.span initial={false} animate={{ scale: done ? 1 : .94 }} transition={{ duration: reduced ? 0 : .2 }} className="member-editorial-check">
                {done && <Check size={13} />}
              </motion.span>
              <span><b>{label}</b><small>{lesson.captions[i]}</small></span>
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}

function LessonSteps({ lesson, showImage = true }: { lesson: CourseLesson; showImage?: boolean }) {
  const [step, setStep] = useState(0)
  const value = lesson.guide.values?.[step]
  return (
    <div className="member-lesson-still">
      {showImage && (lesson.guide.portrait ? <CoursePortrait visual={lesson.guide.portrait} step={step} /> :
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={originalArtwork(lesson.id)} alt="" />)}
      <LessonStagePicker title={lesson.guide.title} labels={lesson.controls} phase={step} onSelect={setStep} />
      <p className="member-study-detail" aria-live="polite">
        {value && <strong className="member-lesson-reading-value"><TextMorph respectReducedMotion>{value}</TextMorph></strong>}
        <TextMorph respectReducedMotion>{lesson.captions[step]}</TextMorph>
      </p>
    </div>
  )
}

function LessonVisual({ lesson, editorial }: { lesson: CourseLesson; editorial: boolean }) {
  const study = courseStudyFor(lesson.id)
  const isTone = lesson.id === 'tolo-scan'
  if (study) return <MemberLessonMedia study={study} labels={isTone ? toneLabels : lesson.controls} descriptions={isTone ? toneNotes : lesson.captions} />
  if (editorial && lesson.guide.kind === 'checklist') return <CaptureChecklist lesson={lesson} />
  return <LessonSteps lesson={lesson} showImage={!lesson.id.startsWith('tolo-')} />
}

function KateProtocolPhoto({ lessonId }: { lessonId: string }) {
  const photo = lessonId === 'tolo-scan'
    ? { uri: kateToloCase.photos, caption: kateToloCase.photoCredit, alt: 'Kate Tolo’s published photographs from April 2019 and June 2026' }
    : kateProtocolPhotoFor(lessonId)
  if (!photo) return null
  return (
    <figure className="member-lesson-source" data-comparison={lessonId === 'tolo-scan' || undefined}>
      <a href={kateToloCase.article} target="_blank" rel="noreferrer" aria-label={`See the original in Kate Tolo’s protocol: ${photo.caption}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo.uri} referrerPolicy="no-referrer" alt={'alt' in photo ? photo.alt : photo.caption} />
      </a>
      <figcaption>{photo.caption}</figcaption>
    </figure>
  )
}

export function MemberCourseLesson({ lesson, index, total, done, onComplete, desktop }: {
  lesson: CourseLesson
  index: number
  total: number
  done: boolean
  onComplete: () => void
  desktop: boolean
}) {
  const [tab, setTab] = useState<Tab>('lesson')
  const [answer, setAnswer] = useState<number | null>(null)
  const reduced = useSystemReducedMotion()
  const isKate = lesson.id === 'tolo-scan'
  const isKateLesson = lesson.id.startsWith('tolo-')
  const hasProtocolPhoto = isKate || Boolean(kateProtocolPhotoFor(lesson.id))
  const study = courseStudyFor(lesson.id)
  const guideTitle = study?.title ?? lesson.guide.title
  const correct = answer === lesson.correct
  const references = [...(lesson.references ?? []), ...(lesson.source ? [lesson.source] : [])]
  const hasSources = references.length > 0 || isKate
  const tabs: Tab[] = hasSources ? ['lesson', 'practice', 'sources'] : ['lesson', 'practice']
  const transition = { duration: reduced ? 0 : .32, ease: easing }

  const header = (
    <header className="member-lesson-heading">
      <div className="co-label">Lesson {index + 1} of {total} · {lesson.minutes} min</div>
      <h1>{lesson.title}</h1>
      {isKateLesson && <a className="member-lesson-byline" href={kateToloCase.article} target="_blank" rel="noreferrer">{kateToloCase.adaptation} ↗</a>}
      <motion.p initial={reduced ? false : { opacity: .6, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={transition}>{lesson.intro}</motion.p>
    </header>
  )

  const practice = (
    <>
      {lesson.practice && <div className="member-lesson-section"><h2>Try it yourself</h2><p>{lesson.practice}</p></div>}
      <div className="member-lesson-section">
        {desktop && <h2>Check your understanding</h2>}
        {desktop ? <p className="member-question">{lesson.question}</p> : <h2>{lesson.question}</h2>}
        <div className="co-answers">
          {lesson.answers.map((choice, i) => <motion.button whileTap={{ scale: .99 }} key={choice} type="button" aria-pressed={answer === i} onClick={() => setAnswer(i)} data-result={answer === i ? correct ? 'correct' : 'retry' : undefined}>
            <span aria-hidden="true">{String.fromCharCode(65 + i)}</span>{choice}
          </motion.button>)}
        </div>
        {answer !== null && <p role="status"><TextMorph respectReducedMotion>{correct ? lesson.explanation : 'Take another look at the example and try again.'}</TextMorph></p>}
        <button type="button" className="member-course-pill" disabled={!done && !correct} onClick={onComplete}>{done ? 'Continue' : 'Complete lesson'}</button>
      </div>
    </>
  )

  const sources = (
    <>
      {isKateLesson && <KateResearchNotice />}
      {isKate &&
        <Disclosure className="co-scan-disclosure creator-notice">
          <DisclosureSummary>Kate Tolo’s original VISIA scan</DisclosureSummary>
          <AccordionContent>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="member-lesson-scan" src={kateToloCase.scan} referrerPolicy="no-referrer" alt="June 2023 VISIA baseline showing skin age 26" />
          </AccordionContent>
        </Disclosure>
      }
      <ul className="member-lesson-references">{references.map(item => <li key={item.url}><a href={item.url} target="_blank" rel="noreferrer">{item.title} ↗</a></li>)}</ul>
    </>
  )

  if (desktop) {
    const placement = Math.min(Math.max(lesson.guide.afterSection, 0), lesson.sections.length - 1)
    return (
      <article className="member-lesson member-editorial">
        {header}
        {hasProtocolPhoto && <ArticleSection className="member-editorial-hero"><KateProtocolPhoto lessonId={lesson.id} /></ArticleSection>}
        {lesson.sections.map((section, order) => (
          <Fragment key={section.title}>
            <ArticleSection>
              <div className="member-editorial-copy">
                <motion.h2 variants={articleCopy}>{section.title}</motion.h2>
                {section.body.split('\n\n').map(paragraph => <motion.p key={paragraph} variants={articleCopy}>{paragraph}</motion.p>)}
              </div>
            </ArticleSection>
            {order === placement && (
              <ArticleSection className="member-editorial-figure">
                {lesson.guide.kind !== 'checklist' && <h2>{guideTitle}</h2>}
                <LessonVisual lesson={lesson} editorial />
                {isKate && <div className="member-lesson-facts"><h3>{lesson.guide.title}</h3><LessonSteps lesson={lesson} showImage={false} /></div>}
              </ArticleSection>
            )}
          </Fragment>
        ))}
        <ArticleSection className="member-editorial-end">
          <div className="member-editorial-copy">{practice}</div>
        </ArticleSection>
        {hasSources && <ArticleSection className="member-editorial-end">
          <div className="member-editorial-copy"><h2>Sources</h2>{sources}</div>
        </ArticleSection>}
      </article>
    )
  }

  return (
    <article className="member-lesson">
      {header}
      <div className="member-lesson-visual">
        {hasProtocolPhoto ? <KateProtocolPhoto lessonId={lesson.id} /> : <LessonVisual lesson={lesson} editorial={false} />}
      </div>
      <div className="member-lesson-reading">
        <nav className="member-lesson-tabs" aria-label="Lesson sections">
          {tabs.map(option => <button key={option} type="button" aria-pressed={tab === option} onClick={() => setTab(option)}>
            {tabLabels[option]}{tab === option && <motion.span layoutId="member-reading-tab" />}
          </button>)}
        </nav>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={tab} className="member-lesson-panel" initial={reduced ? false : { opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transition}>
            {tab === 'lesson' && <>
              {lesson.sections.map((section, order) => (
                <motion.section key={section.title} initial={reduced ? false : { opacity: .2, y: 7 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ ...transition, delay: reduced ? 0 : order * .045 }} className="member-lesson-section">
                  <h2>{section.title}</h2>
                  {section.body.split('\n\n').map(paragraph => <p key={paragraph}>{paragraph}</p>)}
                  {hasProtocolPhoto && order === lesson.guide.afterSection && (
                    <div className="member-lesson-inline">
                      <h3>{guideTitle}</h3>
                      <LessonVisual lesson={lesson} editorial={false} />
                      {isKate && <div className="member-lesson-facts"><h3>{lesson.guide.title}</h3><LessonSteps lesson={lesson} showImage={false} /></div>}
                    </div>
                  )}
                </motion.section>
              ))}
              <button type="button" className="member-course-pill" onClick={() => setTab('practice')}>Try the exercise</button>
            </>}
            {tab === 'practice' && practice}
            {tab === 'sources' && sources}
          </motion.div>
        </AnimatePresence>
      </div>
    </article>
  )
}

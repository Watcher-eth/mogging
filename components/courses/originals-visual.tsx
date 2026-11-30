import { motion, useReducedMotion } from 'motion/react'
import { useId, useState } from 'react'
import { TextMorph } from 'torph/react'
import { MoggingIcon } from '@/components/ui/mogging-icon'
import { StudioScaleGraphic } from '@/components/courses/lesson-visual'
import type { CourseLesson } from '@/lib/courses/originals'

const number = (index: number) => String(index + 1).padStart(2, '0')
const focusAreas: Record<string, [number, number, number]> = {
  'capture-expression': [55, 32, 74],
  'style-frame': [19, 30, 56],
  'style-brows': [31, 29, 32],
  'style-groom': [20, 32, 56],
}

export function OriginalsVisual({ lesson }: { lesson: CourseLesson }) {
  const [active, setActive] = useState(0)
  const reduce = useReducedMotion()
  const caption = useId()
  const { kind, title } = lesson.guide
  const areas = focusAreas[lesson.id]
  const photo = kind === 'light' || kind === 'position' || !!areas
  const timeline = kind === 'trend' || kind === 'timeline'
  const transition = { duration: reduce ? 0 : .32, ease: [0.22, 1, 0.36, 1] as const }
  const selectedCaption = lesson.captions[active]

  const controls = (
    <div className="originals-visual-controls" role="group" aria-label={title}>
      {lesson.controls.map((label, index) => (
        <button key={label} type="button" aria-pressed={active === index} onClick={() => setActive(index)}>
          <span aria-hidden="true">{number(index)}</span>
          <strong>{label}</strong>
        </button>
      ))}
    </div>
  )

  return <figure className="originals-visual" data-format={photo ? 'study' : timeline ? 'timeline' : 'spread'} data-kind={kind} aria-describedby={caption}>
    <figcaption>{title}</figcaption>
    {photo ? <>
      <div className="originals-visual-photo">
        <motion.div className="originals-visual-frame" initial={false}
          animate={kind === 'position' ? { scale: [1.27, 1.02, 1.13][active], rotate: [0, 0, 7][active] } : undefined} transition={transition}>
          <img src={`/scan/courses/${lesson.id}.jpg`} alt="" loading="lazy" decoding="async" />
          {kind === 'position' && <span className="originals-visual-grid" aria-hidden="true" />}
          {areas && <motion.span className="originals-visual-locator" aria-hidden="true" initial={false}
            animate={{ top: `${areas[active]}%` }} transition={transition} />}
        </motion.div>
        {kind === 'light' && ['side', 'front', 'overhead'].map((direction, index) => (
          <motion.span key={direction} aria-hidden="true" className="originals-visual-light" data-direction={direction}
            initial={false} animate={{ opacity: active === index ? 1 : 0 }} transition={transition} />
        ))}
        <span className="originals-visual-index" aria-hidden="true">{number(active)} / {lesson.controls.length.toString().padStart(2, '0')}</span>
      </div>
      <div className="originals-visual-selection">
        {controls}
        <p id={caption} aria-live="polite">{reduce ? selectedCaption : <TextMorph duration={240}>{selectedCaption}</TextMorph>}</p>
      </div>
    </> : timeline ? <>
      {kind === 'trend' && <div className="originals-visual-plot" aria-hidden="true">
        <svg viewBox="0 0 480 132" preserveAspectRatio="none">
          <path className="originals-visual-gridlines" d="M0 104H480M0 70H480M0 36H480" />
          <motion.path className="originals-visual-trendline" d="M28 92C78 92 108 56 161 56S215 74 263 74S378 35 452 35"
            initial={false} animate={{ pathLength: [.001, .34, 1][active] }} transition={transition} />
          {[[28, 92], [161, 56], [263, 74], [452, 35]].map(([x, y], index) => <motion.circle key={x} cx={x} cy={y} r="4"
            initial={false} animate={{ opacity: index === 0 || active === 2 || (active === 1 && index === 1) ? 1 : 0 }} transition={transition} />)}
        </svg>
        <small>Illustrative check-ins</small>
      </div>}
      <StudioScaleGraphic value={active} max={lesson.controls.length - 1} variant={2} />
      {controls}
      <p id={caption} aria-live="polite">{reduce ? selectedCaption : <TextMorph duration={240}>{selectedCaption}</TextMorph>}</p>
    </> : <div className="originals-visual-spread" id={caption}>
      <ol>
        {lesson.controls.map((label, index) => <li key={label}><span aria-hidden="true">{number(index)}</span><strong>{label}</strong><small>{lesson.captions[index]}</small></li>)}
      </ol>
      <img src={`/scan/courses/${lesson.id}.jpg`} alt="" loading="lazy" decoding="async" />
    </div>}
  </figure>
}

export function OriginalsQuiz({ lesson }: { lesson: CourseLesson }) {
  const [choice, setChoice] = useState<number | null>(null)
  const question = useId()
  return <section className="originals-quiz" aria-labelledby={question}>
    <h2 id={question}>{lesson.question}</h2>
    <div role="group" aria-labelledby={question}>
      {lesson.answers.map((answer, index) => <button key={answer} type="button" aria-pressed={choice === index} onClick={() => setChoice(index)}>
        {choice === index && choice === lesson.correct ? <MoggingIcon name="check" size={17} /> : <span aria-hidden="true">{String.fromCharCode(65 + index)}</span>}
        {answer}
      </button>)}
    </div>
    {choice !== null && <p role="status">{choice === lesson.correct ? lesson.explanation : 'Try another answer.'}</p>}
  </section>
}

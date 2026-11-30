import { useSystemReducedMotion } from '@/hooks/use-system-reduced-motion'
import { KateResearchNotice } from '@/components/courses/kate-tolo-case'
import { MoggingIcon } from '@/components/ui/mogging-icon'
import { AnimatePresence, LayoutGroup, motion, MotionConfig } from 'motion/react'
import { useRouter } from 'next/router'
import { useEffect, useId, useRef, useState } from 'react'
import { MemberCourseLesson } from './member-course-lesson'
import { completeOriginalLesson, originalArtwork, useOriginalProgress } from '@/components/courses/originals'
import { courses, courseProgress, coursePublicationAge, courseStudyFor, kateToloCase, type Course } from '@/lib/courses/originals'

const face = 'M16 3C8 3 5 9 6 17L5 18L6 22L8 23C9 29 12 33 16 35C20 33 23 29 24 23L26 22L27 18L26 17C27 9 24 3 16 3Z'
function OriginalsMark() {
  const gradient = useId()
  return <span className="scan-originals-brand" aria-label="Mogging Originals">
    <svg width="32" height="32" viewBox="0 0 38 38" aria-hidden="true">
      <defs><linearGradient id={gradient} x2="100%" y2="100%"><stop stopColor="#f0f2f4" /><stop offset=".36" stopColor="#9aa4ae" /><stop offset=".76" stopColor="#25313d" /><stop offset="1" stopColor="#b8c0c7" /></linearGradient></defs>
      <path d={face} transform="translate(8 -1)" fill="#83909b" />
      <path d={face} fill={`url(#${gradient})`} stroke="#f7f8fa" strokeWidth=".9" />
      <path d="M9 16C8 9 11 6 16 6" fill="none" stroke="white" strokeWidth=".7" strokeLinecap="round" />
    </svg>
    <span><small>MOGGING</small><b>Originals</b></span>
  </span>
}

export function OriginalsCourseCarousel({ active = 0, desktop = false, onIndexChange, onOpen }: {
  active?: number
  desktop?: boolean
  onIndexChange?: (index: number) => void
  onOpen?: (index: number) => void
}) {
  return <div className="scan-course-carousel" onScroll={event => {
    if (desktop || !onIndexChange) return
    const shelf = event.currentTarget
    const first = shelf.firstElementChild
    if (first) onIndexChange(Math.min(courses.length - 1, Math.round(shelf.scrollLeft / (first.clientWidth + 14))))
  }}>
    {courses.map((item, index) => <button key={item.id} type="button" className="scan-course-card"
      data-featured={desktop && index === active || undefined}
      style={{ backgroundImage: `url(${originalArtwork(`cover-${item.id}`)})` }}
      onClick={onOpen ? () => onOpen(index) : undefined}>
      <span className="scan-course-tags"><span><OriginalsMark /></span><span>{coursePublicationAge(item.publishedAt)}</span></span>
      <span className="scan-course-copy"><b>{item.title}</b><span>{item.subtitle}</span><small><MoggingIcon name="play" size={14} /> {item.lessons.length} lessons · {item.lessons.reduce((sum, entry) => sum + entry.minutes, 0)} min</small></span>
    </button>)}
  </div>
}

const easing = [.22, 1, .36, 1] as const

const coursePortraits: Record<string, string> = {
  capture: 'capture',
  skin: 'skin',
  style: 'frame-fit',
}

function CoursePhoto({ course, lead = false }: { course: Course; lead?: boolean }) {
  const isKate = course.id === 'kate-tolo'
  const portrait = coursePortraits[course.id]
  const src = isKate ? kateToloCase.photos : portrait ? `/courses/studies/portraits/${portrait}.jpg` : originalArtwork(`cover-${course.id}`)
  return (
    <div className="member-course-photo" data-source-photos={isKate || undefined}>
      {/* The original Kate Tolo photos are served by the publisher. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src}
        alt={isKate ? 'Kate Tolo in her original 2019 and 2026 portraits' : ''}
        loading={lead ? 'eager' : 'lazy'} referrerPolicy={isKate ? 'no-referrer' : undefined} />
    </div>
  )
}

export default function ScanCourses({ userId, desktop = false }: { userId: string; desktop?: boolean }) {
  const router = useRouter()
  const reduced = useSystemReducedMotion()
  const savedProgress = useOriginalProgress(userId)
  const [sessionProgress, setSessionProgress] = useState<string[]>([])
  const completed = [...savedProgress, ...sessionProgress]
  const root = useRef<HTMLElement>(null)
  const selected = courses.find(item => item.id === router.query.course)
  const course = selected ?? courses[0]
  const index = course.lessons.findIndex(item => item.id === router.query.lesson)
  const lesson = selected ? course.lessons[index] : undefined
  const progress = courseProgress(course, completed)
  const minutes = course.lessons.reduce((sum, item) => sum + item.minutes, 0)
  const resume = course.lessons[Math.max(0, progress.next)]
  const continuing = courses.flatMap(item => {
    const saved = courseProgress(item, completed)
    return saved.count > 0 && saved.next >= 0 ? [{ item, lesson: item.lessons[saved.next] }] : []
  })
  const currentKey = lesson?.id ?? selected?.id ?? 'collection'
  const resumeLabel = progress.next < 0 ? 'Revisit course' : progress.count ? 'Resume course' : 'Start course'
  const nextLesson = !lesson ? undefined : course.lessons[index + 1] ?? course.lessons[courseProgress(course, [...completed, lesson.id]).next]
  const transition = { duration: reduced ? 0 : .32, ease: easing }

  useEffect(() => {
    root.current?.closest('.scan-home-screen')?.scrollTo({ top: 0, behavior: 'instant' })
  }, [currentKey])

  function open(target?: Course, lessonId?: string) {
    const { course: _course, lesson: _lesson, ...query } = router.query
    void router.push({ pathname: router.pathname, query: {
      ...query, tab: 'courses', ...(target && { course: target.id }), ...(lessonId && { lesson: lessonId }),
    } }, undefined, { shallow: true, scroll: false })
  }

  function finish() {
    if (!lesson) return
    if (!completed.includes(lesson.id) && !completeOriginalLesson(lesson.id, completed, userId))
      setSessionProgress(previous => [...previous, lesson.id])
    open(course, nextLesson?.id)
  }

  const outline = <div className="member-course-outline">
    <div className="member-course-progress">
      <span>Your progress</span><b>{progress.count} / {progress.total}</b>
      <progress aria-label="Course progress" max={progress.total} value={progress.count} />
    </div>
    <ol>
      {course.lessons.map((item, i) => {
        const study = courseStudyFor(item.id)
        return <li key={item.id}>
          <button type="button" aria-current={item.id === lesson?.id ? 'step' : undefined} onClick={() => open(course, item.id)}>
            {item.id === lesson?.id && <motion.span layoutId="member-lesson-selection" className="member-lesson-selection" aria-hidden="true" />}
            <span aria-hidden="true" className="member-course-index">{completed.includes(item.id) ? <MoggingIcon name="check" size={15} /> : String(i + 1).padStart(2, '0')}</span>
            <span className="member-course-outline-copy">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {study && <img src={`/courses/studies/${study.file}.jpg`} alt="" loading="lazy" />}
              <span><b>{item.title}</b><small>{item.minutes} min{study && ' · 8s study'}</small></span>
            </span>
            <MoggingIcon name="chevron-right" size={15} />
          </button>
        </li>
      })}
    </ol>
  </div>

  return (
    <MotionConfig reducedMotion="user" transition={transition}>
      <LayoutGroup>
        <section ref={root} className="member-courses co-theme" data-member-desktop={desktop || undefined}>
          {selected && (
            <div className="member-course-toolbar">
              <motion.button whileTap={{ scale: .94 }} aria-label={lesson ? 'Back to course' : 'Back to courses'} onClick={() => open(lesson ? course : undefined)}>
                <MoggingIcon name="chevron-left" size={20} />
              </motion.button>
              <b>{course.title}</b>
              {lesson ? <button type="button" aria-label="All lessons" onClick={() => open(course)}><MoggingIcon name="courses" size={19} /></button> : <span />}
            </div>
          )}
          <AnimatePresence initial={false} mode="popLayout">
            <motion.div key={selected ? course.id : 'library'} className="member-course-page"
              initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }} transition={transition}>
              {!selected ? (
                <>
                  <div className="member-course-title"><h1>Courses</h1><OriginalsMark /></div>
                  <motion.button type="button" className="member-course-feature" whileTap={{ scale: .99 }} onClick={() => open(courses[0])}>
                    <CoursePhoto course={courses[0]} lead />
                    <div className="member-course-feature-copy">
                      <span>Skin care · 6 lessons</span>
                      <h2>{courses[0].title}</h2>
                      <p>{courses[0].subtitle}</p>
                      <span className="member-course-pill">View course <MoggingIcon name="forward" size={16} /></span>
                    </div>
                  </motion.button>
                  {continuing.length > 0 && <div className="member-course-resume" aria-label="Continue learning">
                    {continuing.map(({ item, lesson: entry }) => <motion.button key={item.id} type="button" whileTap={{ scale: .985 }} onClick={() => open(item, entry.id)}>
                      <MoggingIcon name="play" size={17} />
                      <span><small>Continue learning</small><b>{entry.title}</b></span>
                      <MoggingIcon name="chevron-right" size={17} />
                    </motion.button>)}
                  </div>}
                  <div className="member-course-grid">
                    {courses.slice(1).map((item, order) => {
                      const saved = courseProgress(item, completed)
                      return (
                        <motion.button key={item.id} type="button" whileTap={{ scale: .98 }}
                          initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                          transition={{ ...transition, delay: reduced ? 0 : order * .055 }}
                          className="member-course-tile" onClick={() => open(item)}>
                          <CoursePhoto course={item} />
                          <div><span>{item.category}</span><h3>{item.title}</h3><small>{saved.count ? `${saved.count} of ${saved.total} complete` : `${saved.total} lessons`}</small></div>
                          <MoggingIcon name="chevron-right" size={16} />
                        </motion.button>
                      )
                    })}
                  </div>
                </>
              ) : (
                <div className="member-course-workspace" data-reading={Boolean(lesson) || undefined}>
                  {desktop && (lesson ? <nav className="member-course-steps" aria-label="Course lessons">
                    {course.lessons.map((item, position) => <button key={item.id} type="button" aria-current={item.id === lesson.id ? 'step' : undefined} onClick={() => open(course, item.id)}>
                      <small>{String(position + 1).padStart(2, '0')}</small><span>{item.title}</span>
                      {item.id === lesson.id && <motion.i layoutId="member-course-step" />}
                    </button>)}
                  </nav> : <aside className="member-course-rail" aria-label="Course lessons">{outline}</aside>)}
                  <div className="member-course-content">
                    <AnimatePresence initial={false} mode="popLayout">
                      <motion.div key={currentKey} className="member-course-scene"
                        initial={reduced ? false : { opacity: 0, x: desktop ? 0 : 18, y: desktop ? 8 : 0 }}
                        animate={{ opacity: 1, x: 0, y: 0 }} exit={{ opacity: 0 }} transition={transition}>
                        {lesson ? (
                          <MemberCourseLesson desktop={desktop} lesson={lesson} index={index} total={progress.total} done={completed.includes(lesson.id)} onComplete={finish} />
                        ) : (
                          <div className="member-course-overview">
                            <CoursePhoto course={course} lead />
                            <div className="member-course-heading">
                              <span>{course.category} · {progress.total} lessons · {minutes} min</span>
                              <h1>{course.title}</h1>
                              <p>{course.subtitle}</p>
                              {course.id === 'kate-tolo' && <KateResearchNotice />}
                              <motion.button type="button" className="member-course-pill" whileTap={{ scale: .97 }} onClick={() => open(course, resume.id)}>{resumeLabel} <MoggingIcon name="forward" size={16} /></motion.button>
                            </div>
                            {!desktop && outline}
                          </div>
                        )}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </section>
      </LayoutGroup>
    </MotionConfig>
  )
}

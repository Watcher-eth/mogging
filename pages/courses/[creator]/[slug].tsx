import { coursePageProps, type CoursePageProps } from '@/lib/courses/pages'
import { useRouter } from 'next/router'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, Check, FileText, Play } from '@/components/ui/mogging-glyphs'
import {
  CourseHero,
  CourseLayout,
  CourseShelf,
  CourseTile,
  EmptyCourse,
} from '@/components/courses/course-ui'
import {
  courseLessons,
  demoCourses,
  type DemoCourse,
} from '@/lib/courses/demo'
import useSWR from 'swr'
import { courseRequest } from '@/lib/courses/client'
import { courseView, type CourseOverview } from '@/lib/courses/view'
import { CourseCheckout } from '@/components/courses/course-checkout'

function CourseDetail({ course, sample = false }: { course: DemoCourse; sample?: boolean }) {
  const content = course.content
  return (
    <CourseLayout title={content.title}>
      <div className="c-detail-back">
        <Link href="/courses">
          <ArrowLeft size={16} /> All courses
        </Link>
        <span>{sample ? "Design sample · purchases disabled" : ""}</span>
      </div>
      <CourseHero course={course} content={content} detail action={sample ? <span className="c-button c-button-light">Design preview</span> : <CourseCheckout courseId={course.id} free={content.price.amount === 0} />} />
      <section className="c-about">
        <div>
          <span className="c-eyebrow">ABOUT THE COURSE</span>
          <h2>What you’ll learn</h2>
        </div>
        <div>
          <p className="c-about-description">
            {content.description || 'Your course description will appear here.'}
          </p>
          <ul>
            {content.outcomes.map((outcome) => (
              <li key={outcome}>
                <Check size={17} />
                {outcome}
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="c-curriculum-section">
        <div className="c-section-heading">
          <div>
            <h2>Curriculum</h2>
            <p>
              {content.sections.length} chapters ·{' '}
              {courseLessons(content).length} lessons
            </p>
          </div>
          <Link className="c-text-link" href={`/courses/learn/${course.id}`}>
            Open course reader <ArrowUpRight size={16} />
          </Link>
        </div>
        {content.sections.map((section, index) => (
          <div key={section.id} className="c-detail-chapter">
            <div className="c-chapter-heading">
              <span>{String(index + 1).padStart(2, '0')}</span>
              <h3>{section.title}</h3>
            </div>
            <div className="c-curriculum-lessons">
              {section.lessons.map((lesson, lessonIndex) => (
                <Link href={`/courses/learn/${course.id}?lesson=${lesson.id}`} key={lesson.id}
                  className="c-curriculum-lesson" prefetch={false}>
                  <span className="c-curriculum-index">{String(lessonIndex + 1).padStart(2, '0')}</span>
                  <span className="c-curriculum-icon" aria-hidden="true">{lesson.kind === 'text' ? <FileText size={16} /> : <Play size={15} />}</span>
                  <span className="c-curriculum-title"><strong>{lesson.title}</strong><small>{lesson.kind === 'text' ? 'Reading' : 'Video'}{lesson.preview ? ' · Free preview' : ''}</small></span>
                  <ArrowUpRight className="c-curriculum-arrow" size={17} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>
        ))}
        {!content.sections.length && (
          <EmptyCourse>
            <p>Your lessons will appear here as you build your course.</p>
          </EmptyCourse>
        )}
      </section>
      <section className="c-about"><div><h2>Access and refunds</h2></div><div><p>{content.price.accessDays} days of access from enrollment.</p><p>{content.refundPolicy}</p></div></section>
      {sample && <CourseShelf title="Keep exploring.">
        {demoCourses
          .filter((item) => item.id !== course.id)
          .map((item) => (
            <CourseTile key={item.id} course={item} />
          ))}
      </CourseShelf>}
    </CourseLayout>
  )
}

export default function CourseDetailPage({ allowSamples }: CoursePageProps) {
  const router = useRouter()
  const key = router.isReady && typeof router.query.creator === 'string' && typeof router.query.slug === 'string' ? `/api/courses/lookup/${encodeURIComponent(router.query.creator)}/${encodeURIComponent(router.query.slug)}` : null
  const record = useSWR<CourseOverview>(key, courseRequest, { shouldRetryOnError: false })
  const sample = allowSamples ? demoCourses.find(item => item.handle === router.query.creator && item.slug === router.query.slug) : undefined
  const course = record.data ? courseView(record.data) : record.error ? sample : undefined
  if (!router.isReady || record.isLoading)
    return (
      <CourseLayout>
        <div className="c-loading">Loading course…</div>
      </CourseLayout>
    )
  if (!course)
    return (
      <CourseLayout>
        <EmptyCourse>
          <h1>Course not found.</h1>
          <Link href="/courses" className="c-button c-button-dark">
            Explore courses
          </Link>
        </EmptyCourse>
      </CourseLayout>
    )
  return <CourseDetail key={course.id} course={course} sample={!record.data} />
}

export const getServerSideProps = coursePageProps

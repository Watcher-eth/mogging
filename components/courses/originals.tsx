import Image from 'next/image'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { useSyncExternalStore } from 'react'
import { courses, courseProgress, type Course } from '@/lib/courses/originals'

const progressKey = 'mogging:original-course-progress:v1'
const progressEvent = 'original-course-progress'
const keyFor = (userId?: string) => userId ? `mogging:originals:${userId}` : progressKey

function subscribe(update: () => void) {
  window.addEventListener('storage', update)
  window.addEventListener(progressEvent, update)
  return () => {
    window.removeEventListener('storage', update)
    window.removeEventListener(progressEvent, update)
  }
}

function snapshot(key: string) {
  try { return localStorage.getItem(key) || '[]' }
  catch { return '[]' }
}

export function useOriginalProgress(userId?: string): string[] {
  const saved = useSyncExternalStore(subscribe, () => snapshot(keyFor(userId)), () => '[]')
  try {
    const ids: unknown = JSON.parse(saved)
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []
  } catch { return [] }
}

export function completeOriginalLesson(id: string, fallback: string[], userId?: string) {
  try {
    const key = keyFor(userId)
    const current: unknown = JSON.parse(snapshot(key))
    const ids = Array.isArray(current) ? current : fallback
    localStorage.setItem(key, JSON.stringify([...new Set([...ids, id])]))
    window.dispatchEvent(new Event(progressEvent))
    return true
  } catch { return false }
}

export function originalCourseHref(course: Course, lesson?: string) {
  const route = `/courses/originals/${course.id}`
  return lesson ? `${route}?lesson=${encodeURIComponent(lesson)}` : route
}

export const originalArtwork = (id: string) => id === 'cover-kate-tolo' || id.startsWith('tolo-')
  ? '/courses/originals/tolo-editorial-after.jpg'
  : `/scan/courses/${id}.jpg`

export function OriginalCover({ course, priority = false }: { course: Course; priority?: boolean }) {
  return <Image src={originalArtwork(`cover-${course.id}`)} alt="" fill priority={priority} sizes="(max-width: 650px) 90vw, (max-width: 1000px) 45vw, 320px" />
}

export function OriginalsShelf({ learning = false }: { learning?: boolean }) {
  const { data } = useSession()
  const completed = useOriginalProgress(data?.user.id)
  const items = learning ? courses.filter(course => courseProgress(course, completed).count > 0) : courses
  if (!items.length) return null
  return (
    <section className="co-shelf" aria-labelledby="originals-heading">
      <div className="co-shelf-heading">
        <h2 id="originals-heading">Mogging Originals</h2>
        <p>Guided lessons, practical exercises and research you can read.</p>
      </div>
      <div className="co-grid">
        {items.map(course => {
          const { count, total, next } = courseProgress(course, completed)
          const minutes = course.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0)
          return (
            <Link className="co-card" key={course.id} href={originalCourseHref(course, count ? course.lessons[Math.max(0, next)].id : undefined)}>
              <div className="co-card-image">
                <OriginalCover course={course} />
              </div>
              <div className="co-card-copy">
                <span className="co-label">{course.category}</span>
                <h3>{course.title}</h3>
                <p>{course.subtitle}</p>
                <div className="co-card-footer">
                  <span>{count ? `${count} of ${total} complete` : `${total} lessons · ${minutes} min`}</span>
                  <span aria-hidden="true">↗</span>
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}

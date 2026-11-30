import Image from 'next/image'
import { motion, useReducedMotion } from 'motion/react'
import { coursePortraitFrames, type CoursePortrait as Portrait } from '@/lib/courses/originals'

const transition = { duration: .32, ease: [.22, 1, .36, 1] as const }

export function CoursePortrait({ visual, step }: { visual: Portrait; step: number }) {
  const reduced = useReducedMotion()
  const { alt, focus } = coursePortraitFrames[visual]
  const [x, y, width, height] = focus[step]
  const timing = reduced ? { duration: 0 } : transition
  return (
    <div className="co-portrait" role="img" aria-label={alt[step]}>
      {alt.map((_, index) => (
        <motion.div
          key={index}
          className="co-portrait-layer"
          initial={false}
          animate={{ opacity: index === step ? 1 : 0 }}
          transition={timing}
        >
          <Image src={`/courses/originals/visuals/${visual}-${index}.jpg`} alt="" fill sizes="(max-width: 700px) 85vw, 370px" />
        </motion.div>
      ))}
      <motion.span
        aria-hidden="true"
        className="co-portrait-guide"
        initial={false}
        animate={{ left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%` }}
        transition={timing}
      />
    </div>
  )
}

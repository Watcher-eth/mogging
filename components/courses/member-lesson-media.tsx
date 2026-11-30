import { useSystemReducedMotion } from '@/hooks/use-system-reduced-motion'
import { useEffect, useId, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Pause, Play, Search } from '@/components/ui/mogging-glyphs'
import { TextMorph } from 'torph/react'
import { courseStudyPhase, type CourseStudy } from '@/lib/courses/originals'

export function LessonStagePicker({ title, labels, phase, onSelect }: {
  title: string
  labels: readonly string[]
  phase: number
  onSelect: (phase: number) => void
}) {
  const id = useId()
  const reduced = useSystemReducedMotion()
  return (
    <div className="member-study-modes" role="group" aria-label={title}>
      {labels.map((label, index) => (
        <motion.button key={label} type="button" aria-pressed={phase === index} onClick={() => onSelect(index)} whileTap={{ scale: .97 }}>
          {phase === index && (reduced ? <span className="member-study-choice" /> :
            <motion.span className="member-study-choice" layoutId={id} transition={{ type: 'spring', stiffness: 390, damping: 35 }} />)}
          <span>{label}</span>
        </motion.button>
      ))}
    </div>
  )
}

export function MemberLessonMedia({ study, labels, descriptions }: { study: CourseStudy; labels: readonly string[]; descriptions: readonly string[] }) {
  const reduced = useSystemReducedMotion()
  const video = useRef<HTMLVideoElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [requested, setRequested] = useState<boolean>()
  const [visible, setVisible] = useState(false)
  const [time, setTime] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [duration, setDuration] = useState(8)
  const playing = requested ?? !reduced
  const phase = courseStudyPhase(study.times, time, duration)

  useEffect(() => {
    if (!stage.current) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: .35 })
    observer.observe(stage.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const player = video.current
    if (!player) return
    if (playing && visible) void player.play().catch(() => setRequested(false))
    else player.pause()
  }, [playing, visible])

  function seek(next: number) {
    const player = video.current
    if (!player) return
    setRequested(false)
    player.currentTime = Math.min(next, duration - .025)
    setTime(player.currentTime)
  }

  return (
    <figure className="member-study" aria-label={study.title}>
      <div ref={stage} className="member-study-stage" data-wide={Boolean(study.credit) || undefined}>
        <motion.video ref={video} aria-label={study.title} muted loop playsInline preload="metadata"
          src={`/courses/studies/${study.file}.mp4`} poster={`/courses/studies/${study.file}.jpg`}
          animate={{ scale: zoom ? 1.15 : 1 }} transition={{ duration: reduced ? 0 : .4, ease: [.22, 1, .36, 1] }}
          onLoadedMetadata={event => setDuration(event.currentTarget.duration)}
          onTimeUpdate={event => setTime(event.currentTarget.currentTime)}
          onError={() => setRequested(false)} />
      </div>
      <div className="member-study-controls">
        <button type="button" className="member-study-icon" aria-label={playing ? 'Pause face study' : 'Play face study'} onClick={() => setRequested(!playing)}>
          {playing ? <Pause size={17} /> : <Play size={17} />}
        </button>
        <div className="member-study-scrub">
          <input type="range" min={0} max={duration} step={.01} value={time} aria-label="Scrub face study" onChange={event => seek(event.currentTarget.valueAsNumber)} />
          <div className="member-study-ticks" aria-hidden="true">
            {study.times.map(mark => <i key={mark} style={{ left: `${mark / duration * 100}%` }} />)}
          </div>
        </div>
        <button type="button" className="member-study-icon" aria-pressed={zoom} aria-label={zoom ? 'Reset zoom' : 'Zoom in on the faces'} onClick={() => setZoom(value => !value)}><Search size={17} /></button>
      </div>
      <LessonStagePicker title="Compare stages" labels={labels} phase={phase} onSelect={index => seek(study.times[index])} />
      <figcaption>
        <p className="member-study-detail"><TextMorph respectReducedMotion>{descriptions[phase]}</TextMorph></p>
        {study.credit && <p className="member-lesson-credit">{study.credit}</p>}
      </figcaption>
    </figure>
  )
}

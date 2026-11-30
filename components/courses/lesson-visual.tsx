import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { z } from 'zod'
import { drawMetricTimeline, metricTimelinePalette, metricTimelineStyles, metricTimelineVariant } from '@/lib/creator/metric-timeline'

const title = z.string().trim().min(1).max(120)
const visualSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('scale'), title, value: z.number().finite().nonnegative(), max: z.number().finite().positive(),
    unit: z.string().trim().max(18).optional(), style: z.enum(metricTimelineStyles).optional() }),
  z.object({ type: z.literal('sequence'), title, steps: z.array(z.string().trim().min(1).max(180)).min(2).max(6) }),
])

export function StudioScaleGraphic({ value, max, variant }: { value: number; max: number; variant: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const reducedMotion = useReducedMotion()
  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    const render = () => {
      const width = element.clientWidth
      if (width <= 24) return
      const height = element.clientHeight
      const density = Math.min(window.devicePixelRatio || 1, 2)
      element.width = Math.round(width * density)
      element.height = Math.round(height * density)
      context.setTransform(density, 0, 0, density, 12 * density, 7 * density)
      drawMetricTimeline(context, {
        width: width - 24, height: height - 14, position: value / max,
        progress: 1, labels: false, maximum: max, variant,
        ...metricTimelinePalette, muted: '#858e88', accent: '#2d6352',
      })
    }
    render()
    const observer = new ResizeObserver(render)
    observer.observe(element)
    return () => observer.disconnect()
  }, [value, max, variant])
  return <motion.canvas className="c-studio-scale" ref={canvas} aria-hidden="true" initial={false}
    whileInView={reducedMotion ? undefined : { clipPath: ['inset(0 45% 0 0)', 'inset(0 0% 0 0)'] }}
    viewport={{ once: true }} transition={{ duration: 0.32 }} />
}

function LessonScale({ visual }: { visual: Extract<z.infer<typeof visualSchema>, { type: 'scale' }> }) {
  const variant = visual.style ? metricTimelineStyles.indexOf(visual.style) : metricTimelineVariant('', visual.title)
  return <figure className="c-visual c-scale">
    <figcaption><span>{visual.title}</span><strong>{visual.value}{visual.unit ? ' ' + visual.unit : ''}</strong></figcaption>
    <StudioScaleGraphic value={visual.value} max={visual.max} variant={variant} />
    <div className="c-scale-endpoints"><span>0</span><span>{visual.max}{visual.unit ? ' ' + visual.unit : ''}</span></div>
  </figure>
}

export function parseLessonVisual(source: string) {
  if (source.length > 2500) return undefined
  try {
    const result = visualSchema.safeParse(JSON.parse(source))
    if (result.success && (result.data.type !== 'scale' || result.data.value <= result.data.max)) return result.data
  } catch { /* Keep an unfinished visualization editable as a code block. */ }
}

export function LessonVisual({ visual }: { visual: z.infer<typeof visualSchema> }) {
  if (visual.type === 'scale') return <LessonScale visual={visual} />
  return <figure className="c-visual c-sequence">
    <figcaption>{visual.title}</figcaption>
    <ol>{visual.steps.map((step, index) => <li key={index}><span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>{step}</li>)}</ol>
  </figure>
}

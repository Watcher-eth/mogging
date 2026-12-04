import { MoggingIcon } from '@/components/ui/mogging-icon'
import { reportCategoryIcon } from '@/lib/design/report-category-icon'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from 'motion/react'
import { Pause, Play, ChevronDown, X, Check } from '@/components/ui/mogging-glyphs'
import { reportGlassInk } from '@/lib/creator/report-glass'
import styles from './report-preview.module.css'
import { reportCategories, buildMockOverallCategory } from '@/lib/creator/mock-report-data'
import { drawMockReport, drawReportComponent, mockReportRegions, mockReportScrollMax, mockReportSize, mockReportFormat, mockReportHeroHeight } from '@/lib/creator/mock-report'
import { createCanvasPainter } from '@/lib/creator/canvas-layout'
import { prepareCanvas } from '@/lib/creator/export-slides'
import { nativeReportEntry, sampleReportTour, reportInstrumentIsVisible } from '@/lib/creator/report-tour'
import type { ContentSlide, GeneratorImage } from '@/lib/creator/content-generator'
import { previewLandmarks, previewPortrait } from './overlay'
import { createReportOverlay, type ReportOverlay } from '@/lib/creator/report-overlay'
import { drawFaceTreatment } from '@/lib/creator/face-treatment'
import { metricFaceOverlay } from '@/lib/creator/face-metric-guides'
import { reportPortraitProjection } from '@/lib/creator/report-portrait'
import { projectImagePoint } from '@/lib/creator/mobile-overlay-engine/layout'
import { createReportEntrance, reportControlEntry, reportEntranceDuration, reportPreviewScroll } from './scan-report-motion'
import { smoothMotion } from '@/lib/creator/report-motion'

const images: GeneratorImage[] = [{ id: 'example-portrait', name: 'Example portrait', dataUrl: previewPortrait.src, width: previewPortrait.width, height: previewPortrait.height,
  landmarks: { ...previewLandmarks, source: 'apple-vision' }, status: 'ready' }]
const categories = [...reportCategories].sort((a, b) => a.id === 'overall' ? -1 : b.id === 'overall' ? 1 : 0)

// Hand-traced on the demo portrait where the hair and visible ear meet skin.
const portraitGuides: Record<string, Array<{ x: number; y: number }>> = {
  hair: [{ x: .321, y: .348 }, { x: .343, y: .319 }, { x: .385, y: .321 }, { x: .424, y: .305 }, { x: .475, y: .289 }, { x: .54, y: .287 }, { x: .598, y: .28 }, { x: .638, y: .297 }, { x: .661, y: .334 }, { x: .676, y: .377 }],
  ears: [{ x: .706, y: .4 }, { x: .724, y: .407 }, { x: .729, y: .422 }, { x: .717, y: .441 }, { x: .698, y: .451 }, { x: .677, y: .451 }],
}

function previewCategoryOverlay(slide: ContentSlide): ReportOverlay {
  const image = images[0]
  const size = { width: mockReportSize.width, height: mockReportHeroHeight }
  const overlay = createReportOverlay(slide, image, size, size.width, true)
  if (slide.categoryId === 'cheeks' && !overlay.primitives.length) return metricFaceOverlay(overlay, image, 'cheeks.width')
  const guide = portraitGuides[slide.categoryId]
  if (!guide) return overlay
  const projection = reportPortraitProjection(image, size, overlay.portraitCrop)
  return { ...overlay, primitives: [{ id: `portrait-${slide.categoryId}`, kind: 'polyline', points: [], closed: false,
    pixelPoints: guide.map(point => projectImagePoint(point, image, projection)) }] }
}

function CategoryIcon({ id }: { id: string }) {
  return <MoggingIcon name={reportCategoryIcon(id)} size={16} />
}
type Prepared = Awaited<ReturnType<typeof prepareCanvas>>

export function ReportPreview({ active, startAt = 0, playback = 'auto', onReady }: {
  active: boolean
  startAt?: number
  playback?: 'auto' | 'still' | 'intro'
  onReady?: () => void
}) {
  const intro = playback === 'intro'
  const format = playback === 'auto' ? mockReportFormat : mockReportSize
  const [categoryId, setCategoryId] = useState('overall')
  const [playing, setPlaying] = useState(playback === 'auto')
  const [scroll, setScroll] = useState(0)
  const [prepared, setPrepared] = useState<Prepared | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [portal, setPortal] = useState<HTMLElement | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null), popout = useRef<HTMLCanvasElement>(null), scroller = useRef<HTMLDivElement>(null)
  const clock = useRef(startAt), autoplay = useRef(true)
  const entries = useRef(new Map<string, number>())
  const animationTime = useRef(0)
  const ownership = useRef<{ id: string; lift: number; returnFrom?: number; returnElapsed?: number } | null>(null)
  const menu = useRef<HTMLDetailsElement>(null), close = useRef<HTMLButtonElement>(null)
  const reduced = useReducedMotion()
  const category = useMemo(() => categoryId === 'overall' ? buildMockOverallCategory('7.2', {}) : reportCategories.find(item => item.id === categoryId)!, [categoryId])
  const slide = useMemo<ContentSlide>(() => ({ id: 'homepage-report', templateId: 'mock-report', imageId: images[0].id, categoryId,
    currentScore: '7.2', potentialScore: '8.5', categoryScores: [], mockReport: { category, scroll: 0 }, eyebrow: '', headline: '', supportingCopy: '', metricLabel: category.title, metricValue: String(category.score), cta: '' }), [category, categoryId])
  const initialSlide = useRef(slide).current
  const overlay = useMemo(() => previewCategoryOverlay(slide), [slide])
  const maximum = useMemo(() => mockReportScrollMax(category), [category])

  useEffect(() => { autoplay.current = true; setPlaying(playback === 'auto'); setCategoryId('overall'); setScroll(0) }, [startAt, playback])
  useEffect(() => {
    if (playback !== 'auto') return
    setPortal(scroller.current?.closest('[data-preview-device]')?.querySelector<HTMLElement>('[data-preview-popout]') ?? null)
  }, [playback])
  useEffect(() => {
    let disposed = false
    setError(null); clock.current = startAt; entries.current.clear(); ownership.current = null
    void prepareCanvas({ slide: initialSlide, images, ...format }).then(value => { if (!disposed) setPrepared(value) })
      .catch(reason => { if (!disposed) setError(reason instanceof Error ? reason.message : 'Could not load the report.') })
    return () => { disposed = true }
  }, [initialSlide, startAt, format])

  useEffect(() => {
    const context = canvas.current?.getContext('2d'), floating = popout.current?.getContext('2d')
    if (!context || !prepared) return
    const regions = mockReportRegions(context, category)
    const entrance = intro ? createReportEntrance(prepared.image, overlay.portraitCrop, regions, mockReportSize, mockReportHeroHeight) : null
    const summary = menu.current?.querySelector('summary')
    let lastContrast = -Infinity
    let frame = 0, holdTimer: number | undefined, previous = performance.now(), cycle = Math.floor(clock.current / sampleReportTour(clock.current, regions, maximum).duration)
    const draw = (now: number) => {
      cancelAnimationFrame(frame)
      window.clearTimeout(holdTimer)
      const frameTime = now - previous
      const delta = Math.min(50, frameTime)
      if (active && !document.hidden && !reduced) animationTime.current += intro ? frameTime : delta
      if (playing && active && !document.hidden && !reduced) clock.current += delta
      previous = now
      const elapsed = animationTime.current
      const enteringReport = entrance && !reduced && elapsed < reportEntranceDuration
      if (intro) {
        if (canvas.current && canvas.current.dataset.entrance !== (enteringReport ? 'entering' : 'settled')) canvas.current.dataset.entrance = enteringReport ? 'entering' : 'settled'
        for (const [index, control] of [menu.current, close.current].entries()) {
          if (!control) continue
          const amount = enteringReport ? reportControlEntry(elapsed, index) : 1
          control.style.opacity = String(amount)
          control.style.translate = amount === 1 ? '' : `0 ${(1 - amount) * -7}px`
        }
      }
      const tour = sampleReportTour(clock.current, regions, maximum)
      if (tour.cycle !== cycle) { entries.current.clear(); cycle = tour.cycle }
      const previewScroll = intro && !reduced && autoplay.current
      const scrollMotion = smoothMotion((elapsed - reportPreviewScroll.start) / reportPreviewScroll.duration)
      const position = previewScroll ? Math.min(maximum, reportPreviewScroll.distance) * scrollMotion : reduced || !playing ? scroll : tour.scroll
      if (canvas.current) { canvas.current.dataset.reportSection = playing && !reduced ? tour.region.id : 'manual'; canvas.current.dataset.reportScroll = String(Math.round(position)); canvas.current.dataset.running = String(Boolean(playing && active && !reduced)) }
      if ((previewScroll || playing && !reduced) && scroller.current && Math.abs(scroller.current.scrollTop - position) > .5) {
        scroller.current.scrollTop = position
      }
      const bounds = intro ? undefined : scroller.current?.getBoundingClientRect()
      const deviceScale = (bounds?.width ?? 390) / 390
      const viewportTop = Math.max(104, -(bounds?.top ?? 0) / deviceScale)
      const viewportBottom = Math.min(734, (window.innerHeight - (bounds?.top ?? 0)) / deviceScale)
      let entering = false
      const progress = (id: string, top: number) => {
        if (entrance) return enteringReport ? entrance.featureProgress(elapsed, id) : 1
        if (reduced || playback === 'still') return 1
        const region = regions.find(item => item.id === id)
        const height = region ? Math.max(40, region.height - 100) : 120
        const chartTop = top + (id.startsWith('feature:') ? 50 : 0)
        if (active && !entries.current.has(id) && reportInstrumentIsVisible(chartTop, height, position, viewportTop, viewportBottom)) entries.current.set(id, animationTime.current)
        const started = entries.current.get(id)
        if (started === undefined) return 0
        const timeInView = animationTime.current - started
        if (timeInView < 1200) entering = true
        return nativeReportEntry(timeInView)
      }
      const actionState = (_text: string, index: number) => ({ reveal: reduced || !playing ? 1 : nativeReportEntry(tour.elapsed - 1500 - index * 150), checked: tour.region.id === 'action-plan' && index === 0 && playing ? nativeReportEntry(tour.elapsed - 2900) : 0 })
      const current = { ...slide, mockReport: { category, scroll: position } }
      if (playing && !reduced) ownership.current = tour.region.id === 'hero' ? null : { id: tour.region.id, lift: tour.lift }
      else if (ownership.current) {
        ownership.current.returnFrom ??= ownership.current.lift
        ownership.current.returnElapsed = (ownership.current.returnElapsed ?? 0) + delta
        ownership.current.lift = ownership.current.returnFrom * (1 - nativeReportEntry(ownership.current.returnElapsed))
        if (ownership.current.returnElapsed >= 1200) ownership.current = null
      }
      const owner = ownership.current, region = owner ? regions.find(item => item.id === owner.id) : undefined
      const lift = owner?.lift ?? 0
      // The focused node has exactly one renderer for the entire lift and return.
      const paint = enteringReport ? entrance.paint(elapsed) : createCanvasPainter(node => region && floating && node.id === region.id ? { opacity: 0 } : {})
      // A paused tour must still render the selected category's settled overlay.
      drawMockReport(context, current, prepared.image, overlay, format.width, format.height, clock.current,
        (ctx, face, width, time) => drawFaceTreatment(ctx, face, width, enteringReport ? elapsed - 490 : time, !enteringReport && !playing || Boolean(reduced), 1, {
          inkScale: format.width / mockReportSize.width,
          markerScale: .84,
        }), {
          paint, cull: true, regions, interactiveChrome: true, metricProgress: intro || reduced || playback === 'still' ? 1 : nativeReportEntry(animationTime.current),
          scoreProgress: enteringReport ? index => entrance.scoreProgress(elapsed, index) : undefined,
          growthProgress: progress('potential', regions.find(region => region.id === 'potential')!.y),
          featureProgress: progress, actionState: tour.region.id === 'action-plan' ? actionState : undefined,
        })
      if (!intro && canvas.current && (now - lastContrast > 120)) {
        if (summary) (summary as HTMLElement).dataset.ink = reportGlassInk(canvas.current, { x: 18, y: 61, width: (summary as HTMLElement).offsetWidth, height: 38 })
        if (close.current) close.current.dataset.ink = reportGlassInk(canvas.current, { x: 344, y: 61, width: 38, height: 38 })
        lastContrast = now
      }
      if (floating) {
        floating.clearRect(0, 0, 2600, mockReportFormat.height)
        if (region) {
          const available = (window.innerWidth - 32) / deviceScale
          const targetWidth = Math.min(region.width < 200 ? 330 : 440, available, 480 / region.height * region.width)
          const scale = targetWidth / region.width
          const origin = { ...region, x: region.x + 130, y: region.y - position }
          const target = { x: 130 + (390 - targetWidth) / 2, y: 420 - region.height * scale / 2, width: targetWidth, height: region.height * scale }
          const mix = (from: number, to: number) => from + (to - from) * lift
          const destination = { x: mix(origin.x, target.x), y: mix(origin.y, target.y), width: mix(origin.width, target.width), height: mix(origin.height, target.height) }
          floating.save(); floating.scale(4, 4)
          floating.beginPath(); floating.rect(mix(130, 0), mix(104, 0), mix(390, 650), mix(656, 844)); floating.clip()
          const spotlight = createCanvasPainter(node => node.id === region.id ? { ...(region.id === 'action-plan' ? {} : { beam: { amount: lift, phase: clock.current / 3200 } }) } : node.id === `${region.id}/surface` ? { shadow: { color: '#18202b24', blur: 22 * lift, y: 14 * lift } } : {})
          drawReportComponent(floating, current, region, destination, progress(region.id, region.y), spotlight, region.id === 'action-plan' ? actionState : undefined)
          floating.restore()
        }
      }
      if (!active || document.hidden || reduced) return
      if (previewScroll && !enteringReport && elapsed < reportPreviewScroll.start) {
        holdTimer = window.setTimeout(() => draw(performance.now()), reportPreviewScroll.start - elapsed)
      } else if (playing || entering || enteringReport || ownership.current || previewScroll && scrollMotion < 1) {
        frame = requestAnimationFrame(draw)
      }
    }
    const visibility = () => { previous = performance.now(); draw(previous) }
    draw(previous); onReady?.(); document.addEventListener('visibilitychange', visibility); window.addEventListener('scroll', visibility, { passive: true }); window.addEventListener('resize', visibility)
    return () => { cancelAnimationFrame(frame); window.clearTimeout(holdTimer); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('scroll', visibility); window.removeEventListener('resize', visibility); floating?.clearRect(0, 0, 2600, mockReportFormat.height) }
  }, [prepared, slide, category, overlay, maximum, playing, scroll, active, reduced, portal, playback, format, intro, onReady])

  function pause() { autoplay.current = false; setScroll(scroller.current?.scrollTop ?? 0); setPlaying(false) }
  function selectCategory(value: string) {
    pause()
    clock.current = startAt
    entries.current.clear()
    ownership.current = null
    setCategoryId(value)
    setScroll(0)
    if (scroller.current) scroller.current.scrollTop = 0
  }
  function toggleTour() { if (playing) pause(); else { clock.current = 0; autoplay.current = true; setPlaying(true) } }

  const glass = intro ? `${styles.glass} ${styles.previewGlass}` : styles.glass
  return <>
    <div ref={scroller} className="h-full overflow-y-auto overscroll-contain [scrollbar-width:none]" onWheel={pause} onTouchStart={pause}
      onScroll={event => { if (!autoplay.current) setScroll(event.currentTarget.scrollTop) }}>
      <div style={{ height: mockReportSize.height + maximum }}><div className="sticky top-0 h-[844px]">
        <canvas ref={canvas} width={format.width} height={format.height} role="img" aria-label={`Interactive ${category.title} evaluation. Current score 7.2, potential 8.5.`} className="block h-[844px] w-[390px]" />
        <details ref={menu} className={styles.menu} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false }} onToggle={event => { if (event.currentTarget.open) pause() }} onKeyDown={event => { if (event.key === 'Escape' && menu.current) { menu.current.open = false; menu.current.querySelector('summary')?.focus() } }}>
          <summary aria-label={`Preview report category: ${category.title}`} className={glass}>
            <CategoryIcon id={categoryId} /><span>{category.title}</span><ChevronDown size={13} />
          </summary>
          <div className={`${styles.glass} ${styles.options}`} role="group" aria-label="Report categories">
            {categories.map(item => <button key={item.id} type="button" onClick={() => { selectCategory(item.id); if (menu.current) menu.current.open = false }} aria-pressed={categoryId === item.id}>
              <CategoryIcon id={item.id} /><span>{item.title}</span>{categoryId === item.id ? <Check size={14} /> : null}
            </button>)}
          </div>
        </details>
        <button ref={close} type="button" aria-label="Close report preview" className={`${glass} ${styles.close}`} onClick={() => { pause(); scroller.current?.closest('[data-preview-device]')?.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'center' }) }}><X size={17} /></button>
        {!reduced && playback === 'auto' ? <button type="button" aria-label={playing ? 'Pause report tour' : 'Play report tour'} onClick={toggleTour} className="absolute bottom-[96px] right-[18px] flex h-9 items-center gap-1.5 rounded-full border border-black/5 bg-white/90 px-3 text-xs text-zinc-600 shadow-sm backdrop-blur-sm active:scale-95">
          {playing ? <Pause size={12} /> : <Play size={12} />}{playing ? 'Pause tour' : 'Play tour'}
        </button> : null}
        {error ? <p role="alert" className="absolute inset-x-6 top-32 text-sm">{error}</p> : null}
      </div></div>
    </div>
    {portal ? createPortal(<canvas ref={popout} width={2600} height={mockReportFormat.height} aria-hidden="true" className="pointer-events-none absolute left-[-130px] top-0 h-[844px] w-[650px]" />, portal) : null}
  </>
}

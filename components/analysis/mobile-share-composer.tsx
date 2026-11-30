import { AnimatePresence, LayoutGroup, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Drawer } from 'vaul'
import { Camera, Check, ChevronLeft, Download, Film, Loader2, RotateCcw, ScanFace, Share, SquareStack, X } from '@/components/ui/mogging-glyphs'
import { generateSlides, outputFormats, templateOptions, type ContentSlide, type GeneratorImage, type OutputFormatId } from '@/lib/creator/content-generator'
import type { FaceLandmarksPayload } from '@/lib/analysis/landmarks'
import { useScanFeedback } from '@/hooks/use-scan-feedback'
import styles from './mobile-share-composer.module.css'

const palettes = [
  { label: 'Original', color: undefined, swatch: '#f5f6f7' },
  { label: 'Glacier', color: '#81beff', swatch: '#81beff' },
  { label: 'Rose', color: '#f5a0be', swatch: '#f5a0be' },
  { label: 'Mint', color: '#80d9c3', swatch: '#80d9c3' },
  { label: 'Apricot', color: '#ffb67b', swatch: '#ffb67b' },
  { label: 'Lemon', color: '#f1df89', swatch: '#f1df89' },
] as const

const ratios: Array<{ id: OutputFormatId; label: string }> = [
  { id: 'vertical', label: '9:16' }, { id: 'portrait', label: '2:3' }, { id: 'square', label: '1:1' },
]
const destinations = [
  { id: 'tiktok', label: 'TikTok' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'share', label: 'Share' },
] as const
const templateTiles = [
  { id: 'score-potential', label: 'Score', Icon: ScanFace },
  { id: 'cta', label: 'Reveal', Icon: Film },
  { id: 'performance', label: 'Cover', Icon: SquareStack },
  { id: 'editorial', label: 'Editorial', Icon: Camera },
] as const
const transition = { duration: .26, ease: [.22, 1, .36, 1] as const }

type Report = {
  id: string
  photoUrl: string
  landmarks: FaceLandmarksPayload | null
  score: number
  potential: number | null
  categoryScores: Record<string, string>
}
type Destination = typeof destinations[number]
type Media = 'png' | 'mp4'

export function MobileShareComposer({ open, onClose, report }: { open: boolean; onClose: () => void; report: Report }) {
  return <Drawer.Root open={open} onOpenChange={value => { if (!value) onClose() }} handleOnly repositionInputs={false}>
    <Drawer.Portal>
      <Drawer.Overlay className={styles.backdrop} />
      <Drawer.Content className={styles.sheet}>
        <Drawer.Handle className={styles.handle} />
        <ShareSteps key={report.id} report={report} />
      </Drawer.Content>
    </Drawer.Portal>
  </Drawer.Root>
}

function ShareSteps({ report }: { report: Report }) {
  const [destination, setDestination] = useState<Destination | null>(null)
  const [panel, setPanel] = useState<HTMLDivElement | null>(null)
  const [height, setHeight] = useState<number | null>(null)
  const [quickFile, setQuickFile] = useState<File | null>(null)
  const [quickError, setQuickError] = useState(false)
  const [quickStatus, setQuickStatus] = useState('')
  const [ios, setIos] = useState(false)
  const feedback = useScanFeedback()
  const reduced = useReducedMotion()
  const source = useShareSource(report)
  const firstSlide = source.slides[0]
  const direction = destination ? 1 : -1

  useEffect(() => {
    setIos(/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
  }, [])

  useEffect(() => {
    if (!panel) return
    const measure = () => setHeight(panel.offsetHeight)
    const observer = new ResizeObserver(measure)
    measure()
    observer.observe(panel)
    return () => observer.disconnect()
  }, [panel])

  useEffect(() => {
    if (!source.photo || !firstSlide) return
    const controller = new AbortController()
    const photo = source.photo
    void (async () => {
      try {
        const { renderSlidePng } = await import('@/lib/creator/export-slides')
        controller.signal.throwIfAborted()
        const blob = await renderSlidePng({
          slide: firstSlide, images: [photo], ...outputFormats.vertical, signal: controller.signal,
        })
        if (!controller.signal.aborted) setQuickFile(new File([blob], 'mogging-report.png', { type: 'image/png' }))
      } catch {
        if (!controller.signal.aborted) setQuickError(true)
      }
    })()
    return () => controller.abort()
  }, [source.photo, firstSlide])

  function pick(option: Destination) {
    feedback('selection')
    setQuickStatus('')
    setDestination(option)
  }

  async function quickShare(messages = false) {
    if (!quickFile) return
    feedback('action')
    setQuickStatus('')
    try {
      if (navigator.canShare?.({ files: [quickFile] })) {
        if (messages) setQuickStatus('Choose Messages in the share sheet.')
        await navigator.share({ files: [quickFile] })
      } else {
        downloadFile(quickFile)
        setQuickStatus(messages ? 'Download started. Attach the image in Messages.' : 'Download started.')
      }
    } catch (error) {
      setQuickStatus(error instanceof DOMException && error.name === 'AbortError' ? '' : 'Couldn’t open sharing. Use Export to save your report.')
    }
  }

  const quickUnavailable = quickError || source.photoError
  const quickHint = quickUnavailable ? 'Quick share is unavailable. Use Export to try again.' : !quickFile ? 'Getting your report ready…' : ''
  return <MotionConfig reducedMotion="user" transition={transition}>
    <motion.div className={styles.stepViewport} initial={false} animate={height === null ? undefined : { height }} transition={reduced ? { duration: 0 } : { type: 'spring', duration: .46, bounce: .08 }}>
      <AnimatePresence initial={false} mode="wait" custom={direction}>
        <motion.div
          ref={setPanel}
          className={styles.step}
          data-share-step={destination ? 'compose' : 'destination'}
          key={destination ? 'compose' : 'destination'}
          custom={direction}
          variants={{
            enter: (sign: number) => ({ opacity: 0, x: reduced ? 0 : 12 * sign }),
            visible: { opacity: 1, x: 0 },
            exit: (sign: number) => ({ opacity: 0, x: reduced ? 0 : -10 * sign }),
          }}
          initial="enter" animate="visible" exit="exit"
        >
          {destination ? <Composer source={source} destination={destination} onBack={() => setDestination(null)} /> : <>
            <header className={styles.header}>
              <div><Drawer.Title className={styles.title}>Share report</Drawer.Title>
                <Drawer.Description className="sr-only">Choose an app to share your report, or customize your export.</Drawer.Description></div>
              <CloseButton />
            </header>
            <div className={styles.picker} data-vaul-no-drag>
              <div className={styles.appGrid}>
                {destinations.slice(0, 2).map(option => <button key={option.id} type="button" className={styles.appTile} onClick={() => pick(option)}>
                  <AppMark app={option.id} /><span>{option.label}</span>
                </button>)}
                {ios && <button type="button" className={styles.appTile} disabled={!quickFile} onClick={() => void quickShare(true)}>
                  <AppMark app="messages" /><span>Messages</span>
                </button>}
                <button type="button" className={styles.appTile} disabled={!quickFile} onClick={() => void quickShare()}>
                  <AppMark app="share" /><span>Share</span>
                </button>
              </div>
              <button type="button" className={styles.export} onClick={() => pick(destinations[2])}><Download size={17} aria-hidden="true" />Export</button>
              {(quickStatus || quickHint) && <p className={styles.pickerStatus} role="status">{quickStatus || quickHint}</p>}
            </div>
          </>}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  </MotionConfig>
}

function AppMark({ app }: { app: Destination['id'] | 'messages' }) {
  return <span className={styles.appMark} aria-hidden="true">
    {app === 'share' ? <Share size={24} /> : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/share-apps/${app}.jpg`} alt="" width={58} height={58} />
    )}
  </span>
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function CloseButton() {
  return <Drawer.Close asChild><button type="button" className={styles.iconButton} aria-label="Close share composer"><X size={19} aria-hidden="true" /></button></Drawer.Close>
}

function useShareSource(report: Report) {
  const [photo, setPhoto] = useState<GeneratorImage | null>(null)
  const [photoError, setPhotoError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | undefined
    void (async () => {
      try {
        let response = await fetch(`/api/analysis/${encodeURIComponent(report.id)}?view=share-portrait`, { signal: controller.signal })
        // Older reports may predate managed image storage. Only use the report's existing source.
        if (response.status === 410 && report.photoUrl) response = await fetch(report.photoUrl, { signal: controller.signal })
        if (!response.ok) throw new Error('Photo unavailable')
        const blob = await response.blob()
        if (!blob.type.startsWith('image/') || blob.size > 10 * 1024 * 1024) throw new Error('Photo unavailable')
        controller.signal.throwIfAborted()
        objectUrl = URL.createObjectURL(blob)
        setPhoto({ id: report.id, name: 'Report portrait', dataUrl: objectUrl, width: 0, height: 0, landmarks: report.landmarks, status: 'ready' })
      } catch {
        if (!controller.signal.aborted) setPhotoError(true)
      }
    })()
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [attempt, report.id, report.landmarks, report.photoUrl])

  const slides = useMemo(() => {
    if (!photo) return []
    const currentScore = report.score.toFixed(1)
    const potentialScore = report.potential?.toFixed(1) ?? ''
    const scores = { ...report.categoryScores, overall: currentScore }
    const generated = generateSlides({
      campaignGoal: 'traffic', tone: 'direct', selectedCategories: Object.keys(scores),
      primaryCategory: 'overall', images: [photo], offer: 'Mogging', seed: 0,
      currentScore, potentialScore, scoreValues: scores,
    })
    const reveal = generated.find(slide => slide.templateId === 'cta')
    if (!reveal) return []
    // The report share card is independent of Creator Studio's rotating template list.
    const score: ContentSlide = {
      ...reveal, id: `share-score-${photo.id}`, templateId: 'score-potential', eyebrow: '',
      metricValue: `${currentScore} / 10`,
    }
    return [score, ...generated.filter(slide => slide.templateId !== 'score-potential' && templateTiles.some(tile => tile.id === slide.templateId))]
  }, [photo, report.categoryScores, report.potential, report.score])
  return {
    photo, photoError, slides,
    retryPhoto: () => {
      setPhotoError(false)
      setAttempt(value => value + 1)
    },
  }
}

function Composer({ source, destination, onBack }: { source: ReturnType<typeof useShareSource>; destination: Destination; onBack: () => void }) {
  const { photo, photoError, slides, retryPhoto } = source
  const layoutId = useId()
  const feedback = useScanFeedback()
  const reduced = useReducedMotion()
  const [template, setTemplate] = useState<ContentSlide['templateId']>(templateTiles[0].id)
  const [palette, setPalette] = useState(0)
  const [ratio, setRatio] = useState<OutputFormatId>('vertical')
  const [media, setMedia] = useState<Media>('mp4')
  const [replay, setReplay] = useState(0)
  const [file, setFile] = useState<File | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [status, setStatus] = useState('')
  const work = useRef<AbortController | null>(null)
  const sharing = useRef(false)
  const busy = progress !== null
  const dimensions = outputFormats[ratio]
  const accent = palettes[palette].color
  const actionLabel = destination.id === 'share' ? 'Share now' : `Share to ${destination.label}`
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])

  useEffect(() => () => work.current?.abort(), [])

  const slide = slides.find(item => item.templateId === template)

  function change(action: () => void) {
    if (work.current) return
    setFile(null)
    setStatus('')
    feedback('selection')
    action()
  }

  async function prepare() {
    if (!slide || !photo || work.current) return
    const controller = new AbortController()
    work.current = controller
    setProgress(0)
    setStatus('')
    try {
      const renderer = await import('@/lib/creator/export-slides')
      controller.signal.throwIfAborted()
      const args = { slide, images: [photo], width: dimensions.width, height: dimensions.height, accent, signal: controller.signal }
      const blob = media === 'mp4' ? await renderer.renderSlideMp4(args, setProgress) : await renderer.renderSlidePng(args)
      controller.signal.throwIfAborted()
      const ready = new File([blob], `mogging-${template}-${ratio}.${media}`, { type: blob.type })
      setFile(ready)
      return ready
    } catch {
      if (!controller.signal.aborted) setStatus(media === 'mp4' ? 'Video export failed. Try again, or switch to Photo.' : 'Couldn’t prepare the image. Try again.')
    } finally {
      if (!controller.signal.aborted) setProgress(null)
      work.current = null
    }
  }

  function save(exportFile: File) {
    downloadFile(exportFile)
    setStatus(destination.id === 'share' ? 'Download started.' : `Open ${destination.label} and choose the saved file.`)
  }

  async function share() {
    if (sharing.current) return
    sharing.current = true
    setStatus('')
    try {
      const ready = file ?? await prepare()
      if (!ready) return
      if (!file && navigator.userActivation?.isActive === false) {
        setStatus(`File ready. Tap “${actionLabel}” to continue.`)
        return
      }
      if (navigator.canShare?.({ files: [ready] })) await navigator.share({ files: [ready] })
      else save(ready)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotAllowedError' && !file) {
        setStatus(`File ready. Tap “${actionLabel}” to continue.`)
      } else if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setStatus('Couldn’t open sharing. Save the file to share it from your gallery.')
      }
    } finally {
      sharing.current = false
    }
  }

  return <LayoutGroup id={layoutId}>
    <header className={styles.header}>
      <button type="button" className={styles.iconButton} disabled={busy} onClick={onBack} aria-label="Back to share destinations"><ChevronLeft size={19} aria-hidden="true" /></button>
      <div className={styles.composeHeading}><Drawer.Title ref={heading} tabIndex={-1} className={styles.title}>Customize report</Drawer.Title>
        <Drawer.Description className="sr-only">Choose a template, color and format for your export.</Drawer.Description></div>
      <CloseButton />
    </header>
    <div className={styles.scroll} data-vaul-no-drag>
      <div className={styles.stage}>
        <motion.div className={styles.canvasFrame} layout={reduced ? false : true} style={{
          '--ratio': dimensions.width / dimensions.height,
          aspectRatio: `${dimensions.width} / ${dimensions.height}`,
        } as CSSProperties}>
          {slide && photo ? <LivePreview slide={slide} photo={photo} ratio={ratio} accent={accent} replay={replay} motionEnabled={!reduced && media === 'mp4' && !busy} />
            : <div className={styles.previewStatus}><ScanFace size={23} />{photoError
              ? <button type="button" onClick={retryPhoto}>Retry photo</button>
              : <span>Loading portrait…</span>}</div>}
        </motion.div>
        <div className={styles.formatRow}>
          <fieldset className={styles.group} disabled={busy}><legend>Size</legend><div className={styles.segment}>{ratios.map(item =>
            <button type="button" key={item.id} aria-label={`${item.label}, ${outputFormats[item.id].width} by ${outputFormats[item.id].height}`} aria-pressed={ratio === item.id} onClick={() => change(() => setRatio(item.id))}>{item.label}</button>)}</div></fieldset>
          <fieldset className={styles.group} disabled={busy}><legend>Export</legend><div className={styles.segment}>
            <button type="button" aria-pressed={media === 'mp4'} onClick={() => change(() => setMedia('mp4'))}>Video</button>
            <button type="button" aria-pressed={media === 'png'} onClick={() => change(() => setMedia('png'))}>Photo</button>
          </div></fieldset>
        </div>
        {slide && media === 'mp4' && !reduced && <button type="button" className={styles.replay} aria-label="Replay preview" disabled={busy} onClick={() => setReplay(value => value + 1)}><RotateCcw size={15} /></button>}
      </div>
      <div className={styles.controls}>
        <fieldset className={styles.group} disabled={busy}><legend>Template</legend>
          <div className={styles.templates}>{templateTiles.map(({ id, Icon, label }) => {
            return <button key={id} type="button" className={styles.template} aria-pressed={template === id} aria-label={id === 'score-potential' ? 'Report share · Score & potential' : templateOptions.find(item => item.id === id)?.label ?? label} onClick={() => change(() => setTemplate(id))}>
              {template === id && <motion.span layoutId="template-selection" className={styles.selection} aria-hidden="true" />}
              <Icon size={15} aria-hidden="true" /><span>{label}</span>
            </button>
          })}</div>
        </fieldset>
        <fieldset className={styles.group} disabled={busy}><legend>Color</legend>
          <div className={styles.colors}>{palettes.map((item, index) => <button key={item.label} type="button" aria-pressed={palette === index} aria-label={item.label} className={styles.color} style={{ background: item.swatch }} onClick={() => change(() => setPalette(index))}>
            {palette === index && <motion.span layoutId="color-selection" className={styles.colorRing} aria-hidden="true" />}{palette === index && <Check size={12} aria-hidden="true" />}
          </button>)}</div>
        </fieldset>

      </div>
    </div>
    <footer className={styles.footer}>
      {busy && media === 'mp4' && <progress className={styles.progress} value={progress ?? undefined} max={1} aria-label="Preparing video" />}
      <div className={styles.actions}>
        <button type="button" disabled={!file || busy} onClick={() => { if (file) save(file) }}><Download size={16} aria-hidden="true" />Save</button>
        <button type="button" className={styles.primary} disabled={!slide || busy} onClick={() => { feedback('action'); void share() }}>
          {busy ? <Loader2 className={styles.spinner} size={16} aria-hidden="true" /> : <Share size={16} aria-hidden="true" />}
          {busy ? 'Preparing…' : actionLabel}
        </button>
      </div>
      <p className={styles.status} role="status">{status || (destination.id !== 'share' ? `Choose ${destination.label} in your share menu, or save to upload.` : 'Share or save the exported file.')}</p>
    </footer>
  </LayoutGroup>
}

function LivePreview({ slide, photo, ratio, accent, replay, motionEnabled }: {
  slide: ContentSlide; photo: GeneratorImage; ratio: OutputFormatId; accent?: string; replay: number; motionEnabled: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    let frame = 0
    const element = host.current
    if (!element) return
    setFailed(false)
    const width = 420
    const height = Math.round(width * outputFormats[ratio].height / outputFormats[ratio].width)
    const args = { slide, images: [photo], width, height, accent }
    void (async () => {
      try {
        const renderer = await import('@/lib/creator/export-slides')
        if (!active) return
        const prepared = await renderer.prepareCanvas(args)
        if (!active) return
        const end = renderer.slideDuration(slide)
        renderer.drawPreparedSlide(args, prepared, motionEnabled ? 0 : end)
        element.replaceChildren(prepared.canvas)
        if (!motionEnabled) return
        let start: number | undefined
        let last = -42
        const draw = (now: number) => {
          start ??= now
          const elapsed = Math.min(now - start, end)
          if (elapsed - last >= 42 || elapsed === end) {
            renderer.drawPreparedSlide(args, prepared, elapsed)
            last = elapsed
          }
          if (elapsed < end) frame = requestAnimationFrame(draw)
        }
        frame = requestAnimationFrame(draw)
      } catch {
        if (active) setFailed(true)
      }
    })()
    return () => { active = false; cancelAnimationFrame(frame) }
  }, [accent, motionEnabled, photo, ratio, replay, slide])
  return <><div className={styles.canvas} ref={host} role="img" aria-label="Personalized report export preview" />{failed && <div className={styles.previewStatus}>Preview unavailable</div>}</>
}

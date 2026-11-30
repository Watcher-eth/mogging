import { loadClosingCreatorBrand } from './brand'
import { BlobSource, Input, MP4, VideoSampleSink } from 'mediabunny'
import { encodeCanvasMp4 } from './export-slides'
import { drawFaceTreatment, preciseFaceOverlay } from './face-treatment'
import { loadShareFont } from './legacy-posters'
import { creatorAnalysisReports, creatorSubjectAnalysisSchema } from './creator-stories'
import { drawPhoneReport, drawPhoneReportHeader, loadPhoneFrame, phoneReportHero, phoneReportLayout } from './phone-report'
import { reportPortraitCrop, reportPortraitProjection } from './report-portrait'
import { elementEntrance, videoExportSize } from './video-layout'
import { planBeatEdit, type detectBeatGrid, type BeatStyle, type BeatTransitionMode, type BeatCast, type BeatRatio } from './beat-edit-plan'
import { createFaceGuideReader } from '@/lib/client/faceLandmarks'
import { captionLines } from './video-captions'
import type { VideoScene } from './video-composition'
import type { ContentSlide } from './content-generator'
import type { ReportOverlay } from './report-overlay'
import type { FaceLandmarksPayload } from './mobile-overlay-engine/landmarks'
import { stabilizeBeatFace } from './beat-face-tracking'
import { drawOffFaceAnnotation } from './portrait-program'
import { coverBeatShot } from './beat-edit-framing'
import clips from '../../public/creator/marlon-clips/index.json'
import marlonReport from '../../public/creator/stories/marlon/analysis.json'

const squareCaptionHeight = 144
const captionFamily = 'Montserrat'
let captionFont: Promise<FontFace> | undefined

function loadCaptionFont() {
  captionFont ??= new FontFace(captionFamily, 'url(/fonts/MontserratVariable.ttf)', { weight: '700' }).load()
    .then(font => { document.fonts.add(font); return font })
    .catch(error => { captionFont = undefined; throw error })
  return captionFont
}

const featuredReports = ['jaw.width', 'eyes.spacing', 'nose.width', 'cheeks.height', 'mouth.width'] as const
const squareDials = ['cheeks.height', 'eyes.opening', 'jaw.height'] as const
const featureNotes: Record<string, string> = {
  eyes: 'Eye frame', brows: 'Brow line', jaw: 'Jaw angle', cheeks: 'Cheekbone',
  nose: 'Bridge', mouth: 'Lip contour', proportions: 'Face proportions',
}

function frameEyeContours(overlay: ReportOverlay): ReportOverlay {
  return { ...overlay, primitives: overlay.primitives.map(primitive => {
    if (primitive.kind !== 'polyline' || !/feature-(left|right)Eye/.test(primitive.id)) return primitive
    const points = primitive.pixelPoints
    if (points.length < 3) return primitive
    const x = points.reduce((sum, point) => sum + point.x, 0) / points.length
    const y = points.reduce((sum, point) => sum + point.y, 0) / points.length
    return { ...primitive, pixelPoints: points.map(point => ({
      x: x + (point.x - x) * 1.12,
      y: y + (point.y - y) * 1.27,
    })) }
  }) }
}
const smooth = (value: number) => { const p = Math.max(0, Math.min(1, value)); return p * p * (3 - 2 * p) }

function rotateShot(ctx: CanvasRenderingContext2D, angle: number, x: number, y: number) {
  if (!angle) return
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.translate(-x, -y)
}

export async function readBeatAudio(file: Blob) {
  if (file.size > 60 * 1024 * 1024) throw new Error('Choose an audio file under 60 MB.')
  const context = new OfflineAudioContext(2, 1, 48000)
  return context.decodeAudioData(await file.arrayBuffer())
}

async function loadBeatClip(id: string, signal: AbortSignal) {
  const response = await fetch(`/creator/marlon-clips/${id}.mp4?v=2`, { signal })
  if (!response.ok) throw new Error('Could not load a Marlon library clip.')
  return response.blob()
}

async function openBeatShot(blob: Blob, offset: number, frameCount: number) {
  const input = new Input({ formats: [MP4], source: new BlobSource(blob) })
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new Error('The library clip is missing its video track.')
    const start = await track.getFirstTimestamp()
    const timestamps = Array.from({ length: frameCount }, (_, frame) => start + offset + (frame + 0.5) / 30)
    const frames = new VideoSampleSink(track).samplesAtTimestamps(timestamps)
    return {
      frames,
      async dispose() {
        try { await frames.return() } finally { input.dispose() }
      },
    }
  } catch (error) {
    input.dispose()
    throw error
  }
}

type Progress = (progress: number) => void

export async function exportBeatEdit(audio: AudioBuffer | undefined, rhythm: ReturnType<typeof detectBeatGrid>, {
  style, variation, onProgress, signal, hook, previousClips, transitionMode, durationSeconds, keepCaption, ratio, cast,
}: { style: BeatStyle; variation: number; onProgress: Progress; signal: AbortSignal; hook: string; previousClips: readonly number[];
  transitionMode: BeatTransitionMode; durationSeconds: number; keepCaption: boolean; ratio: BeatRatio; cast: BeatCast }) {
  const { width, height: portraitHeight } = videoExportSize
  const square = ratio === '1:1'
  const stretched = ratio === 'stretched'
  const captionBar = square || stretched
  const height = square ? width : portraitHeight
  const reportHero = phoneReportHero(square)
  const verticalStretch = stretched ? 1.20 : 1
  const surface = () => Object.assign(document.createElement('canvas'), { width, height })
  const plan = planBeatEdit(rhythm, clips, { style, variation, duration: durationSeconds, cast, previousClips, transitionMode, ratio })
  const duration = plan.frames / 30
  let soundtrack: AudioBuffer | undefined
  if (audio) {
    const length = Math.round(duration * audio.sampleRate)
    if (length > audio.length) throw new Error('The selected range exceeds the soundtrack.')
    soundtrack = new AudioBuffer({ length, sampleRate: audio.sampleRate, numberOfChannels: Math.min(audio.numberOfChannels, 2) })
    for (let channel = 0; channel < soundtrack.numberOfChannels; channel++) {
      const track = soundtrack.getChannelData(channel)
      track.set(audio.getChannelData(channel).subarray(0, length))
      const fade = Math.min(track.length, Math.round(audio.sampleRate * .15))
      for (let index = 0; index < fade; index++) track[track.length - fade + index] *= (fade - index - 1) / fade
    }
  }
  const [brand, , , readFace] = await Promise.all([
    loadClosingCreatorBrand(), loadPhoneFrame(), loadShareFont(), createFaceGuideReader().catch(() => null),
    hook ? loadCaptionFont() : null,
  ])
  signal.throwIfAborted()
  const canvas = surface(), ctx = canvas.getContext('2d', { alpha: false })!
  const clean = surface(), cleanCtx = clean.getContext('2d', { alpha: false })!
  cleanCtx.imageSmoothingQuality = 'high'
  const lastFrame = document.createElement('canvas'), lastFrameCtx = lastFrame.getContext('2d', { alpha: false })!
  let lastFramePlacement = { x: 0, y: 0, scaleX: 1, scaleY: 1 }
  const reports = creatorAnalysisReports(creatorSubjectAnalysisSchema.parse(marlonReport))
  const categoryScores = reports.filter(category => category.id !== 'overall').map(category => ({
    categoryId: category.id, label: category.title, value: category.score.toFixed(1),
  }))
  const reportScreens = [0, 2].map(offset => {
    const features = captionBar ? (offset ? squareDials : featuredReports.filter(feature => feature !== 'cheeks.height')) : featuredReports
    const feature = features[(variation + offset) % features.length]
    const category = reports.find(report => feature.startsWith(report.id + '.'))!
    const slide: ContentSlide = {
      id: 'beat-phone-report', imageId: null, templateId: 'phone-report', categoryId: category.id,
      eyebrow: '', headline: 'Get your Analysis on Mogging.com', supportingCopy: '', metricLabel: '', metricValue: '', cta: '',
      currentScore: '8.1', potentialScore: '8.4', categoryScores,
      mockReport: { category, scroll: 0 },
    }
    return { slide, feature, category: category.id }
  })
  const captionEnd = keepCaption ? plan.reportStart : plan.captionEnd
  const hookScene = { text: hook, narration: hook, durationMs: 1000, source: { kind: 'portrait' } } as VideoScene
  const squareCaption = captionBar && hook ? (() => {
    const words = hook.toUpperCase().split(/\s+/u)
    const text = words.join(' ')
    const maxWidth = width - 72
    const wraps = words.slice(1).map((_, index) => [
      words.slice(0, index + 1).join(' '), words.slice(index + 1).join(' '),
    ])
    let font = ''
    let lines = [text]
    ctx.save()
    for (let size = 54; size >= 24; size -= 2) {
      font = `700 ${size}px "${captionFamily}", sans-serif`
      ctx.font = font
      if (ctx.measureText(text).width <= maxWidth) break
      const split = wraps.map(pair => {
        const left = ctx.measureText(pair[0]).width
        const right = ctx.measureText(pair[1]).width
        const phraseBreak = /[,:;!?]$/.test(pair[0]) ? 280 : 0
        return { pair, width: Math.max(left, right), score: Math.abs(left - right) - phraseBreak }
      }).filter(candidate => candidate.width <= maxWidth).sort((a, b) => a.score - b.score)[0]
      if (split) { lines = split.pair; break }
    }
    const capHeight = ctx.measureText('H').actualBoundingBoxAscent
    ctx.restore()
    return { font, lines, baseline: (squareCaptionHeight + capHeight - (lines.length - 1) * 66) / 2 }
  })() : null
  const drawSquareCaption = (context: CanvasRenderingContext2D) => {
    if (!squareCaption) return
    context.save()
    context.font = squareCaption.font
    context.textAlign = 'center'
    context.textBaseline = 'alphabetic'
    context.fillStyle = '#080808'
    squareCaption.lines.forEach((line, row) => {
      context.fillText(line, width / 2, squareCaption.baseline + row * 66, width - 72)
    })
    context.restore()
  }
  let frozen: HTMLImageElement | undefined
  let crop: ReturnType<typeof reportPortraitCrop>
  let reportOverlay: ReportOverlay | null = null
  let lastShot = -1
  let lastAspect = width / height
  let shotAspect = lastAspect
  let guideOverlay: ReportOverlay | null = null
  let trackedFace: FaceLandmarksPayload | null = null
  let guideOpacity = 0
  let footage: Awaited<ReturnType<typeof openBeatShot>> | undefined
  const clipDownloads = new Map<number, Promise<Blob>>()
  const preloadClip = (clip: number) => {
    if (!clipDownloads.has(clip)) {
      const download = loadBeatClip(clips[clip].id, signal)
      void download.catch(() => clipDownloads.delete(clip))
      clipDownloads.set(clip, download)
    }
    return clipDownloads.get(clip)!
  }
  const filmLight = ctx.createLinearGradient(0, 0, width * .65, height)
  filmLight.addColorStop(0, '#ffe9cc')
  filmLight.addColorStop(.53, '#808080')
  filmLight.addColorStop(1, '#344552')
  plan.shots.slice(0, 3).forEach(shot => preloadClip(shot.clip))
  let resumedSquare: HTMLCanvasElement | undefined
  const paintResumedSquare = async () => {
    const shot = plan.shots.find(shot => shot.start === plan.introReport.end)
    if (!shot) throw new Error('The first report needs a following clip.')
    const source = await openBeatShot(await preloadClip(shot.clip), shot.offset, 1)
    try {
      const { value: sample } = await source.frames.next()
      if (!sample) throw new Error('Could not decode the first clip after the report.')
      try {
        const top = squareCaption && shot.start < captionEnd ? squareCaptionHeight : 0
        const aspect = sample.displayWidth / sample.displayHeight
        const reframe = Math.min(.045, Math.abs(Math.log(aspect / shotAspect)) * .09)
        const clip = clips[shot.clip]
        const focusY = 'focusY' in clip ? clip.focusY : undefined
        const { x, y, w, h } = coverBeatShot(sample.displayWidth, sample.displayHeight * verticalStretch, width, height,
          1 + (style === 'motion' ? .028 : 0) + reframe, shot.direction * width * reframe, focusY)
        const canvas = surface(), context = canvas.getContext('2d', { alpha: false })!
        context.imageSmoothingQuality = 'high'
        sample.draw(context, x, y, w, h)
        if (top) {
          context.fillStyle = '#fff'
          context.fillRect(0, 0, width, top)
          drawSquareCaption(context)
        }
        return canvas
      } finally { sample.close() }
    } finally { await source.dispose() }
  }
  const reportAt = (frame: number) => {
    const first = frame >= plan.introReport.start && frame < plan.introReport.end
    if (!first && frame < plan.reportStart) return null
    const start = first ? plan.introReport.start : plan.reportStart
    const elapsed = (frame - start) * 1000 / 30
    const exit = first ? smooth((plan.introReport.end - frame - 1) / (square ? 11 : 6)) : 1
    const blend = smooth(elapsed / (first ? 420 : 300)) * exit
    return {
      screen: reportScreens[first ? 0 : 1],
      elapsed: elapsed * (first ? 1 : 1.7),
      blend,
      resuming: square && first && exit < 1,
      exit,
    }
  }
  const renderContent = async (frame: number, report: ReturnType<typeof reportAt>) => {
    if (report) {
      if (report.elapsed === 0) {
        await footage?.dispose()
        footage = undefined
        const face = readFace?.(lastFrame, 620) ?? trackedFace
        const source = lastFrame
        const previousClip = clips[plan.shots[lastShot].clip]
        const focusY = 'focusY' in previousClip ? previousClip.focusY : .43
        const image = { width: source.width, height: source.height, landmarks: face }
        crop = reportPortraitCrop(image, face, reportHero, true, focusY)
        reportOverlay = preciseFaceOverlay(
          { size: reportHero, primitives: [], dots: [], portraitCrop: crop },
          image,
          report.screen.category,
        )
        if (report.screen.category === 'eyes') reportOverlay = frameEyeContours(reportOverlay)
        frozen = new Image()
        frozen.src = source.toDataURL('image/png')
        await frozen.decode()
      }
      if (!frozen) throw new Error('The report needs a preceding video frame.')
      const { elapsed, blend } = report
      if (report.resuming && !resumedSquare) resumedSquare = await paintResumedSquare()
      ctx.save()
      drawPhoneReport(ctx, report.screen.slide, frozen, reportOverlay, width, height, elapsed, brand, {
        closing: true, topScanPill: true, omitHeader: true, focusFeature: report.screen.feature, fullGrid: captionBar,
        portraitOpacity: square && !report.resuming ? smooth((blend - .73) / .27) : 1,
      })
      if (report.resuming && resumedSquare) {
        ctx.globalAlpha = smooth((1 - blend) / .85)
        ctx.drawImage(resumedSquare, 0, 0)
      } else if (blend < 1) {
        const layout = phoneReportLayout(width, height, elapsed, true)
        const { screenX: x, screenY: y, screenWidth: targetW } = layout
        const deviceScale = targetW / reportHero.width
        const targetH = reportHero.height * deviceScale
        ctx.globalAlpha = 1 - smooth(blend * 2.8)
        ctx.drawImage(clean, 0, 0)
        const portrait = reportPortraitProjection(frozen, reportHero, crop)
        const start = lastFramePlacement
        const scaleX = start.scaleX * (1 - blend) + portrait.scale * deviceScale * blend
        const scaleY = start.scaleY * (1 - blend) + portrait.scale * deviceScale * blend
        ctx.globalAlpha = 1 - smooth((blend - .73) / .27)
        ctx.beginPath()
        ctx.roundRect(x * blend, y * blend,
          width + (targetW - width) * blend, height + (targetH - height) * blend, 20 * blend)
        ctx.clip()
        ctx.drawImage(frozen, start.x * (1 - blend) + (x + portrait.offsetX * deviceScale) * blend,
          start.y * (1 - blend) + (y + portrait.offsetY * deviceScale) * blend, frozen.width * scaleX, frozen.height * scaleY)
      }
      ctx.restore()
      return
    }

    const index = plan.shots.findIndex(shot => frame >= shot.start && frame < shot.end)
    const shot = plan.shots[index]
    const top = squareCaption && frame < captionEnd ? squareCaptionHeight : 0
    if (!shot) throw new Error('The beat plan contains a gap.')
    const clip = clips[shot.clip]
    if (!footage || index !== lastShot) {
      await footage?.dispose()
      const download = preloadClip(shot.clip)
      plan.shots.slice(index + 1, index + 3).forEach(next => preloadClip(next.clip))
      footage = await openBeatShot(await download, shot.offset, shot.end - shot.start)
    }
    const elapsed = (frame - shot.start) * 1000 / 30
    const span = (shot.end - shot.start) * 1000 / 30
    const guideDuration = shot.overlayHold ? span : Math.min(span, 650 + ((index + variation) % 3) * 130)
    const showGuide = !!readFace && !('group' in clip && clip.group) && (shot.overlayHold || (index + variation) % (style === 'motion' ? 3 : 2) !== 0) &&
      elapsed < guideDuration && guideDuration >= 500
    if (index !== lastShot) {
      guideOverlay = null
      trackedFace = null
      guideOpacity = 0
    }
    let angle = 0
    let placement: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: width, h: height }
    const { value: sample } = await footage.frames.next()
    if (!sample) throw new Error('Could not decode a Marlon clip frame.')
    try {
      signal.throwIfAborted()
      const sourceWidth = sample.displayWidth
      const sourceHeight = sample.displayHeight
      const aspect = sourceWidth / sourceHeight
      if (index !== lastShot) {
        lastAspect = shotAspect
        shotAspect = aspect
      }
      const transition = shot.transitionFrames ? 1 - smooth((frame - shot.start) / shot.transitionFrames) : 0
      const nextShot = plan.shots[index + 1]
      const anticipation = nextShot?.start === shot.end && (nextShot.transition === 'swish' || nextShot.transition === 'swing')
        ? smooth(1 - (shot.end - frame) / Math.min(4, nextShot.transitionFrames))
        : 0
      const incomingSwing = shot.transition === 'swing' ? shot.direction * transition : 0
      const outgoingSwing = nextShot?.transition === 'swing' ? nextShot.direction * anticipation : 0
      angle = (incomingSwing - outgoingSwing) * .085
      const push = (style === 'cinematic' ? .064 * smooth(elapsed / span) : style === 'motion' ? .028 * (1 - smooth(elapsed / 240)) : 0) +
        transition * (shot.transition === 'punch' ? .045 : shot.transition === 'swish' ? .06 : 0) + anticipation * .045
      // Keep the beat cut, easing the incoming camera when source framing changes.
      const reframe = Math.min(.045, Math.abs(Math.log(aspect / lastAspect)) * .09) * (1 - smooth(elapsed / 220))
      const pan = width * (shot.direction * (reframe + ((shot.transition === 'swish' || shot.transition === 'swing') ? transition * .045 : 0)) -
        (nextShot?.direction ?? 0) * anticipation * .025)
      const focusY = captionBar && 'focusY' in clip ? clip.focusY : undefined
      const crop = coverBeatShot(sourceWidth, sourceHeight * verticalStretch, width, height, 1 + push + reframe, pan, focusY, angle)
      const x = crop.x
      const y = crop.y
      placement = { x, y, w: crop.w, h: crop.h }
      cleanCtx.save()
      rotateShot(cleanCtx, angle, width / 2, height / 2)
      sample.draw(cleanCtx, x, y, crop.w, crop.h)
      cleanCtx.restore()
      if (top) {
        cleanCtx.fillStyle = '#fff'
        cleanCtx.fillRect(0, 0, width, top)
      }
      if (showGuide && (index !== lastShot || (frame - shot.start) % 2 === 0)) {
        const trackingSize = shot.overlayHold ? 420 : 360
        const trackingHeight = Math.round(trackingSize / aspect)
        if (lastFrame.width !== trackingSize || lastFrame.height !== trackingHeight) {
          lastFrame.width = trackingSize
          lastFrame.height = trackingHeight
        }
        sample.draw(lastFrameCtx, 0, 0, lastFrame.width, lastFrame.height)
        const face = readFace(lastFrame, trackingSize)
        trackedFace = face && face.confidence >= .58 ? stabilizeBeatFace(trackedFace, face) : null
        if (trackedFace) {
          const [category] = shot.guide.split('.')
          guideOverlay = preciseFaceOverlay(
            { size: { width: lastFrame.width, height: lastFrame.height }, dots: [], primitives: [] },
            { width: lastFrame.width, height: lastFrame.height, landmarks: trackedFace },
            category, '', category === 'cheeks', shot.guide.includes('.') ? shot.guide : undefined,
          )
          if (category === 'eyes') guideOverlay = frameEyeContours(guideOverlay)
        }
      }
      if (frame + 1 === plan.introReport.start || frame + 1 === plan.reportStart) {
        lastFrame.width = sourceWidth
        lastFrame.height = sourceHeight
        sample.draw(lastFrameCtx, 0, 0, lastFrame.width, lastFrame.height)
        lastFramePlacement = { x, y, scaleX: crop.scale, scaleY: crop.scale * verticalStretch }
      }
    } finally {
      sample.close()
    }
    ctx.drawImage(clean, 0, 0)
    const grade = plan.filmGrade
    if (grade && frame >= grade.start && frame < grade.end) {
      const strength = smooth((frame - grade.start) / 7) * smooth((grade.end - frame - 1) / 8)
      ctx.save()
      ctx.globalCompositeOperation = 'soft-light'
      ctx.globalAlpha = strength * .25
      ctx.fillStyle = filmLight
      ctx.fillRect(0, top, width, height - top)
      ctx.restore()
    }
    if (showGuide) {
      guideOpacity = Math.max(0, Math.min(1, guideOpacity + (trackedFace ? .34 : -.34)))
      if (guideOverlay) {
        const patterns = ['solid', 'dotted', 'dashed'] as const
        ctx.save()
        ctx.beginPath()
        ctx.rect(0, top, width, height - top)
        ctx.clip()
        rotateShot(ctx, angle, width / 2, height / 2)
        ctx.translate(placement.x, placement.y)
        ctx.scale(1, placement.h * guideOverlay.size.width / (placement.w * guideOverlay.size.height))
        ctx.globalAlpha = guideOpacity * smooth((elapsed - shot.transitionFrames * 1000 / 30) / 110) * smooth((guideDuration - elapsed) / 140)
        const [category] = shot.guide.split('.')
        const eye = category === 'eyes'
        drawFaceTreatment(ctx, guideOverlay, placement.w, elapsed, false, 1, {
          hold: true, appearance: { color: '#fff', pattern: patterns[(index + variation) % patterns.length],
            opacity: eye ? .61 : shot.overlayHold ? .94 : .86, markers: !eye && (shot.overlayHold || index % 3 === 0), regions: category === 'cheeks' },
        })
        const note = featureNotes[category]
        if (note && (shot.overlayHold || (index + variation) % 3 === 0)) {
          const scale = placement.w / guideOverlay.size.width
          const targets = guideOverlay.primitives.flatMap(primitive => primitive.kind === 'polyline' ? primitive.pixelPoints : [])
          ctx.scale(scale, scale)
          ctx.globalAlpha *= .47
          drawOffFaceAnnotation(ctx, note, targets, guideOverlay.faceBoundary, {
            left: (width * .045 - placement.x) / scale, right: (width * .89 - placement.x) / scale,
            top: (top + 32 - placement.y) / scale, bottom: (height * .85 - placement.y) / scale,
          }, .72 / scale, elementEntrance(elapsed, 125, 320), false, 'handwritten')
        }
        ctx.restore()
      }
    }
    lastShot = index
  }

  const renderFrame = async (timeMs: number) => {
    const frameIndex = Math.round(timeMs * 30 / 1000)
    const report = reportAt(frameIndex)
    const inReport = report !== null
    await renderContent(frameIndex, report)
    if (report) {
      ctx.save()
      ctx.globalAlpha = smooth(report.blend * 2.8) * report.exit
      drawPhoneReportHeader(ctx, report.screen.slide, width, height, report.elapsed, brand, true, true, stretched)
      ctx.restore()
    }
    if (!inReport && frameIndex < captionEnd) drawSquareCaption(ctx)
    if (!captionBar && hook && (keepCaption || (!inReport && frameIndex < captionEnd))) {
      ctx.save()
      if (inReport) {
        ctx.textAlign = 'center'
        ctx.font = `700 52px "${captionFamily}"`
        const lines = captionLines(hookScene, text => ctx.measureText(text).width, 920)
          .map(line => line.map(word => word.text).join(' '))
        const panelWidth = Math.max(...lines.map(line => ctx.measureText(line).width)) + 60
        const panelHeight = lines.length * 58 + 24
        const panelTop = height - 190 - panelHeight
        const panelLeft = (width - panelWidth) / 2
        ctx.beginPath()
        ctx.roundRect(panelLeft, panelTop, panelWidth, panelHeight, 24)
        ctx.fillStyle = 'rgba(255,255,255,.88)'
        ctx.fill()
        ctx.fillStyle = '#151515'
        lines.forEach((line, row) => ctx.fillText(line, width / 2, panelTop + 54 + row * 58))
      } else {
        const top = 245
        const contrast = ctx.createLinearGradient(0, 0, 0, top + 220)
        contrast.addColorStop(0, 'rgba(0,0,0,.68)')
        contrast.addColorStop(.72, 'rgba(0,0,0,.42)')
        contrast.addColorStop(1, 'transparent')
        ctx.fillStyle = contrast
        ctx.fillRect(0, 0, width, top + 220)
        ctx.font = `700 76px "${captionFamily}"`
        ctx.fillStyle = '#fff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        captionLines(hookScene, text => ctx.measureText(text).width, 926).forEach((line, row) => {
          ctx.fillText(line.map(word => word.text).join(' '), width / 2, top + row * 87, 926)
        })
      }
      ctx.restore()
    }
  }
  try {
    const blob = await encodeCanvasMp4(canvas, renderFrame, duration * 1000, onProgress, signal, soundtrack, square ? 12_000_000 : 16_000_000, undefined, { trimAacPriming: true })
    return { blob, clips: plan.shots.map(shot => shot.clip) }
  } finally {
    await footage?.dispose()
  }
}

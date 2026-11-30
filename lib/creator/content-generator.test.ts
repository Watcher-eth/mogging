import { createCtaPhotoOverlay } from './export-slides'
import portrait from '@/components/landing/primer-portrait.json'
import { enrichFaceLandmarks } from './mobile-overlay-engine/enrich-landmarks'
import { preciseFaceOverlay } from './face-treatment'
import { isSkinOverlayCategory } from './mobile-overlay-engine/face-map-points'
import { createReportOverlay } from './report-overlay'
import { describe, expect, test } from 'bun:test'
import { getImageTransform, projectImagePoint } from '@/lib/creator/mobile-overlay-engine/layout'
import { reportOverlayPresets } from '@/lib/creator/mobile-overlay-engine/report-presets'
import { resolveOverlayPreset } from '@/lib/creator/mobile-overlay-engine/resolve'
import type { FaceLandmarksPayload } from '@/lib/creator/mobile-overlay-engine/landmarks'
import { categoryOptions, creatorTemplateOptions, GLAMOUR_CREATOR_PROFILE_ID, generateSlides, type GeneratorImage } from './content-generator'

const fixture: FaceLandmarksPayload = {
  version: 1,
  source: 'mediapipe-face-landmarker',
  confidence: 0.94,
  image: { width: 1600, height: 900 },
  anchors: {
    leftEyeOuter: { x: 0.35, y: 0.38 }, leftEyeInner: { x: 0.46, y: 0.39 }, rightEyeInner: { x: 0.55, y: 0.39 }, rightEyeOuter: { x: 0.67, y: 0.38 },
    leftPupil: { x: 0.405, y: 0.39 }, rightPupil: { x: 0.61, y: 0.39 }, noseBridge: { x: 0.505, y: 0.43 }, noseTip: { x: 0.51, y: 0.53 },
    mouthLeft: { x: 0.42, y: 0.66 }, mouthRight: { x: 0.62, y: 0.66 }, mouthCenter: { x: 0.52, y: 0.665 }, upperLip: { x: 0.52, y: 0.645 }, lowerLip: { x: 0.52, y: 0.69 },
    jawLeft: { x: 0.34, y: 0.72 }, jawRight: { x: 0.68, y: 0.72 }, chin: { x: 0.51, y: 0.82 }, forehead: { x: 0.505, y: 0.24 }, leftCheek: { x: 0.36, y: 0.55 }, rightCheek: { x: 0.65, y: 0.55 },
  },
  contours: {
    leftEye: Array.from({ length: 16 }, (_, index) => ({ x: 0.35 + index * 0.007, y: 0.38 + (index % 2) * 0.01 })),
    rightEye: Array.from({ length: 16 }, (_, index) => ({ x: 0.55 + index * 0.007, y: 0.38 + (index % 2) * 0.01 })),
    mouth: Array.from({ length: 20 }, (_, index) => ({ x: 0.42 + index * 0.01, y: 0.65 + (index % 3) * 0.01 })),
    jawline: Array.from({ length: 13 }, (_, index) => ({ x: 0.34 + index * 0.028, y: 0.72 + Math.sin(index / 12 * Math.PI) * 0.1 })),
    faceOutline: Array.from({ length: 15 }, (_, index) => ({ x: 0.3 + index * 0.03, y: 0.24 + Math.sin(index / 14 * Math.PI) * 0.58 })),
    noseBridge: [{ x: 0.505, y: 0.43 }, { x: 0.508, y: 0.48 }, { x: 0.51, y: 0.53 }],
    noseBase: Array.from({ length: 7 }, (_, index) => ({ x: 0.47 + index * 0.013, y: 0.54 })),
    cheekbones: [{ x: 0.35, y: 0.55 }, { x: 0.4, y: 0.54 }, { x: 0.5, y: 0.53 }, { x: 0.6, y: 0.54 }, { x: 0.66, y: 0.55 }],
  },
}

describe('canonical creator overlay projection', () => {
  test('preserves mobile cover crop compensation for landscape source in vertical output', () => {
    const viewport = { width: 1080, height: 1920 }
    const transform = getImageTransform(fixture.image, viewport, 'cover')
    expect(transform.scale).toBeCloseTo(1920 / 900)
    expect(transform.offsetX).toBeCloseTo((1080 - 1600 * transform.scale) / 2)
    expect(projectImagePoint(fixture.anchors.noseTip!, fixture.image, transform)).toEqual({ x: expect.any(Number), y: expect.any(Number) })
    expect(projectImagePoint(fixture.anchors.noseTip!, fixture.image, transform).x).toBeCloseTo(574.133333, 4)
  })

  for (const category of ['eyes', 'nose', 'mouth', 'jaw', 'symmetry', 'face-shape', 'overall']) {
    test(`resolves ${category} from canonical anchors without slide-relative fallback`, () => {
      const resolved = resolveOverlayPreset({ preset: reportOverlayPresets[category], landmarks: fixture, viewport: { width: 1080, height: 1350 }, imageSize: fixture.image, fit: 'cover' })
      expect(resolved.primitives.length).toBe(reportOverlayPresets[category].primitives.length)
      expect(resolved.primitives.some((primitive) => primitive.kind === 'label')).toBe(true)
    })
  }

  test('matches crop behavior for square and very tall portrait outputs', () => {
    const point = fixture.anchors.leftEyeOuter!
    const square = projectImagePoint(point, fixture.image, getImageTransform(fixture.image, { width: 1080, height: 1080 }, 'cover'))
    const tall = projectImagePoint(point, fixture.image, getImageTransform(fixture.image, { width: 1080, height: 1920 }, 'cover'))
    expect(square.y).toBeCloseTo(410.4)
    expect(tall.y).toBeCloseTo(729.6)
    expect(square.x).not.toBeCloseTo(tall.x)
  })

  test('keeps low-confidence and no-face uploads out of generated content', () => {
    const unsafeImages: GeneratorImage[] = [
      { id: 'low', name: 'low.jpg', dataUrl: 'data:', width: 100, height: 100, landmarks: fixture as never, status: 'warning' },
      { id: 'none', name: 'none.jpg', dataUrl: 'data:', width: 100, height: 100, landmarks: null, status: 'no-face' },
    ]
    expect(generateSlides({ campaignGoal: 'traffic', tone: 'direct', selectedCategories: ['eyes'], images: unsafeImages, offer: 'Mogging', seed: 0 })).toEqual([])
  })

  test('rotates multiple usable uploads through selected report categories', () => {
    const usableImages: GeneratorImage[] = ['a', 'b'].map((id) => ({ id, name: `${id}.jpg`, dataUrl: 'data:', width: 1600, height: 900, landmarks: fixture as never, status: 'ready' }))
    const slides = generateSlides({ campaignGoal: 'traffic', tone: 'curious', selectedCategories: ['eyes', 'nose', 'mouth'], images: usableImages, offer: 'Mogging', seed: 1, currentScore: '6.7', potentialScore: '8.4', scoreValues: { eyes: '7.1', nose: '6.2', mouth: '7.6' } })
    expect(slides.map((slide) => slide.templateId)).toEqual(['phone-report', 'cta', 'performance', 'editorial', 'handheld-report'])
    expect(creatorTemplateOptions().map(option => option.id)).toEqual(slides.map(slide => slide.templateId))
    expect(slides.map((slide) => slide.imageId)).toEqual(['a', 'b', 'a', 'b', 'a'])
    expect(slides.filter(slide => !['cta','phone-report','handheld-report'].includes(slide.templateId)).every((slide) => slide.metricValue === '7.1 / 10')).toBe(true)
    expect(slides.every((slide) => slide.currentScore === '6.7' && slide.potentialScore === '8.4')).toBe(true)
    expect(slides[0].categoryScores.map((score) => score.value)).toEqual(['7.1', '6.2', '7.6'])
  })

  for (const viewport of [{ width: 1080, height: 1920 }, { width: 1080, height: 1350 }, { width: 1080, height: 1080 }]) {
    test(`keeps report and category visual geometry stable at ${viewport.width}x${viewport.height}`, () => {
      const report = resolveOverlayPreset({ preset: reportOverlayPresets.overall, landmarks: fixture, viewport, imageSize: fixture.image, fit: 'cover' })
      const category = resolveOverlayPreset({ preset: reportOverlayPresets.eyes, landmarks: fixture, viewport, imageSize: fixture.image, fit: 'cover' })
      expect({ report: snapshotGeometry(report.primitives), category: snapshotGeometry(category.primitives) }).toMatchSnapshot()
    })
  }
})

function snapshotGeometry(primitives: ReturnType<typeof resolveOverlayPreset>['primitives']) {
  return primitives.map((primitive) => {
    if (primitive.kind === 'point' || primitive.kind === 'label') return { id: primitive.id, kind: primitive.kind, point: roundPoint(primitive.point) }
    if (primitive.kind === 'line') return { id: primitive.id, kind: primitive.kind, from: roundPoint(primitive.fromPoint), to: roundPoint(primitive.toPoint) }
    if (primitive.kind === 'box') return { id: primitive.id, kind: primitive.kind, rect: Object.fromEntries(Object.entries(primitive.rect).map(([key, value]) => [key, Math.round(value * 1000) / 1000])) }
    return { id: primitive.id, kind: primitive.kind, points: primitive.pixelPoints.map(roundPoint) }
  })
}

function roundPoint(point: { x: number; y: number }) {
  return { x: Math.round(point.x * 1000) / 1000, y: Math.round(point.y * 1000) / 1000 }
}

describe('mobile report overlay parity', () => {
  test('preserves raw detector vertices and topology when resolving every category', () => {
    const raw = { ...fixture, contours: { ...fixture.contours, leftEye: [{ x: .3, y: .3 }, { x: .4, y: .3 }, { x: .4, y: .4 }, { x: .3, y: .4 }] } }
    const enriched = enrichFaceLandmarks(raw)!
    expect(enriched.contours?.leftEye).toEqual(raw.contours.leftEye)
    expect(enrichFaceLandmarks(enriched)).toEqual(enriched)
    const image: GeneratorImage = { id: 'fit', name: 'fit', dataUrl: '', width: 1600, height: 900, landmarks: { ...raw, source: 'mediapipe-face-landmarker' }, status: 'ready' }
    for (const category of Object.keys(reportOverlayPresets)) {
      const slide = generateSlides({ campaignGoal: 'traffic', tone: 'direct', selectedCategories: [category], primaryCategory: category, images: [image], offer: '', seed: 0 }).find(slide => slide.templateId === 'performance')!
      const preview = createReportOverlay(slide, image, { width: 360, height: 640 })
      const png = createReportOverlay(slide, image, { width: 1080, height: 1920 })
      expect(preview).toEqual(png)
      if (isSkinOverlayCategory(category)) {
        expect(preview.skinNetwork).toBe(true)
        expect(preview.dots).toHaveLength(70)
        continue
      }
      expect(preview.primitives).toEqual(resolveOverlayPreset({ preset: reportOverlayPresets[category], landmarks: enriched, viewport: preview.size, imageSize: raw.image, fit: 'cover' }).primitives)
    }
  })

  test('full face map uses the mobile decorative samples with consistent export scaling', () => {
    const image: GeneratorImage = { id: 'map', name: 'map', dataUrl: '', width: 1600, height: 900, landmarks: { ...fixture, source: 'mediapipe-face-landmarker' }, status: 'ready' }
    const base = generateSlides({ campaignGoal: 'traffic', tone: 'direct', selectedCategories: ['overall'], images: [image], offer: '', seed: 0 }).find(slide => slide.templateId === 'performance')!
    const slide = { ...base, overlayStyle: 'face-map' as const }
    const preview = createReportOverlay(slide, image, { width: 360, height: 360 })
    expect(preview.dots).toHaveLength(160)
    expect(preview.primitives).toEqual([])
    expect(preview.dots.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y) && point.band >= 0 && point.band < 18)).toBe(true)
    expect(createReportOverlay(slide, image, { width: 1080, height: 1080 })).toEqual(preview)
    expect(createReportOverlay(slide, { ...image, landmarks: null }, { width: 360, height: 360 }).dots).toEqual([])
  })

  test('does not draw guessed points or bridge missing contours', () => {
    const missing = { ...fixture, anchors: {}, contours: {} }
    expect(resolveOverlayPreset({ preset: reportOverlayPresets.overall, landmarks: missing, viewport: { width: 360, height: 640 } }).primitives).toEqual([])
    const invalid = enrichFaceLandmarks({ ...fixture, contours: { leftEye: [{ x: .3, y: .3 }, { x: NaN, y: .4 }, { x: .4, y: .4 }] } })
    expect(invalid?.contours?.leftEye).toBeUndefined()
  })

  test('rotates face-relative offsets in image pixels on non-square images', () => {
    const face = { ...fixture, image: { width: 1000, height: 2000 }, anchors: { ...fixture.anchors, leftPupil: { x: .3, y: .3 }, rightPupil: { x: .51, y: .405 }, noseTip: { x: .5, y: .5 } } }
    const result = resolveOverlayPreset({ preset: { id: 'offset', footer: '', primitives: [{ id: 'point', kind: 'point', at: { anchor: 'noseTip', offset: { x: .1, y: .05 } } }] }, landmarks: face, viewport: face.image })
    const point = result.primitives[0]
    expect(point.kind).toBe('point')
    if (point.kind !== 'point') throw new Error('Expected point')
    expect(point.point.x).toBeCloseTo(550)
    expect(point.point.y).toBeCloseTo(1150)
  })
})

describe('responsive report anchoring', () => {
  for (const image of [{ width: 900, height: 1600 }, { width: 1600, height: 900 }]) {
    for (const viewport of [{ width: 350, height: 520 }, { width: 640, height: 800 }, { width: 760, height: 420 }]) {
      test(`eye line follows cover crop: ${image.width}x${image.height} into ${viewport.width}x${viewport.height}`, () => {
        const landmarks = enrichFaceLandmarks({ ...fixture, image })
        const overlay = resolveOverlayPreset({ preset: reportOverlayPresets.eyes, landmarks, viewport, imageSize: image, fit: 'cover' })
        const line = overlay.primitives.find((primitive) => primitive.id === 'eye-line')
        if (line?.kind !== 'line') throw new Error('Missing detected eye line')
        const scale = Math.max(viewport.width / image.width, viewport.height / image.height)
        const eye = fixture.anchors.leftEyeOuter!
        expect(line.fromPoint.x).toBeCloseTo((viewport.width - image.width * scale) / 2 + eye.x * image.width * scale)
        expect(line.fromPoint.y).toBeCloseTo((viewport.height - image.height * scale) / 2 + eye.y * image.height * scale)
        // The old report incorrectly used percentages of the viewport itself.
        expect(Math.abs(line.fromPoint.x - eye.x * viewport.width) + Math.abs(line.fromPoint.y - eye.y * viewport.height)).toBeGreaterThan(0.1)
      })
    }
  }
})


describe('creator-exclusive CTA templates', () => {
  const args = { campaignGoal: 'traffic' as const, tone: 'direct' as const, selectedCategories: ['eyes'], images: [{ id: 'portrait', name: 'portrait.jpg', dataUrl: 'data:', width: 1080, height: 1620, landmarks: null, status: 'ready' as const }], offer: 'Mogging', seed: 0 }

  test('places Glamour Guidance first only for its owner, preserving the other templates', () => {
    const regular = generateSlides(args)
    const exclusive = generateSlides({ ...args, creatorProfileId: GLAMOUR_CREATOR_PROFILE_ID })
    expect(exclusive[0].templateId).toBe('glamour-guidance')
    expect(exclusive[0].imageId).toBe('portrait')
    expect(exclusive.slice(1).map(slide => slide.templateId)).toEqual(regular.map(slide => slide.templateId))
    expect(creatorTemplateOptions(GLAMOUR_CREATOR_PROFILE_ID).map(option => option.id)).toEqual(exclusive.map(slide => slide.templateId))
    for (const creatorProfileId of [undefined, null, 'another-creator']) {
      expect(creatorTemplateOptions(creatorProfileId).some(option => option.id === 'glamour-guidance')).toBe(false)
      expect(generateSlides({ ...args, creatorProfileId }).some(slide => slide.templateId === 'glamour-guidance')).toBe(false)
    }
  })

  test('does not bypass face validation for the exclusive template', () => {
    expect(generateSlides({ ...args, creatorProfileId: GLAMOUR_CREATOR_PROFILE_ID, images: args.images.map(image => ({ ...image, status: 'no-face' as const })) })).toEqual([])
  })
})

test('report-style CTA jaw excludes the cheeks and preserves the jaw in photo coordinates', () => {
  const points = fixture.contours!.jawline!
  const landmarks = { ...fixture, contours: { ...fixture.contours, jawline: [
    { x: .32, y: .58 }, ...points, { x: .7, y: .58 },
  ] } }
  const overlay = preciseFaceOverlay({ size: fixture.image, primitives: [], dots: [] }, { ...fixture.image, landmarks }, 'jaw')
  const jaw = overlay.primitives.find(primitive => primitive.id === 'feature-jawline')
  expect(jaw?.kind === 'polyline' && jaw.pixelPoints).toEqual(points.map(point => ({
    x: point.x * fixture.image.width,
    y: point.y * fixture.image.height,
  })))
})

test('every CTA category has visible photo geometry on the bundled portrait', () => {
  const source: GeneratorImage = { id: 'portrait', name: 'Portrait', dataUrl: '', ...portrait.image, landmarks: portrait as GeneratorImage['landmarks'], status: 'ready' }
  for (const { id } of categoryOptions) {
    const slide = generateSlides({ images: [source], selectedCategories: [id], primaryCategory: id, campaignGoal: 'traffic', tone: 'direct', offer: '', seed: 0 }).find(slide => slide.templateId === 'performance')!
    const overlay = createCtaPhotoOverlay(slide, source)
    expect(Boolean(overlay.dots.length || overlay.measurement || overlay.primitives.some(primitive => primitive.kind !== 'label'))).toBe(true)
    if (['psl', 'dimorphism', 'cheekbones'].includes(id)) {
      expect(overlay.primitives.some(primitive => primitive.id.startsWith('metric-'))).toBe(true)
    }
  }
})

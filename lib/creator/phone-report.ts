import { drawTemplateBrandRow, drawTemplateInvitation, type CreatorBrand } from './brand'
import { loadPosterAssets } from './editorial-posters'
import type { ContentSlide } from './content-generator'
import { drawMockReport, mockReportRegions, mockReportSize } from './mock-report'
import { ctaFaceTreatment, drawFaceTreatment } from './face-treatment'
import { elementEntrance, videoMotion } from './video-layout'
import { createCanvasPainter } from './canvas-layout'
import type { ReportOverlay } from './report-overlay'

export function phoneReportHero(square: boolean) {
  return { width: mockReportSize.width, height: square ? 292 : 428 }
}
const closingPortraitFade = {
  bottom: .32,
  stops: Array.from({ length: 33 }, (_, index) => {
    const t = (index / 32) ** 1.12
    return [index / 32, t * t * (3 - 2 * t)] as const
  }),
}
const closingCardReveal = { start: 360, stagger: 64, duration: 420, count: 3 }
const closingScrollStart = closingCardReveal.start + closingCardReveal.stagger * (closingCardReveal.count - 1) + closingCardReveal.duration + 75

const reportCanvases = new WeakMap<CanvasRenderingContext2D, HTMLCanvasElement>()
export function phoneReportLayout(width: number, height: number, time: number, topScanPill = false) {
  const square = height / width < 1.2
  const brandY = height * .04 + (topScanPill ? width * .044 : 0)
  const headingY = brandY + width * .17
  const progress = elementEntrance(time, 0, videoMotion.portraitEnterMs)
  const phoneTop = topScanPill ? height * (square ? .145 : .116)
    : Math.max(height * (square ? .235 : .205), headingY + width * (square ? .097 : .108))
  const phoneHeight = square
    ? (topScanPill ? width * .463 * 2760 / 1350 : (height - phoneTop) / .75)
    : Math.min(height * (topScanPill ? .985 : .94), width * 1.95)
  const closingHeadlineY = width * (square ? .08 : .118)
  const phoneWidth = phoneHeight * 1350 / 2760
  const x = (width - phoneWidth) / 2, y = phoneTop + (1 - progress) * height * .085
  return { square, brandY, headingY, closingHeadlineY, x, y, phoneWidth, phoneHeight, screenX: x + phoneWidth * 70 / 1350,
    screenY: y + phoneHeight * 67 / 2760, screenWidth: phoneWidth * 1210 / 1350, screenHeight: phoneHeight * 2626 / 2760 }
}
let frame: HTMLImageElement | undefined
let handheld: HTMLImageElement | undefined
let handheldLoading: Promise<void> | undefined
let loading: Promise<void> | undefined
export function loadPhoneFrame() {
  return loading ??= Promise.all([loadPosterAssets(), new Promise<void>((resolve, reject) => {
    const image = new Image()
    image.onload = () => { frame = image; resolve() }
    image.onerror = () => reject(new Error('The iPhone frame could not be loaded'))
    image.src = '/creator-devices/iphone-16-pro.png'
  })]).then(() => undefined)
}

export function drawPhoneReport(ctx: CanvasRenderingContext2D, slide: ContentSlide, photo: HTMLImageElement | null, overlay: ReportOverlay | null, width: number, height: number, time: number, brand: CreatorBrand | null = null, options?: { closing?: boolean; focusFeature?: string; topScanPill?: boolean; omitHeader?: boolean; portraitOpacity?: number; fullGrid?: boolean }) {
  if (!frame) return
  const { square, x, y, phoneWidth, phoneHeight, screenX, screenY, screenWidth, screenHeight } =
    phoneReportLayout(width, height, time, options?.topScanPill)
  ctx.save()
  drawPhoneReportBackdrop(ctx, width, height)
  if (!options?.omitHeader) drawPhoneReportHeader(ctx, slide, width, height, time, brand, options?.closing, options?.topScanPill)
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.20)'; ctx.shadowBlur = width * .045; ctx.shadowOffsetY = width * .015
  ctx.drawImage(frame, x, y, phoneWidth, phoneHeight); ctx.restore()
  // Published Apple frame screen coordinates, not a recreated device outline.
  const bottomInset = width * (options?.closing ? .025 : .09)
  const visibleHeight = Math.max(0, Math.min(screenHeight, height - screenY - bottomInset))
  const report = renderEmbeddedReport(ctx, slide, photo, overlay, screenWidth, visibleHeight, time, options?.focusFeature, options?.closing, brand, options?.portraitOpacity, square && options?.closing, options?.fullGrid)
  ctx.save(); ctx.beginPath(); ctx.roundRect(screenX, screenY, screenWidth, screenHeight, phoneWidth * (180 / 1350)); ctx.clip()
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(report, screenX, screenY, screenWidth, screenHeight); ctx.restore()
  ctx.drawImage(frame, x, y, phoneWidth, phoneHeight)
  if (!options?.topScanPill) drawTemplateInvitation(ctx, brand, width, height, '#fff')
  ctx.restore()
}

function drawPhoneReportBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.save()
  ctx.fillStyle = '#f9faf8'; ctx.fillRect(0, 0, width, height)
  const glow = ctx.createRadialGradient(width*.5,height*.8,0,width*.5,height*.8,width*.75)
  glow.addColorStop(0,'#e6eaf5'); glow.addColorStop(1,'rgba(230,234,245,0)')
  ctx.fillStyle=glow; ctx.fillRect(0,0,width,height)
  // Quiet drafting lines give the device a setting without competing with its screen.
  ctx.strokeStyle = 'rgba(93,114,131,.08)'; ctx.lineWidth = width / 1080
  for (let x = width * .08; x < width; x += width * .14) {
    ctx.beginPath(); ctx.moveTo(x,height*.18); ctx.lineTo(x,height); ctx.stroke()
  }
  for (let y = height * .22; y < height; y += width * .14) {
    ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(width,y); ctx.stroke()
  }
  ctx.restore()
}

export function drawPhoneReportHeader(ctx: CanvasRenderingContext2D, slide: ContentSlide, width: number, height: number, time: number, brand: CreatorBrand | null, closing = false, topScanPill = false, staticHeadline = false) {
  const { square, brandY, headingY, closingHeadlineY } = phoneReportLayout(width, height, time, topScanPill)
  ctx.save()
  ctx.textBaseline = 'top'; ctx.textAlign = 'center'; ctx.fillStyle = '#09090b'
  ctx.font = `600 ${width * (square ? .057 : .068)}px "Poster Brand", sans-serif`
  const headline = !slide.headline || slide.headline === 'Ascend Now' ? 'Understand your face today' : slide.headline
  if (closing) {
    drawClosingHeadline(ctx, headline, width, closingHeadlineY, time, !square && !staticHeadline)
  } else {
    ctx.fillText(headline, width / 2, headingY, width * .86)
    drawTemplateBrandRow(ctx, brand, width, brandY)
  }
  ctx.restore()
}

function drawClosingBrandIcons(ctx: CanvasRenderingContext2D, brand: CreatorBrand, x: number, y: number, size: number, time: number) {
  const tiles = [
    { icon: brand.appStore, side: -1, delay: 45 },
    { icon: brand.googlePlay, side: 1, delay: 75 },
    { icon: brand.logo, side: 0, delay: 0 },
  ]
  for (const { icon, side, delay } of tiles) {
    const progress = elementEntrance(time, delay, 360)
    if (!icon || progress <= 0) continue
    const tileSize = side === 0 ? size : size * .9
    ctx.save()
    ctx.globalAlpha *= progress
    ctx.translate(x + side * size * .68, y + size * ((side === 0 ? -.17 : .20) + (1 - progress) * .15))
    ctx.rotate(side * (.15 + (1 - progress) * .09))
    const edge = -tileSize / 2
    ctx.beginPath()
    ctx.roundRect(edge, edge, tileSize, tileSize, tileSize * .23)
    ctx.fillStyle = '#fff'
    ctx.shadowColor = 'rgba(0,0,0,.15)'
    ctx.shadowBlur = tileSize * .1
    ctx.shadowOffsetY = tileSize * .04
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.clip()
    const iconSize = icon === brand.googlePlay ? tileSize * .69 : tileSize
    ctx.drawImage(icon, -iconSize / 2, -iconSize / 2, iconSize, iconSize)
    ctx.restore()
  }
}

function drawClosingHeadline(ctx: CanvasRenderingContext2D, headline: string, width: number, centerY: number, time: number, animate: boolean) {
  ctx.save()
  const font = (size: number) => `600 ${size}px "Poster Brand", sans-serif`
  const size = width * .059
  ctx.font = font(size)
  ctx.font = font(size * Math.min(1, width * .91 / ctx.measureText(headline).width))
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const bounds = ctx.measureText(headline)
  const baseline = centerY + (bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent) / 2
  const left = (width - bounds.width) / 2
  if (!animate) {
    ctx.fillText(headline, left, baseline)
    ctx.restore()
    return
  }
  const opacity = ctx.globalAlpha
  let prefix = ''
  for (const [index, word] of headline.split(' ').entries()) {
    const progress = elementEntrance(time, 140 + index * 90, 330)
    if (progress > 0) {
      ctx.globalAlpha = opacity * progress
      ctx.filter = `blur(${(1 - progress) * width * .003}px)`
      ctx.fillText(word, left + ctx.measureText(prefix).width, baseline + (1 - progress) * width * .012)
    }
    prefix += `${word} `
  }
  ctx.restore()
}


function renderEmbeddedReport(ctx: CanvasRenderingContext2D, slide: ContentSlide, photo: HTMLImageElement | null, overlay: ReportOverlay | null, screenWidth: number, visibleHeight: number, time: number, focusFeature?: string, closing = false, brand: CreatorBrand | null = null, portraitOpacity = 1, squareClosing = false, fullGrid = squareClosing) {
  let report = reportCanvases.get(ctx)
  if (!report) {
    report = document.createElement('canvas')
    reportCanvases.set(ctx, report)
  }
  const resolution = Math.ceil(focusFeature ? Math.max(780, screenWidth * 1.35) : Math.max(1560, screenWidth * 3))
  if (report.width !== resolution) { report.width = resolution; report.height = Math.ceil(resolution * 844 / 390) }
  const reportCtx = report.getContext('2d')!
  const category = slide.mockReport?.category
  const featured = closing ? category?.features.find(feature => feature.id === focusFeature) : undefined
  const layoutCategory = category && featured ? {
    ...category,
    features: fullGrid ? [featured, ...category.features.filter(feature => feature !== featured)] : [featured],
  } : category
  const regions = focusFeature && layoutCategory
    ? mockReportRegions(reportCtx, layoutCategory, true, closing ? phoneReportHero(squareClosing).height : undefined)
      .filter(region => fullGrid || region.id === 'hero' || region.id === 'scores' ||
        (closing ? region.id === `feature:${focusFeature}` : region.id.startsWith('feature:')))
    : undefined
  const focus = regions?.find(region => region.id === `feature:${focusFeature}`)
  const scores = regions?.find(region => region.id === 'scores')
  if (fullGrid && regions && scores) {
    const top = scores.y + scores.height + 6
    for (const region of regions) {
      if (region.id !== 'hero' && region.id !== 'scores') region.y += 89
    }
    regions.splice(2, 0, {
      id: 'category-distribution', label: 'Category score distribution', x: scores.x, y: top, width: scores.width, height: 79,
    })
  } else if (closing && category && regions && focus && scores) {
    const top = scores.y + scores.height + 5
    const supporting = category.features.filter(feature => feature.id && feature.id !== focusFeature)
      .sort((left, right) => Number(left.value.length > 19) - Number(right.value.length > 19)).slice(0, 2)
    supporting.forEach((feature, index) => regions.push({
      id: `feature:${feature.id}`, label: feature.label, x: 18 + 182 * index, y: top,
      width: 172, height: 83, showVisual: false, compact: true,
    }))
    focus.y = top + (supporting.length ? 93 : 0)
  }
  const visibleRows = visibleHeight * mockReportSize.width / screenWidth
  const overview = category?.id === 'overall'
  const scrollTarget = focus ? Math.max(0, focus.y + focus.height + 12 - visibleRows) : 0
  const scrollLimit = closing ? (category?.id === 'eyes' ? 24 : 38) : Infinity
  const scrollDistance = closing ? Math.max(20, Math.min(scrollTarget, scrollLimit)) : Math.min(scrollTarget, scrollLimit)
  const fullGridScroll = regions && fullGrid
    ? Math.max(0, Math.min(250, Math.max(...regions.map(region => region.y + region.height)) - visibleRows))
    : 0
  const scroll = fullGrid ? fullGridScroll * elementEntrance(time, 710, 1220)
    : focus ? scrollDistance * elementEntrance(time, closing ? closingScrollStart : overview ? 815 : 710, closing ? 980 : overview ? 920 : 720)
    : 75 * elementEntrance(time, 400, 1050)
  const reportSlide = slide.mockReport ? {
    ...slide,
    mockReport: { ...slide.mockReport, scroll: slide.mockReport.scroll + scroll },
  } : slide
  const scoreEntrance = elementEntrance(time, 275, 490)
  const cards = regions?.filter(region => region.id.startsWith('feature:')).sort((a, b) => a.y - b.y || a.x - b.x) ?? []
  const cardEntrance = (id: string) => {
    const index = cards.findIndex(card => card.id === id)
    return index < 0 ? 1 : elementEntrance(time, closingCardReveal.start + index * closingCardReveal.stagger, closingCardReveal.duration)
  }
  const reportPaint = closing ? createCanvasPainter(node => {
    if (node.id === 'portrait') return { opacity: portraitOpacity }
    if (node.id === 'scores') return { opacity: elementEntrance(time, 230, 250) }
    if (!fullGrid && node.id.startsWith('feature:') && !node.id.includes('/')) {
      const progress = cardEntrance(node.id)
      return { y: (1 - progress) * 8, opacity: progress }
    }
    return {}
  }) : undefined
  drawMockReport(reportCtx, reportSlide, photo, overlay, report.width, report.height, time, (ctx, geometry, width, time) => {
    if (!closing || !category) {
      drawFaceTreatment(ctx, geometry, width, time, false, 1, { inkScale: 2.4 })
      return
    }
    const style = ctaFaceTreatment(category.id, width)
    drawFaceTreatment(ctx, geometry, width, Math.max(0, time - 145), false, 1, {
      ...style, appearance: { ...style.appearance, opacity: category.id === 'eyes' ? .56 : style.appearance.opacity },
    })
  }, {
    regions,
    mobileHero: !!regions,
    cull: !!focus,
    paint: reportPaint,
    heroFade: closing ? closingPortraitFade : undefined,
    showShareFooter: closing ? false : undefined,
    metricProgress: closing && !fullGrid ? scoreEntrance : undefined,
    paintHeroDecoration: closing && brand ? (ctx, width, height) =>
      drawClosingBrandIcons(ctx, brand, width / 2, height * .865, width * .119, time - 215) : undefined,
    featureProgress: focus && !fullGrid ? id => closing ? cardEntrance(id) : elementEntrance(time, id === focus.id ? 500 : 270, 640) : undefined,
  })
  return report
}

export function loadHandheldPhone() {
  return handheldLoading ??= new Promise<void>((resolve,reject) => {
    const image = new Image()
    image.onload = () => { handheld = image; resolve() }
    image.onerror = () => { handheldLoading = undefined; reject(new Error('The handheld phone photo could not be loaded')) }
    image.src = '/creator-devices/handheld-night.png'
  })
}

export function drawHandheldReport(ctx: CanvasRenderingContext2D, slide: ContentSlide, photo: HTMLImageElement | null, overlay: ReportOverlay | null, width: number, height: number, time: number, brand: CreatorBrand | null) {
  if (!handheld) return
  const square = height / width < 1.2
  // Coordinates are calibrated to the photographed display, preserving the photo's aspect ratio.
  const scale = square ? Math.min(width / 941, height * .69 / 918) : Math.max(width / 941,height / 1672)
  const offsetX = (width - 941 * scale) / 2, offsetY = square ? height * .24 - 420 * scale : (height - 1672 * scale) / 2
  ctx.save()
  if (square) {
    const backdropScale = Math.max(width * 1.6 / 941, height * 1.6 / 1672)
    ctx.fillStyle = '#080a0d'; ctx.fillRect(0,0,width,height)
    ctx.save(); ctx.filter = `blur(${width * .10}px)`
    ctx.drawImage(handheld,(width - 941 * backdropScale) / 2,(height - 1672 * backdropScale) / 2,941 * backdropScale,1672 * backdropScale)
    ctx.restore()
  }
  ctx.drawImage(handheld,offsetX,offsetY,941 * scale,1672 * scale)
  const screenX = offsetX + 259 * scale, screenY = offsetY + 420 * scale
  const screenWidth = 419 * scale, screenHeight = 918 * scale
  const report = renderEmbeddedReport(ctx,slide,photo,overlay,screenWidth,screenHeight,time)
  ctx.save(); ctx.beginPath(); ctx.roundRect(screenX,screenY,screenWidth,screenHeight,49 * scale); ctx.clip()
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(report,screenX,screenY,screenWidth,screenHeight)
  // A quiet glass reflection keeps the inserted UI part of the photographed device.
  const reflection = ctx.createLinearGradient(screenX,screenY,screenX + screenWidth,screenY + screenHeight)
  reflection.addColorStop(0,'rgba(255,255,255,.08)'); reflection.addColorStop(.45,'rgba(255,255,255,0)'); reflection.addColorStop(1,'rgba(0,0,0,.10)')
  ctx.fillStyle = reflection; ctx.fillRect(screenX,screenY,screenWidth,screenHeight); ctx.restore()
  drawTemplateBrandRow(ctx, brand, width, height * .04)
  drawTemplateInvitation(ctx, brand, width, height, '#fff')
  ctx.restore()
}

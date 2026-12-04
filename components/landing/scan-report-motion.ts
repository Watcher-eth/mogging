import { createCanvasPainter, type CanvasPainter } from '@/lib/creator/canvas-layout'
import type { ReportRegion } from '@/lib/creator/mock-report'
import { reportUi } from '@/lib/creator/mobile-report-ui'
import { smoothMotion } from '@/lib/creator/report-motion'
import { drawReportPortraitFade, reportPortraitProjection, type ReportPortraitCrop } from '@/lib/creator/report-portrait'
import { nativeReportEntry } from '@/lib/creator/report-tour'

const width = 269
export const scanPortraitFrame = { x: (390 - width) / 2, y: 226, width, height: width / .68, radius: 34 }
export const scanDuration = 2500
export const secondScanPass = 1320
export const reportEntranceDuration = 2250
export const reportPreviewScroll = { start: reportEntranceDuration + 1250, duration: 920, distance: 184 }
const portraitTravel = 650
const portraitFinish = 820
const scoreStart = 625
const scoreStagger = 115
const tileStart = 880
const tileStagger = 115
const tileParts = { surface: 0, label: 65, visual: 115, value: 190, grade: 230 }

function reveal(elapsed: number, at: number, duration: number) {
  const amount = Math.max(0, Math.min(1, (elapsed - at) / duration))
  return 1 - (1 - amount) ** 3
}

export function reportControlEntry(elapsed: number, index: number) {
  return reveal(elapsed, 440 + index * 85, 360)
}

export function createReportEntrance(image: HTMLImageElement | null, crop: ReportPortraitCrop | undefined, regions: ReportRegion[], viewport: { width: number; height: number }, heroHeight: number) {
  const from = scanPortraitFrame
  const to = { x: 0, y: 0, width: viewport.width, height: heroHeight, radius: 0 }
  const source = image && reportPortraitProjection(image, from)
  const target = image && reportPortraitProjection(image, to, crop)
  const tiles = new Map(regions.filter(region => region.id.startsWith('feature:')).map((region, index) => [region.id, tileStart + index * tileStagger]))

  const paint = (elapsed: number): CanvasPainter => {
    const travel = smoothMotion(elapsed / portraitTravel)
    const blend = smoothMotion((elapsed - portraitTravel) / (portraitFinish - portraitTravel))
    const mix = (start: number, end: number) => start + (end - start) * travel
    const settle = (at: number, lift: number, scale = 1, duration = 390) => {
      const opacity = reveal(elapsed, at, duration)
      return { opacity, y: lift * (1 - opacity), scale: scale + (1 - scale) * opacity }
    }
    const paintNode = createCanvasPainter(node => {
      if (node.id === 'hero-fade') return { opacity: Number(travel === 1) }
      if (node.id === 'overlay') return { opacity: reveal(elapsed, 490, 530) }
      if (node.id === 'report-status') return { opacity: reveal(elapsed, 160, 400) }
      if (node.id === 'report-share') return settle(1330, 1.4, 1, 470)
      if (node.id === 'scores/current') return settle(scoreStart, 14)
      if (node.id === 'scores/potential') return settle(scoreStart + scoreStagger, 14)
      const [tile, part] = node.id.split('/')
      const start = tiles.get(tile)
      if (start === undefined) return {}
      if (!part) return settle(start, 7, .975, 490)
      return settle(start + (tileParts[part as keyof typeof tileParts] ?? 0), part === 'surface' ? 0 : 10, 1, 380)
    })
    return (ctx, node) => {
      if (elapsed <= (tiles.get(node.id) ?? -1)) return
      if (node.id === 'background' && elapsed < 540) {
        ctx.save()
        ctx.fillStyle = '#020202'
        ctx.fillRect(0, 0, to.width, viewport.height)
        ctx.globalAlpha *= smoothMotion(elapsed / 540)
        ctx.fillStyle = reportUi.panel
        ctx.fillRect(0, 0, to.width, viewport.height)
        ctx.restore()
      } else if (node.id === 'hero' && image && source && target && blend < 1) {
        // Interpolate the image crop independently of the rounded aperture.
        const x = mix(from.x, to.x), y = mix(from.y, to.y)
        const width = mix(from.width, to.width), height = mix(from.height, to.height)
        ctx.save()
        ctx.beginPath()
        ctx.roundRect(x, y, width, height, mix(from.radius, 0))
        ctx.clip()
        ctx.drawImage(image, mix(from.x + source.offsetX, target.offsetX), mix(from.y + source.offsetY, target.offsetY),
          mix(source.renderedWidth, target.renderedWidth), mix(source.renderedHeight, target.renderedHeight))
        ctx.fillStyle = `rgba(0,0,0,${.2 * (1 - travel)})`
        ctx.fillRect(x, y, width, height)
        if (travel < 1) {
          ctx.translate(x, y)
          ctx.globalAlpha *= smoothMotion((elapsed - 365) / (portraitTravel - 365))
          drawReportPortraitFade(ctx, width, height)
        }
        ctx.restore()
        if (blend > 0) {
          ctx.save()
          ctx.globalAlpha *= blend
          paintNode(ctx, node)
          ctx.restore()
        }
      } else paintNode(ctx, node)
    }
  }

  return {
    paint,
    scoreProgress: (elapsed: number, index: number) => nativeReportEntry(elapsed - scoreStart - index * scoreStagger - 75),
    featureProgress: (elapsed: number, id: string) => nativeReportEntry(elapsed - (tiles.get(id) ?? tileStart) - tileParts.visual),
  }
}

import { videoTickerMotion, videoBrandFrame } from './video-branding'
import { videoSize } from './video-layout'
import { sampleCaptionAppearance } from './caption-contrast'
import { originalVideoContext } from './video-theme'

export type CreatorBrand = { logo: HTMLCanvasElement; appStore: HTMLImageElement; googlePlay?: HTMLImageElement }
let loading: Promise<CreatorBrand> | undefined
export function loadCreatorBrand() {
  return loading ??= Promise.all(['/favicon.png', '/app-store-icon.png'].map(src => new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => { loading = undefined; reject(new Error('Creator branding could not be loaded')) }
    image.src = src
  }))).then(([image, appStore]) => {
    const logo = document.createElement('canvas')
    logo.width = image.width; logo.height = image.height
    const ctx = logo.getContext('2d')!
    ctx.beginPath(); ctx.roundRect(0, 0, logo.width, logo.height, Math.min(logo.width, logo.height) * .2); ctx.clip(); ctx.drawImage(image, 0, 0)
    return { logo, appStore }
  })
}

let closingBrand: Promise<CreatorBrand> | undefined
export function loadClosingCreatorBrand() {
  const googlePlay = () => new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Google Play branding could not be loaded'))
    image.src = '/google-play-icon.svg'
  })
  return closingBrand ??= Promise.all([loadCreatorBrand(), googlePlay()])
    .then(([brand, googlePlay]) => ({ ...brand, googlePlay }))
    .catch(error => { closingBrand = undefined; throw error })
}

export function brandLockupLayout(ctx: CanvasRenderingContext2D, width: number) {
  const size = width * .125, gap = width * .035, fontSize = width * .071
  const name = 'Mogging: Face Scan'
  ctx.save(); ctx.font = `500 ${fontSize}px "Mogging Share", Arial, sans-serif`
  const total = ctx.measureText(name).width + size * 2 + gap * 2
  ctx.restore()
  return { size, gap, fontSize, name, total, left: (width - total) / 2 }
}

export function drawBrandLockup(ctx: CanvasRenderingContext2D, brand: CreatorBrand | null, x: number, y: number, width: number, ink = '#f4f5f3') {
  const { size, gap, fontSize, name, total, left } = brandLockupLayout(ctx, width)
  ctx.save()
  ctx.font = `500 ${fontSize}px "Mogging Share", Arial, sans-serif`
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = ink
  if (brand) {
    for (const [index, icon] of [brand.logo, brand.appStore].entries()) {
      const iconX = x + left + (index === 0 ? 0 : total - size)
      ctx.save(); ctx.beginPath(); ctx.roundRect(iconX, y, size, size, size * .3); ctx.clip()
      ctx.drawImage(icon, iconX, y, size, size); ctx.restore()
    }
  }
  ctx.fillText(name, x + left + size + gap, y + size / 2)
  ctx.restore()
}

export function drawMoggingWatermark(ctx: CanvasRenderingContext2D, ink: string) {
  ctx.save(); ctx.globalAlpha *= .1
  ctx.font = '500 28px "Mogging Share", Arial, sans-serif'
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = ink
  if (ink === '#fff') { ctx.shadowColor = '#0001'; ctx.shadowBlur = 4 }
  ctx.fillText('Mogging', 0, 18); ctx.restore()
}

export function drawScanInvitation(ctx: CanvasRenderingContext2D, brand: CreatorBrand | null, frame: { x: number; y: number; width: number; height: number }, ink = '#171717', scale = 1) {
  const text = 'Get your scan on Mogging.com', size = 40 * scale, gap = 12 * scale
  ctx.save(); ctx.font = `500 ${size}px "Mogging Share", Arial, sans-serif`
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
  const width = ctx.measureText(text).width + (brand ? size + gap : 0), x = frame.x + (frame.width-width)/2
  ctx.fillStyle = ink === '#fff' ? '#12121470' : '#ffffffb3'
  ctx.beginPath(); ctx.roundRect(x-10,frame.y,width+20,frame.height,frame.height/2);ctx.fill()
  if (brand) { ctx.save();ctx.beginPath();ctx.roundRect(x,frame.y+(frame.height-size)/2,size,size,10);ctx.clip();ctx.drawImage(brand.logo,x,frame.y+(frame.height-size)/2,size,size);ctx.restore() }
  ctx.fillStyle = ink; ctx.fillText(text,x+(brand ? size+gap : 0),frame.y+frame.height/2)
  ctx.restore()
}

export function drawTemplateBrandRow(ctx: CanvasRenderingContext2D, brand: CreatorBrand | null, width: number, y: number, ink?: string) {
  const x = width * .055
  const height = width * .15
  const iconSize = width * .075
  const padding = width * .025
  const textX = x + padding + iconSize + width * .02
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, width * .89, height, width * .035)
  ctx.clip()
  ctx.filter = `blur(${width * .018}px)`
  ctx.drawImage(ctx.canvas, 0, 0)
  ctx.filter = 'none'
  ctx.fillStyle = 'rgba(245,245,247,.88)'
  ctx.fillRect(x, y, width * .89, height)
  if (brand) {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x + padding, y + padding, iconSize, iconSize, iconSize * .23)
    ctx.clip()
    ctx.drawImage(brand.logo, x + padding, y + padding, iconSize, iconSize)
    ctx.restore()
  }
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#1c1c1e'
  ctx.font = `600 ${width * .033}px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Mogging Share", Arial, sans-serif`
  ctx.fillText('Mogging Face scan', textX, y + padding)
  ctx.fillStyle = '#6e6e73'
  ctx.textAlign = 'right'
  ctx.font = `400 ${width * .024}px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Mogging Share", Arial, sans-serif`
  ctx.fillText('now', x + width * .89 - padding, y + padding)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#3a3a3c'
  ctx.font = `400 ${width * .032}px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Mogging Share", Arial, sans-serif`
  ctx.fillText('Get your scan and uncover your', textX, y + width * .067)
  ctx.fillText('true potential today', textX, y + width * .101)
  ctx.restore()
}

export function drawTemplateInvitation(ctx: CanvasRenderingContext2D, brand: CreatorBrand | null, width: number, bottom: number, ink?: string) {
  const scale = width / 1316
  ctx.save()
  ctx.scale(scale, scale)
  drawScanInvitation(ctx, brand, { x: 0, y: bottom / scale - 112, width: 1316, height: 92 }, ink, 1.45)
  ctx.restore()
}

/** Shared composition-clock CTA: identical placement, contrast and cadence in every renderer. */
export function drawScanTicker(ctx: CanvasRenderingContext2D, brand: CreatorBrand | null, timeMs: number, reduced = false, width: number = videoSize.width, height: number = videoSize.height, fallbackInk = '#171717') {
  const motion = videoTickerMotion(timeMs,reduced)
  if(!brand || !motion || motion.opacity<=0)return
  const raw=originalVideoContext(ctx),frame=videoBrandFrame(true)
  raw.save();raw.scale(width/videoSize.width,height/videoSize.height)
  raw.globalAlpha*=motion.opacity;raw.translate(0,motion.offset)
  const appearance=sampleCaptionAppearance(raw,frame,fallbackInk)
  raw.filter=motion.blur?`blur(${motion.blur}px)`:'none'
  drawScanInvitation(raw,brand,frame,appearance.ink)
  raw.restore()
}

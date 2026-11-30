export function coverBeatShot(sourceWidth: number, sourceHeight: number, width: number, height: number, zoom = 1, pan = 0, focusY?: number, angle = 0) {
  const fitWidth = width * Math.cos(angle) + height * Math.abs(Math.sin(angle))
  const fitHeight = height * Math.cos(angle) + width * Math.abs(Math.sin(angle))
  const scale = Math.max(fitWidth / sourceWidth, fitHeight / sourceHeight) * Math.max(1, zoom)
  const w = sourceWidth * scale
  const h = sourceHeight * scale
  const overflowX = Math.max(0, w - fitWidth)
  const x = Math.max(-overflowX, Math.min(0, -overflowX / 2 + pan)) - (fitWidth - width) / 2
  // Keep slightly more room above the subject when the frame crops the source vertically.
  const y = Math.max(fitHeight - h, Math.min(0, focusY === undefined ? (fitHeight - h) * .44 : fitHeight * .42 - h * focusY)) -
    (fitHeight - height) / 2
  return { x, y, w, h, scale }
}

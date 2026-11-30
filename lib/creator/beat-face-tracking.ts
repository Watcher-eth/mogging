import type { FaceLandmarksPayload, NormalizedPoint } from './mobile-overlay-engine/landmarks'

export function stabilizeBeatFace(previous: FaceLandmarksPayload | null, current: FaceLandmarksPayload): FaceLandmarksPayload | null {
  if (!previous) return current
  const before = previous.anchors.noseTip
  const after = current.anchors.noseTip
  if (!before || !after) return current
  const dx = after.x - before.x
  const dy = after.y - before.y
  // Reject a sudden detector jump, then let the renderer reacquire the face.
  const faceWidth = Math.abs((previous.anchors.rightCheek?.x ?? before.x) - (previous.anchors.leftCheek?.x ?? before.x))
  if (Math.hypot(dx, dy) > Math.max(.035, faceWidth * .33)) return null
  const movement = Math.hypot(dx, dy) * current.image.width
  const follow = .32 + .5 * Math.min(1, movement / 5)
  const point = (old: NormalizedPoint | undefined, next: NormalizedPoint) => old ? {
    x: old.x + dx * follow + (next.x - old.x - dx) * .42,
    y: old.y + dy * follow + (next.y - old.y - dy) * .42,
  } : next
  const anchors = { ...current.anchors }
  for (const key of Object.keys(anchors) as Array<keyof typeof anchors>) {
    if (anchors[key]) anchors[key] = point(previous.anchors[key], anchors[key]!)
  }
  const contours = { ...current.contours }
  for (const key of Object.keys(contours) as Array<keyof typeof contours>) {
    const old = previous.contours?.[key]
    const next = contours[key]
    if (old && next && old.length === next.length) contours[key] = next.map((p, i) => point(old[i], p))
  }
  return { ...current, anchors, contours }
}

import type { FaceLandmarkAnchors, FaceLandmarksPayload, NormalizedPoint } from './landmarks'

type Anchor = keyof FaceLandmarkAnchors
type Span = readonly [Anchor, Anchor]
const cheekWidth: Span = ['leftCheek', 'rightCheek']
const mouthWidth: Span = ['mouthLeft', 'mouthRight']
const eyeWidth: Span = ['leftEyeOuter', 'rightEyeOuter']

const measures = [
  { id: 'eye_spacing', goals: ['eyes', 'symmetry'], label: 'Inner eye spacing', reference: 'the distance between your outer eye corners', pair: ['leftEyeInner', 'rightEyeInner'], scale: eyeWidth },
  { id: 'jaw_width', goals: ['jaw', 'cheekbones'], label: 'Jaw width', reference: 'your cheek width', pair: ['jawLeft', 'jawRight'], scale: cheekWidth },
  { id: 'mouth_width', goals: ['lips'], label: 'Mouth width', reference: 'your cheek width', pair: mouthWidth, scale: cheekWidth },
  { id: 'brow_spacing', goals: ['eyebrows'], label: 'Brow spacing', reference: 'your cheek width', pair: ['leftBrow', 'rightBrow'], scale: cheekWidth },
  { id: 'lower_face_span', goals: ['overall'], label: 'Nose-to-chin distance', reference: 'the distance from your nose bridge to your chin', pair: ['noseTip', 'chin'], scale: ['noseBridge', 'chin'] },
] satisfies { id: string; goals: string[]; label: string; reference: string; pair: Span; scale: Span }[]

export function getPreviewFinding(landmarks: FaceLandmarksPayload | null, goals: readonly string[] = []) {
  if (!landmarks || landmarks.source !== 'mediapipe-face-landmarker' || landmarks.confidence < 0.75
    || Math.abs(landmarks.quality?.yawRadians ?? 0) > 0.3 || Math.abs(landmarks.quality?.rollRadians ?? 0) > 0.35) return null

  const { anchors, image } = landmarks
  const inFrame = (point: NormalizedPoint | undefined): point is NormalizedPoint =>
    Boolean(point && point.x > 0 && point.x < 1 && point.y > 0 && point.y < 1)
  const distance = ([a, b]: Span) => {
    const first = anchors[a], second = anchors[b]
    return inFrame(first) && inFrame(second) ? Math.hypot((first.x - second.x) * image.width, (first.y - second.y) * image.height) : 0
  }

  // Use measurements worth showing for the visitor's selected goals. Unsupported
  // goals get the general measurement when the relevant anchors are reliable.
  const preferred = goals.flatMap(goal => measures.filter(measure => measure.goals.includes(goal)))
  for (const measure of new Set([...preferred, measures[4], measures[0]])) {
    const denominator = distance(measure.scale)
    const relative = denominator >= 0.04 * Math.min(image.width, image.height) ? distance(measure.pair) / denominator : 0
    if (relative < 0.1 || relative >= 1 || !Number.isFinite(relative)) continue
    return { id: measure.id, label: measure.label, reference: measure.reference, percent: Math.round(relative * 100) }
  }
  return null
}

import type { FaceLandmarksPayload, NormalizedPoint } from '@/lib/analysis/landmarks'
import type { SkinAgeComparison } from '@/lib/analysis-v2/skin-age-cohort'

const outlineColor = '#3e657d'
const fill = '#edf4f8'
const plotWidth = 320
const padding = 14

export function SkinAgeDetail({ estimate, comparison, preview }: {
  estimate?: number | null; comparison?: SkinAgeComparison; preview: boolean
}) {
  const counts = comparison?.counts
  const total = counts ? counts.younger + counts.same + counts.older : 0
  return <>
    <div className="member-eval-score">
      <strong>{estimate ?? '—'}</strong>
      <small>{estimate != null ? 'years · scan estimate' : 'Estimate unavailable'}</small>
    </div>
    {comparison?.age != null && <p className="member-age-profile">Your age <b>{comparison.age}</b></p>}
    {counts && total > 0 ? <figure className="member-age-cohort">
      <figcaption>{preview ? 'Example' : 'Mogging members'} ages {comparison.group} · {total} people</figcaption>
      <div className="member-age-track" aria-hidden="true">
        {(['younger', 'same', 'older'] as const).map(key => counts[key] > 0 && <span key={key} data-tone={key} style={{ flexGrow: counts[key] }} />)}
      </div>
      <dl>
        <div><dt>Look younger</dt><dd>{counts.younger}</dd></div>
        <div><dt>Same age</dt><dd>{counts.same}</dd></div>
        <div><dt>Look older</dt><dd>{counts.older}</dd></div>
      </dl>
    </figure> : <p className="member-age-cohort-empty">
      {estimate == null ? 'Available on supported scans.' : comparison?.age == null ? comparison ? 'A profile age is needed to compare.' : 'Age group comparison unavailable.' : 'Too few scans in your age group to compare.'}
    </p>}
  </>
}

function imagePoint(landmarks: FaceLandmarksPayload, point: NormalizedPoint) {
  return { x: point.x * landmarks.image.width, y: point.y * landmarks.image.height }
}

function outlinePath(points: NormalizedPoint[], closed = false) {
  const at = (index: number) => points[closed ? (index + points.length) % points.length : Math.min(points.length - 1, Math.max(0, index))]
  const format = ({ x, y }: NormalizedPoint) => `${x.toFixed(2)} ${y.toFixed(2)}`
  const segmentCount = closed ? points.length : points.length - 1
  let path = `M${format(points[0])}`
  for (let index = 0; index < segmentCount; index++) {
    const previous = at(index - 1), start = at(index), end = at(index + 1), next = at(index + 2)
    const firstControl = { x: start.x + (end.x - previous.x) / 6, y: start.y + (end.y - previous.y) / 6 }
    const secondControl = { x: end.x - (next.x - start.x) / 6, y: end.y - (next.y - start.y) / 6 }
    path += ` C${format(firstControl)} ${format(secondControl)} ${format(end)}`
  }
  return closed ? path + ' Z' : path
}

export function EyeOutlines({ landmarks }: { landmarks: FaceLandmarksPayload | null }) {
  const left = landmarks?.contours?.leftEye
  const right = landmarks?.contours?.rightEye
  if (!landmarks || !left || !right || left.length < 4 || right.length < 4) return null

  const paths = [left, right].map(path => path.map(point => imagePoint(landmarks, point)))
  const all = paths.flat()
  const xMin = Math.min(...all.map(point => point.x))
  const yMin = Math.min(...all.map(point => point.y))
  const width = Math.max(...all.map(point => point.x)) - xMin
  const height = Math.max(...all.map(point => point.y)) - yMin
  if (width < 1 || height < 1) return null

  const scale = Math.min((plotWidth - 2 * padding) / width, 68 / height)
  const offset = (plotWidth - width * scale) / 2
  const project = (point: NormalizedPoint) => ({ x: offset + (point.x - xMin) * scale, y: 8 + (point.y - yMin) * scale })
  const pupils = [landmarks.anchors.leftPupil, landmarks.anchors.rightPupil].flatMap(point => point ? [project(imagePoint(landmarks, point))] : [])
  return <svg className="member-eye-outline" aria-label="Eye outlines from your latest scan" role="img" viewBox={`0 0 ${plotWidth} ${height * scale + 16}`}>
    {paths.map((path, index) => <path key={index} d={outlinePath(path.map(project), true)} fill={fill} stroke={outlineColor} strokeWidth="2" strokeLinejoin="round" />)}
    {pupils.map(({ x, y }, index) => <circle key={index} cx={x} cy={y} r="3.3" fill={outlineColor} />)}
  </svg>
}

export function ChinOutline({ landmarks, widthRatio }: { landmarks: FaceLandmarksPayload | null; widthRatio?: number }) {
  const jaw = landmarks?.contours?.jawline ?? landmarks?.contours?.faceOutline
  const anchors = landmarks?.anchors
  if (!landmarks || !jaw || jaw.length < 5 || !anchors?.jawLeft || !anchors.jawRight || !anchors.chin) {
    return widthRatio != null ? <p className="member-chin-caption">Chin / jaw width <b>{widthRatio.toFixed(2)}×</b></p> : null
  }

  const [left, right] = [anchors.jawLeft, anchors.jawRight].map(point => imagePoint(landmarks, point)).sort((a, b) => a.x - b.x)
  const span = Math.hypot(right.x - left.x, right.y - left.y)
  if (span < 1) return null
  const cos = (right.x - left.x) / span, sin = (right.y - left.y) / span
  const basis = (point: NormalizedPoint) => {
    const { x, y } = imagePoint(landmarks, point)
    return { x: (x - left.x) * cos + (y - left.y) * sin, y: (y - left.y) * cos - (x - left.x) * sin }
  }
  const chin = basis(anchors.chin)
  if (chin.y <= 0) return null

  const contour = jaw.map(basis)
  const distance = (point: NormalizedPoint, x: number) => Math.hypot(point.x - x, point.y)
  const nearest = (target: number) => contour.reduce((best, point, index) =>
    distance(point, target) < distance(contour[best], target) ? index : best, 0)
  const start = nearest(0), end = nearest(span)
  const lowerJaw = contour.slice(Math.min(start, end), Math.max(start, end) + 1)
  if (lowerJaw.length < 3 || !lowerJaw.some(point => point.y >= chin.y * .85)) {
    return widthRatio != null ? <p className="member-chin-caption">Chin / jaw width <b>{widthRatio.toFixed(2)}×</b></p> : null
  }

  const cut = chin.y * .65
  const crossings = lowerJaw.flatMap((point, index) => {
    const next = lowerJaw[index + 1]
    if (!next || (point.y < cut) === (next.y < cut)) return []
    return [point.x + (next.x - point.x) * (cut - point.y) / (next.y - point.y)]
  })
  const cutWidth = crossings.length >= 2 ? Math.max(...crossings) - Math.min(...crossings) : null
  const scale = Math.min((plotWidth - 2 * padding) / span, 64 / chin.y)
  const offset = (plotWidth - span * scale) / 2
  const project = (point: NormalizedPoint) => ({ x: offset + point.x * scale, y: 10 + point.y * scale })
  const [a, b] = cutWidth === null ? [] : [Math.min(...crossings), Math.max(...crossings)].map(x => project({ x, y: cut }))
  const rulerY = 17 + chin.y * scale
  return <figure className="member-chin-detail">
    <svg viewBox={`0 0 ${plotWidth} ${rulerY + 9}`} aria-hidden="true">
      <path d={outlinePath(lowerJaw.map(project))} fill="none" stroke={outlineColor} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {a && b && <>
        <path d={`M${a.x} ${a.y}V${rulerY} M${b.x} ${b.y}V${rulerY}`} fill="none" stroke="#91a6b5" strokeWidth="1.5" strokeDasharray="2 4" />
        <path d={`M${a.x} ${rulerY}H${b.x} M${a.x} ${rulerY-3}v6 M${b.x} ${rulerY-3}v6`} fill="none" stroke={outlineColor} strokeWidth="2.5" strokeLinecap="round" />
      </>}
    </svg>
    {cutWidth != null ? <figcaption className="member-chin-caption">Chin width <b>{Math.round(cutWidth / span * 100)}% of jaw width</b></figcaption>
      : widthRatio != null && <figcaption className="member-chin-caption">Chin / jaw width <b>{widthRatio.toFixed(2)}×</b></figcaption>}
  </figure>
}

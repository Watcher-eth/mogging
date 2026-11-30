export const beatStyles = {
  faster: { label: 'Faster', description: 'Sharp cuts and quick punch-ins', rhythms: [[1, 1, 2], [2, 1, 1, 1], [1, 2, 2]], transitions: ['cut', 'punch', 'swing'], guides: ['eyes', 'jaw', 'cheeks.contour', 'brows.arch', 'jaw.height'] },
  motion: { label: 'More motion', description: 'Swishes, pans and face guides', rhythms: [[2, 1, 2], [2, 2, 1], [3, 1, 1, 2]], transitions: ['swish', 'cut', 'punch', 'swing'], guides: ['proportions', 'cheeks.height', 'jaw.jaw-shape', 'nose.bridge', 'skin', 'cheeks.contour'] },
  cinematic: { label: 'Cinematic', description: 'Long holds and gentle push-ins', rhythms: [[3, 2, 3], [4, 2, 2], [2, 3, 4]], transitions: ['cut', 'punch'], guides: ['jaw', 'brows.arch', 'proportions', 'cheeks.midface', 'mouth'] },
} as const
export type BeatStyle = keyof typeof beatStyles
type BeatTransition = typeof beatStyles[BeatStyle]['transitions'][number]
export const beatTransitionModes = { auto: 'By editing style', clean: 'Clean cuts', dynamic: 'More transitions' } as const
export type BeatTransitionMode = keyof typeof beatTransitionModes
export const beatEditLength = { min: 13, default: 15, max: 20 } as const
export const minimumSoundtrackLength = 5
export const beatRatios = { '1:1': 'Square · 1:1', '9:16': 'Vertical · 9:16', 'stretched': 'Stretched · 9:16' } as const
export type BeatRatio = keyof typeof beatRatios
export const beatCasts = { solo: 'Marlon solo', duo: 'Marlon & Lacy' } as const
export type BeatCast = keyof typeof beatCasts
type BeatClip = {
  duration: number
  source?: string
  cast?: string
  origin?: string
  width?: number
  height?: number
  look?: string
  group?: boolean
  reportWide?: boolean
}

const minimumShotFrames = 6
const introReportFrames = 75
const closingReportFrames = 30

function portraitFootage(clip: BeatClip) {
  return !!clip.width && !!clip.height && clip.width / clip.height <= .8
}

type BeatHit = { time: number; strength: number }
type BeatGrid = { beats: number[]; accents: number[]; sectionChanges: number[]; hits?: BeatHit[]; drops?: BeatHit[] }

export function steadyBeatGrid(duration: number): BeatGrid {
  return { beats: Array.from({ length: Math.ceil(duration * 2) }, (_, index) => index / 2), accents: [], sectionChanges: [] }
}

export function detectBeatGrid(audio: Pick<AudioBuffer, 'sampleRate' | 'length' | 'numberOfChannels' | 'getChannelData'>): BeatGrid {
  const hop = Math.round(audio.sampleRate / 200)
  const channels = Array.from({ length: audio.numberOfChannels }, (_, index) => audio.getChannelData(index))
  const bands = [115, 780, 3500]
  const coefficients = bands.map(frequency => 1 - Math.exp(-2 * Math.PI * frequency / audio.sampleRate))
  const state = channels.map(() => bands.map(() => 0))
  const previous = bands.map(() => 0)
  const envelopes = bands.map((): number[] => [])
  const energyTotals = bands.map(() => [0])
  // Separate kick, midrange and snare/hat attacks so bass notes don't dictate the whole edit.
  for (let start = 0; start + hop <= Math.min(audio.length, 22 * audio.sampleRate); start += hop) {
    const power = bands.map(() => 0)
    for (let sample = start; sample < start + hop; sample++) {
      for (let channel = 0; channel < channels.length; channel++) {
        const value = channels[channel][sample]
        let lower = 0
        for (let band = 0; band < bands.length; band++) {
          state[channel][band] += coefficients[band] * (value - state[channel][band])
          const level = state[channel][band] - lower
          power[band] += level * level
          lower = state[channel][band]
        }
      }
    }
    power.forEach((sum, band) => {
      const energy = Math.log1p(60 * Math.sqrt(sum / (hop * channels.length)))
      envelopes[band].push(Math.max(0, energy - previous[band]))
      energyTotals[band].push(energyTotals[band].at(-1)! + energy)
      previous[band] = energy
    })
  }
  const scales = envelopes.map(values => Math.max(.025, [...values].sort((a, b) => a - b)[Math.floor(values.length * .92)] ?? 0))
  const weights = [.52, .28, .2]
  const flux = envelopes[0].map((_, index) => envelopes.reduce(
    (sum, values, band) => sum + weights[band] * Math.min(3, values[index] / scales[band]), 0,
  ))
  const hopsPerSecond = audio.sampleRate / hop
  const peakNear = (center: number, radius: number) => {
    let peak = Math.max(0, Math.min(flux.length - 1, center))
    for (let i = Math.max(0, center - radius); i <= Math.min(flux.length - 1, center + radius); i++) {
      if (flux[i] > flux[peak]) peak = i
    }
    return peak
  }
  const tolerance = Math.round(.022 * hopsPerSecond)
  const pulseEnergy = envelopes[0].map((value, index) =>
    .68 * Math.log1p(value / scales[0]) + .32 * flux[index])
  const pulsePeaks = pulseEnergy.map((_, index) => {
    let maximum = 0
    for (let at = Math.max(0, index - tolerance); at <= Math.min(pulseEnergy.length - 1, index + tolerance); at++) {
      maximum = Math.max(maximum, pulseEnergy[at])
    }
    return maximum
  })
  let best = { score: 0, period: 0, phase: 0 }
  for (let period = Math.round(.31 * hopsPerSecond); period <= Math.round(.86 * hopsPerSecond); period++) {
    let repeats = 0
    let energy = 0
    for (let at = 0; at + period < pulseEnergy.length; at++) {
      repeats += pulseEnergy[at] * pulsePeaks[at + period]
      energy += pulseEnergy[at] * pulsePeaks[at]
    }
    const recurrence = energy ? repeats / energy : 0
    for (let phase = 0; phase < period; phase++) {
      let score = 0, count = 0, hits = 0
      for (let i = phase; i < pulsePeaks.length; i += period) {
        const attack = pulsePeaks[i]
        score += Math.min(2, attack)
        if (attack >= .16) hits++
        count++
      }
      const fit = score / count * (.45 + .55 * hits / count) * (.04 + .96 * Math.min(1, recurrence) ** 4)
      if (count >= 5 && fit > best.score) best = { score: fit, period, phase }
    }
  }
  if (best.score >= .2 && best.period / hopsPerSecond >= .68) {
    const half = Math.round(best.period / 2)
    const halfWindow = Math.round(.034 * hopsPerSecond)
    let supported = 0
    let pairs = 0
    for (let pulse = best.phase; pulse + half < flux.length; pulse += best.period) {
      const main = peakNear(pulse, halfWindow)
      const middle = peakNear(pulse + half, halfWindow)
      const mainBass = envelopes[0][main]
      if (flux[main] < .18) continue
      pairs++
      if (flux[middle] >= flux[main] * .65 && envelopes[0][middle] >= mainBass * .57) supported++
    }
    if (pairs >= 5 && supported / pairs >= .65) {
      best = { ...best, period: best.period / 2, phase: best.phase % (best.period / 2) }
    }
  }
  // Keep separately detected attacks, including syncopation between pulse markers.
  const bandStrength = (at: number) => envelopes.reduce(
    (sum, band, index) => sum + weights[index] * Math.log1p(band[at] / scales[index]), 0,
  )
  const separation = Math.round(.115 * hopsPerSecond)
  const hitThreshold = .46
  const attacks: number[] = []
  for (let at = 1; at < flux.length - 1; at++) {
    if (flux[at] < .5 || flux[at] <= flux[at - 1] || flux[at] < flux[at + 1] || bandStrength(at) < hitThreshold) continue
    const previous = attacks.at(-1)
    if (previous === undefined || at - previous >= separation) attacks.push(at)
    else if (bandStrength(at) > bandStrength(previous)) attacks[attacks.length - 1] = at
  }
  const room = Math.round(.025 * hopsPerSecond)
  const hits = attacks.map(peak => {
    let attack = peak
    while (attack > Math.max(0, peak - room) && flux[attack - 1] > flux[peak] * .28) attack--
    return { time: (attack + .5) / hopsPerSecond, strength: bandStrength(peak) }
  })
  const beats: number[] = []
  const accents: number[] = []
  if (best.score >= .2) {
    // Find a path through the onset peaks. A single loud offbeat cannot move
    // the grid unless the surrounding beats support that timing too.
    const radius = Math.round(best.period * .19)
    const first = best.phase
    const rows: { at: number; score: number; previous: number }[][] = []
    for (let pulse = first; pulse < flux.length; pulse += best.period) {
      const expected = Math.round(pulse)
      const prior = rows.at(-1)
      const row = []
      for (let at = Math.max(0, expected - radius); at <= Math.min(flux.length - 1, expected + radius); at++) {
        const onset = Math.min(pulseEnergy[at], 2.5)
        const evidence = onset - .26 * ((at - expected) / Math.max(1, radius)) ** 2
        let previous = -1
        let score = prior ? -Infinity : evidence
        prior?.forEach((point, index) => {
          const spacing = (at - point.at - best.period) / best.period
          const cost = point.score + evidence - 24 * spacing ** 2
          if (cost > score) {
            score = cost
            previous = index
          }
        })
        row.push({ at, score, previous })
      }
      rows.push(row)
    }
    const last = rows.at(-1)!
    let cursor = last.reduce((bestIndex, point, index) => point.score > last[bestIndex].score ? index : bestIndex, 0)
    for (let row = rows.length - 1; row >= 0; row--) {
      const point = rows[row][cursor]
      const peak = point.at
      const hitIndex = attacks.findIndex(at => Math.abs(at - peak) <= Math.round(.023 * hopsPerSecond))
      beats.push(hitIndex >= 0 ? hits[hitIndex].time : (peak + .5) / hopsPerSecond)
      accents.push(hitIndex >= 0 ? hits[hitIndex].strength : bandStrength(peak))
      cursor = point.previous
    }
    beats.reverse()
    accents.reverse()
  }
  if (!beats.length && hits.length < 3) throw new Error('No clear beat was detected. Choose a track with a stronger rhythm.')

  // Detect a rise in the sustained mix separately from the onset's strength.
  // This distinguishes a drop from a lone kick or a section getting quieter.
  const window = Math.round(.6 * hopsPerSecond)
  const gap = Math.round(.045 * hopsPerSecond)
  const changeAt = (time: number, rising = false) => {
    const before = Math.round(time * hopsPerSecond) - gap
    const after = before + 2 * gap
    if (before < window || after + window >= energyTotals[0].length) return 0
    return energyTotals.reduce((sum, band, index) => {
      const earlier = band[before] - band[before - window]
      const later = band[after + window] - band[after]
      return sum + weights[index] * (rising ? later - earlier : Math.abs(later - earlier)) / window
    }, 0)
  }
  const change = beats.map(time => changeAt(time))
  const typicalChange = [...change].sort((a, b) => a - b)[Math.floor(change.length / 2)] ?? 0
  const changeFloor = Math.max(.22, typicalChange * 2.5)
  const sectionChanges = change.map((value, index) =>
    value >= changeFloor && value > (change[index - 1] ?? 0) && value >= (change[index + 1] ?? 0) ? value : 0)
  const drops = hits.map(hit => ({ time: hit.time, strength: changeAt(hit.time, true) }))
    .filter((hit, index, all) => hit.strength >= changeFloor &&
      !all.some(other => Math.abs(other.time - hit.time) < .38 && other.strength > hit.strength))
  if (!beats.length) return { ...steadyBeatGrid(audio.length / audio.sampleRate), hits, drops }
  return { beats, accents, sectionChanges, hits, drops }
}

type BeatEditPlan = { frames: number; shots: { clip: number; start: number; end: number; offset: number; guide: string; overlayHold?: boolean; direction: number; transition: BeatTransition; transitionFrames: number }[]; filmGrade?: { start: number; end: number }; introReport: { start: number; end: number }; reportStart: number; captionEnd: number }

export function planBeatEdit(beatGrid: ReturnType<typeof steadyBeatGrid>, clips: readonly BeatClip[], {
  style, variation, duration, cast, previousClips, transitionMode, ratio,
}: { style: BeatStyle; variation: number; duration: number; cast: BeatCast; previousClips: readonly number[]; transitionMode: BeatTransitionMode; ratio: BeatRatio }): BeatEditPlan {
  const squarePacing = ratio !== '9:16'
  const { beats: grid, accents, sectionChanges, hits = [], drops = [] } = beatGrid
  const frames = Math.round(duration * 30)
  const reportStart = frames - closingReportFrames
  const footageEnd = reportStart - introReportFrames
  if (footageEnd < 30 || clips.length < 3) throw new Error('This edit needs more footage before the closing report.')
  const markers = new Map<number, { accent: number; change: number; attack?: boolean; beat?: boolean }>()
  grid.forEach((time, index) => {
    const frame = Math.round(time * 30)
    if (!Number.isFinite(frame) || frame < minimumShotFrames) return
    const previous = markers.get(frame)
    markers.set(frame, {
      accent: Math.max(previous?.accent ?? 0, accents[index] ?? 0),
      change: Math.max(previous?.change ?? 0, sectionChanges[index] ?? 0),
      beat: true,
    })
  })
  const sortedHits = hits.map(hit => hit.strength).sort((a, b) => a - b)
  const attackFloor = Math.max(.54, sortedHits.length < 6 ? 0 : sortedHits[Math.floor((sortedHits.length - 1) * .68)])
  for (const hit of hits) {
    if (hit.strength < attackFloor) continue
    const frame = Math.round(hit.time * 30)
    if (frame < minimumShotFrames) continue
    const neighbour = [0, -1, 1].map(offset => frame + offset).find(at => markers.get(at)?.beat)
    const previous = neighbour === undefined ? undefined : markers.get(neighbour)
    if (neighbour !== undefined) markers.delete(neighbour)
    markers.set(frame, { accent: Math.max(previous?.accent ?? 0, hit.strength), change: previous?.change ?? 0, attack: true, beat: previous?.beat })
  }
  for (const drop of drops) {
    const frame = Math.round(drop.time * 30)
    if (frame < minimumShotFrames) continue
    const marker = markers.get(frame)
    markers.set(frame, { ...marker, accent: marker?.accent ?? 0, change: Math.max(marker?.change ?? 0, drop.strength) })
  }
  // End the first report by ten seconds. For short audio, leave footage on
  // both sides, and prefer a strong beat near seven seconds on longer edits.
  const reserveAfterIntro = cast === 'duo' ? 2 * minimumShotFrames : minimumShotFrames
  const maxIntroStart = Math.min(300 - introReportFrames, footageEnd - reserveAfterIntro)
  const target = Math.min(210, Math.round(footageEnd * .68), maxIntroStart)
  const earliest = Math.min(180, Math.round(target * .7))
  const introScore = (frame: number) => {
    const hit = markers.get(frame)
    return Math.abs(frame - target) - Math.min(hit?.accent ?? 0, 4) * 4 - Math.min(hit?.change ?? 0, 2) * 32
  }
  const introStart = [...markers.keys()].filter(frame => frame >= earliest && frame <= maxIntroStart)
    .reduce((best: number | undefined, frame) => best === undefined || introScore(frame) < introScore(best) ? frame : best, undefined) ??
    Math.min(target, maxIntroStart)
  const introReport = { start: introStart, end: introStart + introReportFrames }

  // Plan on a footage-only clock, then expand shot times around the report.
  // Take accents from the footage side of the splice and force a cut at it.
  const footageMarkers = new Map([...markers]
    .filter(([frame, hit]) => (!squarePacing || hit.beat) && (frame < introStart || frame > introReport.end))
    .map(([frame, hit]) => [frame > introReport.end ? frame - introReportFrames : frame, hit]))
  const beats = [0, ...[...footageMarkers.keys()]
    .filter(frame => frame <= footageEnd - minimumShotFrames), introStart, footageEnd].sort((a, b) => a - b)
  if (cast === 'duo' && !beats.some(frame => frame >= introStart + minimumShotFrames && frame <= footageEnd - minimumShotFrames)) {
    beats.push(Math.round((introStart + footageEnd) / 2))
    beats.sort((a, b) => a - b)
  }
  const emphasis = (frame: number) => footageMarkers.get(frame)?.accent ?? 0
  const recipe = beatStyles[style]
  const rhythm = recipe.rhythms[variation % recipe.rhythms.length]
  const accentLevels = [...footageMarkers.values()].map(hit => hit.accent).filter(value => value > 0).sort((a, b) => a - b)
  const strongAccent = accentLevels[Math.floor(accentLevels.length * .68)] ?? Infinity
  const captionTarget = Math.min(49, introStart)
  const captionScore = (frame: number) => {
    const hit = footageMarkers.get(frame)
    return Math.abs(frame - captionTarget) * .30 - (hit?.accent ?? 0) * 11 - (hit?.change ?? 0) * 42
  }
  const openingDrop = drops.map(drop => ({ frame: Math.round(drop.time * 30), strength: drop.strength }))
    .filter(({ frame }) => frame >= 19 && (frame <= introStart - minimumShotFrames || frame === introStart))
    .sort((left, right) => right.strength - left.strength || left.frame - right.frame)[0]?.frame
  const openingHit = openingDrop ?? beats.filter(frame => frame >= Math.min(27, introStart) && frame <= Math.min(102, introStart) &&
    (frame === introStart || frame <= introStart - minimumShotFrames))
    .reduce((best: number | undefined, frame) => best === undefined || captionScore(frame) < captionScore(best) ? frame : best, undefined) ?? introStart
  const spliceTime = (time: number) => {
    const frame = Math.round(time * 30)
    return frame < introStart ? frame : frame > introReport.end ? frame - introReportFrames : null
  }
  let overlayHold: { start: number; end: number } | undefined
  const resumeHits = hits.filter(hit => hit.strength >= attackFloor)
  for (const drop of squarePacing || transitionMode === 'clean' ? [] : drops) {
    const start = spliceTime(drop.time)
    const resume = resumeHits.find(hit => hit.time - drop.time >= .8 && hit.time - drop.time <= 1.18)
    if (!resume) continue
    const end = spliceTime(resume.time)
    if (start === null || end === null || start < openingHit || end >= footageEnd - minimumShotFrames ||
      (start < introStart && end >= introStart - minimumShotFrames) || Math.abs(start - introStart) < minimumShotFrames ||
      (start !== openingHit && start - openingHit < minimumShotFrames)) continue
    if (hits.some(hit => hit.time - drop.time > .18 && hit.time - drop.time < (resume.time - drop.time) - .12 && hit.strength >= attackFloor)) continue
    overlayHold = { start, end }
    break
  }
  const anchors = squarePacing ? [introStart] : [introStart, openingHit, ...(overlayHold ? [overlayHold.start, overlayHold.end] : [])]
  const majorBeats = squarePacing ? [] : beats.filter((frame, index) => {
    if (!frame || frame === footageEnd || anchors.some(anchor => Math.abs(frame - anchor) < minimumShotFrames) ||
      (overlayHold && frame > overlayHold.start && frame < overlayHold.end)) return false
    const { attack, change, accent } = footageMarkers.get(frame) ?? { attack: false, change: 0, accent: 0 }
    return change > 0 || (attack && accent >= attackFloor) ||
      (accent >= strongAccent && accent > 1.1 * Math.max(emphasis(beats[index - 1]), emphasis(beats[index + 1])))
  })
  const primaryBeats = new Set(anchors)
  let lastPrimary = -minimumShotFrames
  const importance = (frame: number) => emphasis(frame) + (footageMarkers.get(frame)?.change ?? 0) * 2
  for (const frame of majorBeats) {
    if (frame - lastPrimary < minimumShotFrames) {
      if (importance(frame) <= importance(lastPrimary)) continue
      primaryBeats.delete(lastPrimary)
    }
    primaryBeats.add(frame)
    lastPrimary = frame
  }
  const order = clips.map((_, index) => index)
  let seed = variation
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
  for (let index = order.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1))
    const clip = order[index]
    order[index] = order[swap]
    order[swap] = clip
  }
  const used = new Set<number>()
  const history = new Map<number, { count: number; lastUsed: number }>()
  previousClips.forEach((clip, index) => history.set(clip, { count: (history.get(clip)?.count ?? 0) + 1, lastUsed: index }))
  const shots: BeatEditPlan['shots'] = []
  if (squarePacing && cast === 'duo') throw new Error('Choose vertical for Marlon & Lacy.')
  const poolFor = (lacy: boolean) => {
    const castClips = order.filter(index => (clips[index].cast === 'lacy') === lacy)
    if (squarePacing) return castClips.filter(index => clips[index].origin === 'mega')
    const portraitClips = castClips.filter(index => portraitFootage(clips[index]))
    return portraitClips.length >= (lacy ? 1 : 2) ? portraitClips : castClips
  }
  const marlonPool = poolFor(false)
  const lacyPool = cast === 'duo' ? poolFor(true) : []
  if (marlonPool.length < 2 || (cast === 'duo' && !lacyPool.length)) {
    throw new Error('This format needs more footage in its clip library.')
  }

  const end = beats.length - 1
  // Keep the strongest beats as boundaries. Plan backwards so a cut never
  // leaves an unusably short tail or jumps over a major hit.
  const shotStages = cast === 'duo' ? 3 : 1
  const canFinish = Array.from({ length: shotStages }, () => Array<boolean>(beats.length).fill(false))
  canFinish[shotStages - 1][end] = true
  const poolAt = (stage: number) => stage === 1 ? lacyPool : marlonPool
  const durationLimit = (stage: number) => {
    const durations = poolAt(stage).map(index => clips[index].duration).sort((a, b) => b - a)
    // For consecutive Marlon shots, always leave a second usable source.
    return durations[stage === shotStages - 1 ? 1 : 0]
  }
  const frameLimits = canFinish.map((_, stage) => Math.floor(durationLimit(stage) * 30 + 1e-6))
  const candidatesAt = (cursor: number, stage: number) => {
    const nextStage = Math.min(shotStages - 1, stage + 1)
    const candidates: number[] = []
    for (let position = cursor + 1; position <= end; position++) {
      const frame = beats[position]
      const length = frame - beats[cursor]
      if (length > frameLimits[stage]) break
      if (overlayHold?.start === beats[cursor] && frame !== overlayHold.end) continue
      if (length >= minimumShotFrames && !(stage === 1 && frame === introStart) && canFinish[nextStage][position]) candidates.push(position)
      if (primaryBeats.has(frame)) break
    }
    return candidates
  }
  const squareCost = Array<number>(beats.length).fill(0)
  const holdPenalty = (cursor: number, position: number) => Math.max(3 - (position - cursor), (position - cursor) - 4, 0)
  const buildPath = () => {
    for (let cursor = end - 1; cursor >= 0; cursor--) {
      for (let stage = 0; stage < shotStages; stage++) {
        const candidates = candidatesAt(cursor, stage)
        canFinish[stage][cursor] = candidates.length > 0
        if (squarePacing) squareCost[cursor] = Math.min(...candidates.map(position => holdPenalty(cursor, position) + squareCost[position]))
      }
    }
    return canFinish[0][0]
  }
  if (!buildPath()) {
    // On very short tracks, the cast and report can occupy an entire phrase.
    overlayHold = undefined
    primaryBeats.clear()
    primaryBeats.add(introStart)
    if (!buildPath()) throw new Error('The clip library is too short for this beat. Try another track.')
  }

  let cursor = 0
  let lastLacyEnd = -Infinity
  while (cursor < end) {
    const index = shots.length
    const stage = Math.min(shotStages - 1, index)
    const previous = shots.at(-1)?.clip
    const preferred = squarePacing ? 3 + (index + variation) % 2 : index === 0 ? (style === 'cinematic' ? 3 : 2) : rhythm[index % rhythm.length]
    const start = beats[cursor]
    const alternateHold = !squarePacing && index > 0 && random() < .28 ? (style === 'faster' ? -1 : 1) : 0
    const desired = cursor + Math.max(1, preferred + alternateHold)
    const score = (position: number) => squarePacing
      ? -(holdPenalty(cursor, position) + squareCost[position]) * 100 - Math.abs(position - desired) + Math.min(emphasis(beats[position]), 2) * .32
      : Math.min(emphasis(beats[position]), strongAccent) * .38 - Math.abs(position - desired) * .52
    const next = candidatesAt(cursor, stage).reduce((best, candidate) => score(candidate) > score(best) ? candidate : best)
    const length = (beats[next] - start) / 30
    const onOverlayHold = overlayHold?.start === start
    const fits = (clip: number) => clip !== previous && clips[clip].duration + 1e-6 >= length &&
      (!onOverlayHold || !clips[clip].group)
    const matchingCast = poolAt(stage).filter(fits)
    const alternateCast = cast === 'duo' && stage === 2 &&
      start - lastLacyEnd >= 54 && beats[next] !== introStart && next < end && overlayHold?.start !== start
      ? lacyPool.filter(fits)
      : []
    const fitting = alternateCast.length ? alternateCast : matchingCast.length ? matchingCast :
      poolAt(stage).filter(clip => clip !== previous && clips[clip].duration + 1e-6 >= length)
    const previousSource = previous === undefined ? undefined : clips[previous].source
    const sameSource = (clip: number) => previousSource !== undefined && clips[clip].source === previousSource ? 1 : 0
    const previousLook = previous === undefined ? undefined : clips[previous].look
    const lookMatch = (clip: number) => {
      const look = clips[clip].look
      if (index === 0) return Number(look === 'neutral' || look === 'warm')
      return Number(look !== undefined && look === previousLook)
    }
    const leadsIntoReport = beats[next] === introStart || next === end
    const clip = fitting.sort((left, right) =>
      (leadsIntoReport ? Number(Boolean(clips[left].reportWide)) - Number(Boolean(clips[right].reportWide)) : 0) ||
      Number(used.has(left)) - Number(used.has(right)) ||
      Number(clips[right].origin === 'mega') - Number(clips[left].origin === 'mega') ||
      (ratio === '9:16' ? Number(portraitFootage(clips[right])) - Number(portraitFootage(clips[left])) : 0) ||
      (history.get(left)?.count ?? 0) - (history.get(right)?.count ?? 0) ||
      sameSource(left) - sameSource(right) ||
      (primaryBeats.has(start) ? 0 : lookMatch(right) - lookMatch(left)) ||
      (history.get(left)?.lastUsed ?? -1) - (history.get(right)?.lastUsed ?? -1),
    )[0]
    used.add(clip)
    if (clips[clip].cast === 'lacy') lastLacyEnd = beats[next]
    const previousShot = shots.at(-1)
    const onAccent = emphasis(start) >= strongAccent
    const clipLook = clips[clip].look
    const similarLight = !clipLook || !previousLook || clipLook === previousLook ||
      ([clipLook, previousLook].every(look => look === 'neutral' || look === 'warm'))
    const canSwing = previous !== undefined && similarLight &&
      Math.abs((clips[previous].width ?? 0) / (clips[previous].height ?? 1) - (clips[clip].width ?? 0) / (clips[clip].height ?? 1)) < .25
    let transition = previousShot?.end === start && !primaryBeats.has(start) && transitionMode !== 'clean'
      ? transitionMode === 'dynamic' && !onAccent ? (style === 'motion' ? (random() < .55 && canSwing ? 'swing' : 'swish') : 'punch')
        : onAccent && style === 'faster' ? 'punch' : recipe.transitions[Math.floor(random() * recipe.transitions.length)]
      : 'cut'
    if (transition === 'swing' && !canSwing) transition = 'cut'
    const nominalFrames = transition === 'punch' ? 4 : transition === 'swing' ? 8 : transition === 'swish' ? 6 : 0
    const transitionFrames = Math.min(nominalFrames, Math.floor((beats[next] - start) / 2))
    shots.push({ clip, start: beats[cursor], end: beats[next], offset: Math.max(0, clips[clip].duration - length) * random(),
      guide: recipe.guides[(index + variation) % recipe.guides.length], overlayHold: overlayHold?.start === start, direction: random() < .5 ? -1 : 1, transition, transitionFrames })
    cursor = next
  }
  for (const shot of shots) {
    if (shot.start >= introStart) {
      shot.start += introReportFrames
      shot.end += introReportFrames
    }
  }
  // Leave most edits ungraded, and keep the grade away from the opening.
  const gradeCandidates = transitionMode !== 'clean' && variation % 3 === 0
    ? shots.filter(shot => shot.start >= 60 && shot.end - shot.start >= 18)
    : []
  const gradeShot = gradeCandidates.length ? gradeCandidates[Math.floor(variation / 3) % gradeCandidates.length] : undefined
  const filmGrade = gradeShot ? { start: gradeShot.start, end: Math.min(gradeShot.end, gradeShot.start + 27) } : undefined
  const captionEnd = openingDrop ?? (squarePacing ? shots[0].end : openingHit)
  return { frames, shots, filmGrade, introReport, reportStart, captionEnd }
}

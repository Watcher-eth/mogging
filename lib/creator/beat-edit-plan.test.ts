import { expect, test } from 'bun:test'
import { beatStyles, detectBeatGrid, planBeatEdit, steadyBeatGrid, type BeatStyle } from './beat-edit-plan'
import { coverBeatShot } from './beat-edit-framing'


const verticalEdit = {
  cast: 'solo', duration: 15, ratio: '9:16', style: 'faster',
  previousClips: [], transitionMode: 'dynamic', variation: 0,
} as const

test('finds the onset frames of a short soundtrack with weaker offbeat clicks', () => {
  const sampleRate = 16000
  const samples = new Float32Array(sampleRate * 5)
  for (let beat = 0; beat < 10; beat++) {
    for (const [offset, amplitude] of [[.14, 1], [.39, .18]]) {
      const start = Math.round((offset + beat * .5) * sampleRate)
      for (let i = 0; i < 160; i++) {
        samples[start + i] = amplitude * Math.cos(i * .32) * Math.exp(-i / 32)
      }
    }
  }

  const { beats } = detectBeatGrid({
    sampleRate, length: samples.length, numberOfChannels: 1, getChannelData: () => samples,
  })
  expect(beats).toHaveLength(10)
  beats.forEach((at, index) => expect(Math.abs(at - (.14 + index * .5))).toBeLessThan(1 / 30))
})

test('follows a drifting kick pulse through loud offbeats and omitted kicks', () => {
  const sampleRate = 16_000
  const samples = new Float32Array(sampleRate * 13)
  const pulse = Array.from({ length: 26 }, (_, index) => .21 + index * .483 + .032 * Math.sin(index * .42))
  function addHit(time: number, strength: number, frequency: number) {
    const start = Math.round(time * sampleRate)
    for (let sample = 0; sample < 520; sample++) {
      samples[start + sample] += strength * Math.sin(2 * Math.PI * frequency * sample / sampleRate) * Math.exp(-sample / 96)
    }
  }
  pulse.forEach((time, index) => {
    if (index !== 8 && index !== 18) addHit(time, index % 4 === 0 ? .85 : .45, 64)
    addHit(time + .241, index % 3 === 0 ? .61 : .14, 1310)
    if (index % 6 === 5) addHit(time + .072, .80, 1800)
  })
  const { beats } = detectBeatGrid({ sampleRate, length: samples.length, numberOfChannels: 1, getChannelData: () => samples })
  expect(beats).toHaveLength(pulse.length + 1)
  pulse.forEach((time, index) => expect(Math.abs(beats[index] - time)).toBeLessThan(1 / 30))
})

test('all styles put a clean cut on major accents and changes in the mix', () => {
  const base = steadyBeatGrid(15)
  const grid = {
    ...base,
    accents: base.beats.map(time => time === 4.5 ? 4 : time === 1.5 || time === 11.5 ? 3 : .3),
    sectionChanges: base.beats.map(time => time === 6.5 ? 1 : 0),
  }
  const clips = Array.from({ length: 26 }, (_, index) => ({ duration: 2.5, source: String(index) }))
  for (const style of Object.keys(beatStyles) as BeatStyle[]) {
    const plan = planBeatEdit(grid, clips, { ...verticalEdit, style })
    for (const frame of [45, 135, 345]) {
      expect(plan.shots.find(shot => shot.start === frame)?.transition).toBe('cut')
    }
    expect(plan.introReport).toEqual({ start: 195, end: 270 })
    expect(plan.shots.find(shot => shot.start === plan.introReport.end)?.transition).toBe('cut')
    expect(plan.shots.at(-1)?.end).toBe(plan.reportStart)
  }
})

test('vertical edits prefer verified portrait footage and rank MEGA sources first', () => {
  const clips = [
    { duration: 3, width: 720, height: 720, origin: 'mega' },
    ...Array.from({ length: 12 }, (_, index) => ({
      duration: 3, width: 1080, height: 1920, origin: index < 6 ? 'mega' : 'submission',
    })),
  ]
  const plan = planBeatEdit(steadyBeatGrid(15), clips, verticalEdit)
  expect(plan.shots.slice(0, 6).every(shot => shot.clip >= 1 && shot.clip <= 6)).toBe(true)
  expect(plan.shots.every(shot => clips[shot.clip].height > clips[shot.clip].width)).toBe(true)
})

test('mixed source shapes cover square and vertical outputs with one scale', () => {
  for (const [sourceWidth, sourceHeight] of [[720, 720], [720, 610], [1080, 1920], [1920, 1080]]) {
    for (const height of [1080, 1920]) {
      for (const pan of [-250, 0, 250]) {
        const { x, y, w, h } = coverBeatShot(sourceWidth, sourceHeight, 1080, height, 1.04, pan)
        expect(w / h).toBeCloseTo(sourceWidth / sourceHeight, 10)
        expect(x).toBeLessThanOrEqual(0)
        expect(y).toBeLessThanOrEqual(0)
        expect(x + w).toBeGreaterThanOrEqual(1080)
        expect(y + h).toBeGreaterThanOrEqual(height)
      }
    }
  }
})


test('square generations use only downloaded footage and vary both cuts and source offsets', () => {
  const clips = [
    { duration: 5, width: 1080, height: 1080 },
    ...Array.from({ length: 24 }, (_, index) => ({
      duration: 5, width: 810, height: 1440, origin: 'mega', source: String(index),
    })),
  ]
  const grid = steadyBeatGrid(15)
  const plans = Array.from({ length: 8 }, (_, variation) => planBeatEdit(grid, clips, {
    ...verticalEdit, ratio: '1:1', variation,
  }))
  for (const plan of plans) for (const shot of plan.shots) {
    expect(shot.clip).toBeGreaterThan(0)
    expect(shot.offset + (shot.end - shot.start) / 30).toBeLessThanOrEqual(clips[shot.clip].duration)
  }
  expect(new Set(plans.map(plan => plan.shots.map(shot => shot.start).join())).size).toBeGreaterThan(1)
  for (const plan of plans) {
    const betweenRatings = plan.shots.filter(shot => shot.end !== plan.introReport.start && shot.end !== plan.reportStart)
    for (const shot of betweenRatings) {
      const beatCount = grid.beats.filter(beat => {
        const frame = Math.round(beat * 30)
        return frame > shot.start && frame <= shot.end
      }).length
      expect(beatCount).toBeGreaterThanOrEqual(3)
      expect(beatCount).toBeLessThanOrEqual(4)
    }
  }
  expect(new Set(plans.map(plan => plan.shots[0].clip)).size).toBeGreaterThan(3)
})

test('reserves exactly 2.5 seconds for the first report and one second for the closing report', () => {
  const clips = Array.from({ length: 24 }, (_, index) => ({ duration: 5, origin: 'mega', cast: index === 23 ? 'lacy' : undefined }))
  for (const duration of [5, 8, 13, 20]) {
    const plan = planBeatEdit(steadyBeatGrid(duration), clips, { ...verticalEdit, cast: 'duo', duration })
    expect(plan.introReport.end).toBeLessThanOrEqual(300)
    expect(plan.introReport.end - plan.introReport.start).toBe(75)
    expect(plan.frames - plan.reportStart).toBe(30)
    for (const start of [plan.introReport.start, plan.reportStart]) {
      const preceding = plan.shots.find(shot => shot.end === start)!
      expect(clips[preceding.clip].cast).toBeUndefined()
    }
    const footage = plan.shots.flatMap(shot => Array.from({ length: shot.end - shot.start }, (_, index) => shot.start + index))
    const expected = Array.from({ length: plan.reportStart }, (_, frame) => frame)
      .filter(frame => frame < plan.introReport.start || frame >= plan.introReport.end)
    expect(footage).toEqual(expected)
  }
})

test('the caption clears on the drop and the vertical edit holds an overlay until a clean return', () => {
  const pulse = steadyBeatGrid(15)
  const clips = Array.from({ length: 24 }, () => ({ duration: 5 }))
  const groove = {
    ...pulse,
    hits: [
      { time: 1.72, strength: 1.54 },
      { time: 3.22, strength: 1.45 },
      { time: 4.24, strength: 1.39 },
    ],
    drops: [{ time: 3.22, strength: 1.01 }],
  }
  const edit = planBeatEdit(groove, clips, verticalEdit)
  expect(edit.captionEnd).toBe(97)
  const marlon = clips.map(clip => ({ ...clip, origin: 'mega' }))
  for (const ratio of ['1:1', 'stretched'] as const) {
    const squarePaced = planBeatEdit(groove, marlon, { ...verticalEdit, ratio })
    expect(squarePaced.captionEnd).toBe(97)
    expect(squarePaced.shots.some(shot => shot.start < 97 && shot.end > 97)).toBe(true)
  }
  expect(edit.shots.find(shot => shot.start === 52)?.transition).toBe('cut')
  const hold = edit.shots.find(shot => shot.overlayHold)
  expect([hold?.start, hold?.end]).toEqual([97, 127])
  expect(edit.shots.find(shot => shot.start === 127)?.transition).toBe('cut')

  const busy = { ...groove, hits: [...groove.hits, { time: 3.73, strength: 1.5 }].sort((a, b) => a.time - b.time) }
  expect(planBeatEdit(busy, clips, verticalEdit).shots.some(shot => shot.overlayHold)).toBe(false)
})

test('left and right swings keep all four corners covered without stretching the source', () => {
  for (const height of [936, 1920]) {
    for (const angle of [-.11, .11]) {
      const width = 1080
      const { x, y, w, h } = coverBeatShot(810, 1440, width, height, 1, 110, .36, angle)
      expect(w / h).toBeCloseTo(9 / 16, 10)
      for (const dx of [-width / 2, width / 2]) for (const dy of [-height / 2, height / 2]) {
        const px = width / 2 + dx * Math.cos(angle) + dy * Math.sin(angle)
        const py = height / 2 - dx * Math.sin(angle) + dy * Math.cos(angle)
        expect(px).toBeGreaterThanOrEqual(x - 1e-8)
        expect(py).toBeGreaterThanOrEqual(y - 1e-8)
        expect(px).toBeLessThanOrEqual(x + w + 1e-8)
        expect(py).toBeLessThanOrEqual(y + h + 1e-8)
      }
    }
  }
})

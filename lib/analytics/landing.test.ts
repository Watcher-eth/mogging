import { expect, test } from 'bun:test'
import { createIPhoneInstallAssignment, createLandingAssignment, landingArms, landingProperties, parseLandingAssignment, readLandingCookie, serializeLandingAssignment, isActiveLandingAssignment, landingExperiments } from './landing'
import { landingEventTime, landingExperimentRows, landingRateInterval, landingExperimentSummary } from '../admin/landing'

test('allocates mobile visitors 30/70 between the old and new homepage and round-trips stable cookies', () => {
  const counts = Object.fromEntries(landingArms.map(arm => [arm, 0]))
  for (let i = 0; i < 100; i++) {
    const assignment = createLandingAssignment(`00000000-0000-4000-8000-0000${Math.floor(i * 2 ** 32 / 100).toString(16).padStart(8, '0')}`)
    counts[assignment.arm]++
    expect(parseLandingAssignment(serializeLandingAssignment(assignment))).toEqual(assignment)
    const properties = landingProperties(assignment)
    expect(properties.experiment_id).toBe('landing_homepage_v4')
    expect(properties.landing_version).toBe('4')
    expect(properties.variant).toBe(assignment.arm.endsWith('_b') ? 'b' : 'a')
  }
  expect(Object.values(counts)).toEqual([30, 70])
})
test('rejects stale or malformed assignments without attaching experiment attribution', () => {
  for (const cookie of [undefined, '', 'malformed.hero_a', '00000000-0000-4000-8000-000000000001.old_arm', '00000000-0000-4000-8000-000000000001.hero_a.extra']) {
    expect(parseLandingAssignment(cookie)).toBeNull()
  }
  expect(landingProperties(null)).toEqual({})
  expect(readLandingCookie('other=value; mogging_landing_v1=00000000-0000-4000-8000-000000000001.hero_b')?.arm).toBe('hero_b')
})
test('intervals preserve uncertainty in empty, zero-conversion, and small cohorts', () => {
  expect(landingRateInterval(0, 0)).toBeNull()
  const zero = landingRateInterval(0, 10)!
  expect(zero[0]).toBeCloseTo(0)
  expect(zero[1]).toBeGreaterThan(30)
  const small = landingRateInterval(1, 10)!
  const large = landingRateInterval(100, 1000)!
  expect(small[1] - small[0]).toBeGreaterThan(large[1] - large[0])
})
test('reporting includes unobserved variants and separates pending from mature conversion rates', () => {
  const rows = landingExperimentRows([{ experiment_id: 'landing_hero_v1', variant: 'b', visitors: 20, store_clicks: 6, mature: 10, mature_store_clicks: 2, pending: 10, web_starts: 1, paid_checkouts: 1 }], 'landing_hero_v1')
  expect(rows[0]).toMatchObject({ visitors: 0, observed_store_rate: '—', interval: '—' })
  expect(rows[1]).toMatchObject({ visitors: 20, observed_store_rate: '30.0%', mature_conversion_rate: '20.0%', pending: 10, paid_checkouts: 1 })
})

test('new assignments take precedence while historical Stripe metadata stays readable', () => {
  const legacy = parseLandingAssignment('00000000-0000-4000-8000-000000000001.hero_b')!
  const active = createLandingAssignment('00000000-0000-4000-8000-000000000002')
  expect(isActiveLandingAssignment(legacy)).toBe(false)
  expect(isActiveLandingAssignment(active)).toBe(true)
  expect(landingProperties(legacy)).toMatchObject({experiment_id:'landing_hero_v1',landing_version:'1',variant:'b'})
  expect(readLandingCookie(`mogging_landing_v1=${serializeLandingAssignment(legacy)}; mogging_landing_v4=${serializeLandingAssignment(active)}`)).toEqual(active)
  expect(landingExperiments.filter(item=>item.status==='active').map(item=>item.id)).toEqual(['landing_homepage_v4', 'landing_iphone_install_v1'])
})
test('no observations or immature cohorts produce no lift or winner', () => {
  const empty = landingExperimentSummary([], 'landing_homepage_v4', new Date('2026-10-05'))
  expect(empty).toMatchObject({status:'Awaiting first exposure', lift:'—', total:0})
  const recent = ['a','b'].map(variant=>({experiment_id:'landing_homepage_v4',variant,visitors: variant === 'a' ? 6 : 14,mature:0,mature_store_clicks:0,first_exposure:'2026-10-04'}))
  expect(landingExperimentSummary(recent,'landing_homepage_v4',new Date('2026-10-05'))).toMatchObject({status:'Collecting data',difference:'—',lift:'—'})
})
test('allocation warnings take precedence over large apparent improvements', () => {
  const rows = ['a','b'].map((variant,i)=>({experiment_id:'landing_homepage_v4',variant,visitors:i?2000:1000,mature:i?2000:1000,mature_store_clicks:i?1000:100,first_exposure:'2026-09-01'}))
  expect(landingExperimentSummary(rows,'landing_homepage_v4',new Date('2026-10-05'))).toMatchObject({status:'Check traffic allocation',imbalance:true})
})
test('balanced mature cohorts expose effect size without declaring a winner', () => {
  const rows = ['a','b'].map((variant,i)=>({experiment_id:'landing_homepage_v4',variant,visitors: i ? 2800 : 1200,mature:1000,mature_paid_checkouts:i?250:200,first_exposure:'2026-09-01'}))
  expect(landingExperimentSummary(rows,'landing_homepage_v4',new Date('2026-10-05'))).toMatchObject({status:'Checkpoints met · review uncertainty',difference:'+5.00 pp',lift:'25.0%',imbalance:false})
})


test('handoff-only assignments do not dilute homepage click rates', () => {
  const [row] = landingExperimentRows([{experiment_id:'landing_homepage_v3',variant:'a',visitors:100,homepage_visitors:80,store_clicks:8,mature:40,mature_paid_checkouts:4,pending:40}], 'landing_homepage_v3')
  expect(row).toMatchObject({visitors:100,homepage_visitors:80,observed_store_rate:'10.0%',mature_conversion_rate:'10.00%'})
})

test('experiment timestamps without an offset retain their stored UTC meaning', () => {
  expect(landingEventTime('2026-10-27T20:30:00')).toBe(Date.parse('2026-10-27T20:30:00Z'))
  expect(landingEventTime('2026-10-27T13:30:00-07:00')).toBe(Date.parse('2026-10-27T20:30:00Z'))
  expect(Number.isNaN(landingEventTime(null))).toBe(true)
})

test('archived homepage cookies and checkout attribution survive the iPhone-preview revision', () => {
  const old = parseLandingAssignment('00000000-0000-4000-8000-000000000001.homepage_b')!
  expect(isActiveLandingAssignment(old)).toBe(false)
  expect(landingProperties(old)).toMatchObject({experiment_id:'landing_homepage_v2',landing_version:'2',variant:'b'})
  expect(readLandingCookie(`mogging_landing_v2=${serializeLandingAssignment(old)}`)).toEqual(old)
  const current = createLandingAssignment('00000000-0000-4000-8000-000000000002')
  const previous = parseLandingAssignment('00000000-0000-4000-8000-000000000003.homepage_v3_a')!
  expect(landingProperties(previous)).toMatchObject({ experiment_id: 'landing_homepage_v3', landing_version: '3', variant: 'a' })
  expect(readLandingCookie(`mogging_landing_v3=${serializeLandingAssignment(previous)}`)).toEqual(previous)
  const desktop = readLandingCookie(`mogging_landing_v3=${serializeLandingAssignment(previous)}; mogging_landing_v4=00000000-0000-4000-8000-000000000004.homepage_default`)
  expect(landingProperties(desktop)).toEqual({ landing_id: '00000000-0000-4000-8000-000000000004', landing_version: '4' })
  expect(readLandingCookie(`mogging_landing_v2=${serializeLandingAssignment(old)}; mogging_landing_v4=${serializeLandingAssignment(current)}`)).toEqual(current)
})

test('new iPhone visitors have stable 50/50 arms with a separate experiment ID', () => {
  const a = createIPhoneInstallAssignment('00000000-0000-4000-8000-00007fffffff')
  const b = createIPhoneInstallAssignment('00000000-0000-4000-8000-000080000000')
  expect(readLandingCookie('mogging_landing_v4=' + serializeLandingAssignment(a))).toEqual(a)
  expect(landingProperties(a)).toMatchObject({ experiment_id: 'landing_iphone_install_v1', variant: 'a' })
  expect(landingProperties(b)).toMatchObject({ experiment_id: 'landing_iphone_install_v1', variant: 'b' })
})

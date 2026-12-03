import { expect, mock, test } from 'bun:test'
import type { NextApiRequest, NextApiResponse } from 'next'
import { ApiError } from '@/lib/api/http'

let authorized = false
let cacheReads = 0
let lastCacheKey = ''
mock.module('@/lib/admin/creator-auth', () => ({
  requireCreatorAdmin: async () => {
    if (!authorized) throw new ApiError(401, 'Authentication required')
    return { email: 'admin@example.com' }
  },
}))
mock.module('@/lib/admin/request-limit', () => ({ enforceAdminReportLimit: async () => {} }))
mock.module('next/cache', () => ({
  unstable_cache: (_load: unknown, key: string[], options: { revalidate: number }) => {
    const expected = { 'admin-apple-sales-v1': 900, 'admin-project-sparrow-v1': 300 }
    expect(options.revalidate).toBe(expected[key[0] as keyof typeof expected] ?? (
      key.at(-1) === 'historical' ? 180 : key.at(-1) === 'live' ? 30 : 60
    ))
    if (key[0] === 'admin-apple-sales-v1' || key[0] === 'admin-revenuecat-provider-metrics-v1') return async () => ({ available: false })
    return async (filters: unknown) => { cacheReads++; lastCacheKey = key[0]; return { filters, queryMs: 1 } }
  },
}))
const { default: handler } = await import('@/pages/api/admin/analytics')

async function request(query: Record<string, string> = {}, method = 'GET') {
  const result = { status: 0, body: null as any, headers: {} as Record<string, string> }
  const response = {
    setHeader: (key: string, value: string) => { result.headers[key] = value },
    status: (value: number) => { result.status = value; return response },
    json: (value: unknown) => { result.body = value; return response },
  }
  await handler({ method, query } as NextApiRequest, response as unknown as NextApiResponse)
  return result
}

test('cached analytics remain admin-only, private, and validated on every request', async () => {
  expect((await request()).status).toBe(401)
  expect(cacheReads).toBe(0)
  authorized = true
  const result = await request({ section: 'Revenue' })
  expect(result.status).toBe(200)
  expect(result.body.data.filters).toEqual({ days: '7', platform: 'all', section: 'Revenue' })
  expect(result.headers['Cache-Control']).toBe('private, no-store')
  const performance = await request({ section: 'CreatorPerformance', days: '30' })
  expect(performance.status).toBe(200)
  expect(performance.body.data.filters).toEqual({ days: '30', platform: 'all', section: 'CreatorPerformance' })
  const fortnight = await request({ section: 'CreatorPerformance', days: '14' })
  expect(fortnight.status).toBe(200)
  expect(fortnight.body.data.filters.days).toBe('14')
  const economics = await request({ section: 'CreatorEconomics', days: '30' })
  expect(economics.status).toBe(200)
  expect(economics.body.data.filters).toEqual({ days: '30', platform: 'all', section: 'CreatorEconomics' })
  const authentication = await request({ section: 'Authentication', days: '30', platform: 'ios' })
  expect(authentication.status).toBe(200)
  expect(authentication.body.data.filters).toEqual({ days: '30', platform: 'ios', section: 'Authentication' })
  const purchases = await request({ section: 'Purchases', days: '30', platform: 'android' })
  expect(purchases.status).toBe(200)
  expect(purchases.body.data.filters).toEqual({ days: '30', platform: 'android', section: 'Purchases' })
  const scans = await request({ section: 'Scans', days: '30', platform: 'all' })
  expect(scans.status).toBe(200)
  expect(scans.body.data.filters).toEqual({ days: '30', platform: 'all', section: 'Scans' })
  const engagement = await request({ section: 'Engagement', days: '30', platform: 'ios' })
  expect(engagement.status).toBe(200)
  expect(engagement.body.data.filters).toEqual({ days: '30', platform: 'ios', section: 'Engagement' })
  const referrals = await request({ section: 'Referrals', days: '30', platform: 'all' })
  expect(referrals.status).toBe(200)
  expect(referrals.body.data.filters).toEqual({ days: '30', platform: 'all', section: 'Referrals' })
  for (const section of ['Notifications','AttributionLedger','Quality','Reliability']) expect((await request({section,days:'30',platform:'all'})).status).toBe(200)
  expect((await request({ section: 'unsupported' })).status).toBe(400)
  expect((await request({ section: 'Revenue', detail: 'diagnostics' })).status).toBe(400)
  expect((await request({}, 'POST')).status).toBe(405)
  const sparrow = await request({ section: 'ProjectSparrow', days: '30' })
  expect(sparrow.status).toBe(200)
  expect(sparrow.headers['Cache-Control']).toBe('private, no-store')
  expect(sparrow.headers['Server-Timing']).toBe('analytics;dur=1')
  expect(lastCacheKey).toBe('admin-project-sparrow-v1')
  authorized = false
  expect((await request({ section: 'ProjectSparrow' })).status).toBe(401)
  expect(cacheReads).toBe(14)
})

import { afterEach, expect, test } from 'bun:test'
import { fetchRevenueCatSubscriber, readRevenueCatScanSubscription } from './revenuecat'
import { env } from '@/lib/env'
const original = globalThis.fetch
const originalKey = env.REVENUECAT_SECRET_API_KEY
afterEach(() => { globalThis.fetch = original; env.REVENUECAT_SECRET_API_KEY = originalKey })

test('iOS price-test subscriptions grant the same scan plans as the control', () => {
  const start = new Date(Date.now() - 60_000).toISOString()
  const end = new Date(Date.now() + 60_000).toISOString()
  for (const plan of ['weekly', 'monthly'] as const) {
    const productId = `mogging.pro.${plan}.price_test_v1`
    const subscription = readRevenueCatScanSubscription({
      entitlements: { [env.REVENUECAT_PRO_ENTITLEMENT_ID]: { product_identifier: productId, expires_date: end } },
      subscriptions: { [productId]: { purchase_date: start, expires_date: end, store_transaction_id: 'test-transaction', store: 'app_store' } },
    })
    expect(subscription?.plan).toBe(plan)
  }
})

test('transient provider errors retry verification and concurrent callers share one request', async () => {
  env.REVENUECAT_SECRET_API_KEY = 'test-key'
  let calls = 0
  globalThis.fetch = (async () => {
    calls++
    return calls === 1 ? new Response('', {status:503}) : Response.json({subscriber:{original_app_user_id:'verified'}})
  }) as unknown as typeof fetch
  const results = await Promise.all([fetchRevenueCatSubscriber('same',true),fetchRevenueCatSubscriber('same',true)])
  expect(calls).toBe(2)
  expect(results.map(r=>r?.original_app_user_id)).toEqual(['verified','verified'])
  await fetchRevenueCatSubscriber('same',true)
  expect(calls).toBe(3) // Access is not cached across verification rounds.
})
test('permission failures are not retried and missing accounts do not acquire access', async () => {
  env.REVENUECAT_SECRET_API_KEY = 'test-key'
  let calls = 0
  globalThis.fetch = (async () => { calls++;return new Response('',{status:401}) }) as unknown as typeof fetch
  await expect(fetchRevenueCatSubscriber('denied',true)).rejects.toMatchObject({status:503})
  expect(calls).toBe(1)
  globalThis.fetch = (async () => new Response('',{status:404})) as unknown as typeof fetch
  expect(await fetchRevenueCatSubscriber('missing',true)).toBeNull()
})
test('transport recovery never retries a purchase and repeated failure remains unverified', async () => {
  env.REVENUECAT_SECRET_API_KEY = 'test-key'
  let calls = 0
  globalThis.fetch = (async (_url: RequestInfo | URL, options?: RequestInit) => { calls++;expect(options?.method).toBeUndefined();throw new TypeError('network') }) as unknown as typeof fetch
  expect(await fetchRevenueCatSubscriber('offline')).toBeNull()
  expect(calls).toBe(2)
})

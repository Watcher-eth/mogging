import { ApiError } from '@/lib/api/http'
import { env } from '@/lib/env'
import { validDate, type ScanPlan } from './scan-periods'

export const scanProducts = [
  { productId: env.REVENUECAT_SCAN_PRODUCT_ID, product: 'evaluation' as const, credits: 1, title: 'Single scan', detail: 'One full facial evaluation' },
  { productId: env.REVENUECAT_SCAN_PACK_PRODUCT_ID, product: 'evaluation_pack_3' as const, credits: 3, title: 'Three scans', detail: 'Track changes across three evaluations' },
]

export type RevenueCatSubscriber = {
  original_app_user_id?: string
  entitlements?: Record<string, { expires_date?: string | null; product_identifier?: string | null }>
  subscriptions?: Record<string, {
    purchase_date?: string | null
    is_sandbox?: boolean
    expires_date?: string | null
    store_transaction_id?: string | number | null
    store?: string
    refunded_at?: string | null
    ownership_type?: string
  }>
  non_subscriptions?: Record<string, Array<{
    id: string
    purchase_date?: string | null
    store_transaction_id?: string
    store?: string
    is_sandbox?: boolean
    refunded_at?: string | null
  }>>
}

// Share concurrent verification for the same provider identity without caching access.
// Only the idempotent GET is retried; a payment is never submitted here.
const subscriberRequests = new Map<string, Promise<RevenueCatSubscriber | null>>()
async function loadRevenueCatSubscriber(appUserId: string): Promise<RevenueCatSubscriber | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`, {
        headers: { Authorization: `Bearer ${env.REVENUECAT_SECRET_API_KEY}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(5_000), cache: 'no-store',
      })
      if (response.status === 404) return null
      if (!response.ok) {
        if (attempt === 0 && (response.status === 429 || response.status >= 500)) {
          await response.body?.cancel()
          await new Promise(resolve => setTimeout(resolve, 250))
          continue
        }
        throw new ApiError(503, 'Your purchase could not be verified yet. Please retry.')
      }
      const body = await response.json() as { subscriber?: RevenueCatSubscriber }
      if (!body.subscriber) throw new ApiError(503, 'Your purchase could not be verified yet. Please retry.')
      return body.subscriber
    } catch (error) {
      if (attempt === 1 || error instanceof ApiError) throw error
      await new Promise(resolve => setTimeout(resolve, 250))
    }
  }
  return null
}
export async function fetchRevenueCatSubscriber(appUserId: string, required = false): Promise<RevenueCatSubscriber | null> {
  if (!env.REVENUECAT_SECRET_API_KEY) {
    if (required) throw new ApiError(503, 'Purchases are temporarily unavailable. Please try again later.')
    return null
  }
  let request = subscriberRequests.get(appUserId)
  if (!request) {
    request = loadRevenueCatSubscriber(appUserId)
    subscriberRequests.set(appUserId, request)
  }
  try { return await request }
  catch {
    if (required) throw new ApiError(503, 'Your purchase could not be verified yet. Please retry.')
    return null
  } finally {
    if (subscriberRequests.get(appUserId) === request) subscriberRequests.delete(appUserId)
  }
}

export function readRevenueCatPro(subscriber: RevenueCatSubscriber | null) {
  const entitlement = subscriber?.entitlements?.[env.REVENUECAT_PRO_ENTITLEMENT_ID]
  if (!entitlement) return null
  const currentPeriodEnd = entitlement.expires_date ? new Date(entitlement.expires_date) : null
  const active = !currentPeriodEnd || currentPeriodEnd.getTime() > Date.now()
  return { active, status: active ? 'active' : 'expired', currentPeriodEnd, productIdentifier: entitlement.product_identifier ?? null }
}

export function readRevenueCatScanPurchases(subscriber: RevenueCatSubscriber) {
  return scanProducts.flatMap((product) =>
    (subscriber.non_subscriptions?.[product.productId] ?? [])
      .filter((purchase) => typeof purchase.id === 'string' && purchase.id.length > 0)
      .map((purchase) => ({
        ...product,
        // RevenueCat's purchase ID is stable across webhooks, restores and account aliases.
        key: `revenuecat:${purchase.id}`,
        transactionId: purchase.store_transaction_id ?? purchase.id,
        refunded: Boolean(purchase.refunded_at),
        sandbox: Boolean(purchase.is_sandbox),
        purchasedAt: validDate(purchase.purchase_date),
      }))
  )
}

const subscriptionProducts: Record<string, ScanPlan> = {
  'mogging.pro.weekly': 'weekly',
  'mogging.pro.weekly.price_test_v1': 'weekly',
  'mogging.pro.monthly': 'monthly',
  'mogging.pro.monthly.price_test_v1': 'monthly',
  'mogging.pro.monthly.creator': 'monthly',
  'mogging.pro.yearly': 'yearly',
}

export function readRevenueCatScanSubscription(subscriber: RevenueCatSubscriber | null) {
  const pro = readRevenueCatPro(subscriber)
  if (!pro?.active || !pro.productIdentifier) return null
  const subscription = subscriber?.subscriptions?.[pro.productIdentifier]
  // RevenueCat's Google Play identifiers include the base plan after a colon.
  // Restrict normalization to verified Play subscriptions; Apple IDs stay exact.
  const productId = subscription?.store === 'play_store' ? pro.productIdentifier.split(':')[0] : pro.productIdentifier
  const plan = subscriptionProducts[productId]
  const start = validDate(subscription?.purchase_date)
  const end = validDate(subscription?.expires_date)
  const transaction = subscription?.store_transaction_id
  if (!plan || !start || !end || !transaction || subscription?.refunded_at || subscription?.ownership_type === 'FAMILY_SHARED') return null
  return { plan, start, end, sandbox: Boolean(subscription?.is_sandbox), key: `revenuecat-subscription:${subscription?.store || 'store'}:${transaction}` }
}

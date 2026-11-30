import { recordVerifiedStripeCheckout } from './stripe-lifecycle'
import { recordBackendRequest } from '@/lib/reliability/monitor'
import { randomInt, createHmac } from 'crypto'
import { and, desc, eq, gt, isNull, inArray, sql, or, lt, gte, count } from 'drizzle-orm'
import Stripe from 'stripe'
import { ApiError } from '@/lib/api/http'
import { db, schema } from '@/lib/db'
import { env } from '@/lib/env'
import { fetchRevenueCatSubscriber, readRevenueCatPro, readRevenueCatScanPurchases, readRevenueCatScanSubscription, type RevenueCatSubscriber } from '@/lib/payments/revenuecat'
import { linkRevenueCatIdentity } from '@/lib/payments/billing-ledger'
import { addCalendarMonths, monthlyScanPeriod, scanPeriod, starterScanPeriod, validDate } from './scan-periods'
import { getStripe } from './stripe'
import { isWebAnalysisProduct, webAnalysisPlans, webAnalysisProductForLookupKey, webAnalysisProducts } from './web-analysis-plans'
import type { PaymentProduct } from '@/lib/db/schema'

export const paymentProductSchemaValues = [
  'evaluation',
  'evaluation_pack_3',
  ...webAnalysisProducts,
  'mobile_subscription_weekly',
  'mobile_subscription_monthly',
  'mobile_subscription_yearly',
  'mobile_lifetime',
  'extra_potential_image',
] as const

type ProductConfig = {
  mode: 'payment' | 'subscription'
  name: string
  description: string
  credits: number
  priceId?: string
  unitAmount: number
  interval?: 'week' | 'month' | 'year'
}

export type EntitlementSummary = {
  mobileInstallId: string
  evaluationCredits: number
  extras: {
    potentialImages: number
  }
  subscription: {
    active: boolean
    tier?: 'basic' | 'pro'
    status: string | null
    currentPeriodEnd: string | null
  }
}

type EntitlementOwner = {
  mobileInstallId?: string
  userId?: string | null
  anonymousActorId?: string | null
}

export function getProductConfig(product: PaymentProduct): ProductConfig {
  if (isWebAnalysisProduct(product)) {
    const plan = webAnalysisPlans[product]
    return {
      mode: 'subscription', name: plan.name, interval: plan.interval, unitAmount: plan.unitAmount, credits: 0,
      description: plan.tier === 'pro' ? 'Eight scans per month, Protocol, and progress tracking.' : 'Two scans per month.',
    }
  }
  switch (product) {
    case 'evaluation':
      return {
        mode: 'payment',
        name: 'Mogging Evaluation',
        description: 'One private AI facial evaluation credit for a single Mogging report.',
        credits: 1,
        priceId: env.STRIPE_EVALUATION_PRICE_ID,
        unitAmount: env.STRIPE_ANALYSIS_PRICE_CENTS,
      }
    case 'evaluation_pack_3':
      return {
        mode: 'payment',
        name: 'Mogging Evaluation 3 Pack',
        description: 'Three private AI facial evaluation credits for generating three separate Mogging reports.',
        credits: 3,
        priceId: env.STRIPE_EVALUATION_PACK_3_PRICE_ID,
        unitAmount: env.STRIPE_EVALUATION_PACK_3_PRICE_CENTS,
      }
    case 'mobile_subscription_weekly':
      return {
        mode: 'subscription',
        name: 'Mogging Pro Weekly',
        description: 'Weekly Mogging Pro access with regular evaluations, progress tracking, report history, and eligible member extras.',
        credits: 0,
        priceId: env.STRIPE_MOBILE_WEEKLY_PRICE_ID,
        unitAmount: env.STRIPE_MOBILE_WEEKLY_PRICE_CENTS,
        interval: 'week',
      }
    case 'mobile_subscription_monthly':
      return {
        mode: 'subscription',
        name: 'Mogging Pro Monthly',
        description: 'Monthly Mogging Pro access with regular evaluations, progress tracking, report history, and eligible member extras.',
        credits: 0,
        priceId: env.STRIPE_MOBILE_MONTHLY_PRICE_ID,
        unitAmount: env.STRIPE_MOBILE_MONTHLY_PRICE_CENTS,
        interval: 'month',
      }
    case 'mobile_subscription_yearly':
      return {
        mode: 'subscription',
        name: 'Mogging Pro Yearly',
        description: 'Yearly Mogging Pro access with regular evaluations, progress tracking, report history, and eligible member extras.',
        credits: 0,
        priceId: env.STRIPE_MOBILE_YEARLY_PRICE_ID,
        unitAmount: env.STRIPE_MOBILE_YEARLY_PRICE_CENTS,
        interval: 'year',
      }
    case 'mobile_lifetime':
      return {
        mode: 'payment',
        name: 'Mogging Lifetime',
        description: 'One-time lifetime Mogging Pro access with regular evaluations, progress tracking, report history, and eligible member extras.',
        credits: 0,
        priceId: env.STRIPE_MOBILE_LIFETIME_PRICE_ID,
        unitAmount: env.STRIPE_MOBILE_LIFETIME_PRICE_CENTS,
      }
    case 'extra_potential_image':
      return {
        mode: 'payment',
        name: 'Potential Image Extra',
        description: 'One optional AI potential-image generation extra for an existing Mogging evaluation report.',
        credits: 1,
        priceId: env.STRIPE_EXTRA_POTENTIAL_IMAGE_PRICE_ID,
        unitAmount: env.STRIPE_EXTRA_POTENTIAL_IMAGE_PRICE_CENTS,
      }
  }
}

export function getCheckoutLineItem(product: PaymentProduct) {
  const config = getProductConfig(product)
  if (config.priceId) {
    return {
      price: config.priceId,
      quantity: 1,
    }
  }

  return {
    price_data: {
      currency: 'usd',
      product_data: {
        name: config.name,
        description: config.description,
      },
      unit_amount: config.unitAmount,
      ...(config.interval
        ? {
            recurring: {
              interval: config.interval,
            },
          }
        : null),
    },
    quantity: 1,
  }
}

export function generatePaymentActivationCode(checkoutAttempt?: string) {
  const number = checkoutAttempt
    ? createHmac('sha256', getActivationCodeSecret()).update(`android-checkout-code:${checkoutAttempt}`).digest().readUInt32BE(0) % 1_000_000
    : randomInt(0, 1_000_000)
  return String(number).padStart(6, '0')
}

// Both the redirect and webhook grant the same checkout exactly once.
export async function confirmCheckoutForAccount(sessionId: string, accountId: string) {
  const existing = await db.query.paymentEntitlements.findFirst({
    where: and(eq(schema.paymentEntitlements.stripeCheckoutSessionId, sessionId), eq(schema.paymentEntitlements.userId, accountId)),
  })
  if (existing) {
    const ledger = await db.query.subscriptionEvents.findFirst({
      where: and(eq(schema.subscriptionEvents.provider, 'stripe'), eq(schema.subscriptionEvents.providerEventId, `checkout:${sessionId}`)), columns: { id: true },
    })
    if (ledger) return existing
  }
  let session: Stripe.Checkout.Session
  try {
    session = await getStripe().checkout.sessions.retrieve(sessionId, { expand: ['subscription', 'customer', 'invoice'] })
  } catch (error) {
    if (!existing) throw error
    // Reporting recovery must not block an already verified, account-owned receipt.
    // Callers still enforce its current balance, expiry and revocation status.
    await recordBackendRequest('payments/stripe-reporting', { outcome: 'degraded', code: 'billing_confirmation_refresh_failed', alert: true }, 0).catch(() => {})
    return existing
  }
  const owner = session.metadata?.accountId || session.metadata?.userId
  const claimedGuest = existing && owner && owner !== accountId
    ? await db.query.mobileGuests.findFirst({ where: and(eq(schema.mobileGuests.userId, owner), eq(schema.mobileGuests.claimedByUserId, accountId)), columns: { userId: true } })
    : null
  if ((owner !== accountId && !claimedGuest) || (session.client_reference_id && session.client_reference_id !== owner)) {
    throw new ApiError(403, 'Sign in with the account used at checkout')
  }
  if (session.status !== 'complete' || !['paid', 'no_payment_required'].includes(session.payment_status)) {
    throw new ApiError(409, 'Payment confirmation is still processing')
  }
  await grantEntitlementFromCheckoutSession({ session })
  await recordVerifiedStripeCheckout(session).catch(async () => {
    await recordBackendRequest('payments/stripe-reporting', { outcome: 'failed', code: 'billing_record_failed', alert: true }, 0)
  })
  const entitlement = await db.query.paymentEntitlements.findFirst({
    where: and(eq(schema.paymentEntitlements.stripeCheckoutSessionId, sessionId), eq(schema.paymentEntitlements.userId, accountId)),
  })
  if (!entitlement) throw new ApiError(409, 'Payment confirmation is still processing')
  return entitlement
}

export async function grantEntitlementFromCheckoutSession({
  session,
}: {
  session: Stripe.Checkout.Session
}) {
  if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') {
    throw new ApiError(402, 'Checkout has not completed')
  }

  const product = readPaymentProduct(session.metadata?.product)
  const accountId = readOptionalMetadata(session.metadata?.accountId || session.metadata?.userId)
  if (!accountId) throw new ApiError(400, 'Checkout is missing account id')
  const metadataInstallId = readOptionalMetadata(session.metadata?.mobileInstallId)
  const mobileInstallId = metadataInstallId || `account_${accountId}`

  const subscription = typeof session.subscription === 'object' && session.subscription
    ? session.subscription
    : null
  const subscriptionStatus = subscription?.status ?? (isSubscriptionAccessProduct(product) ? 'active' : null)
  const currentPeriodEnd = readSubscriptionPeriodEnd(subscription)
  const paymentIntent = typeof session.payment_intent === 'string'
    ? await getStripe().paymentIntents.retrieve(session.payment_intent, { expand: ['latest_charge'] })
    : session.payment_intent
  const charge = paymentIntent?.latest_charge && typeof paymentIntent.latest_charge !== 'string' ? paymentIntent.latest_charge : null
  const revoked = charge?.refunded || charge?.disputed
  const purchasedAt = new Date((charge?.created ?? session.created) * 1000)
  const credits = revoked || product === 'extra_potential_image' ? 0 : getProductConfig(product).credits
  const extras = product === 'extra_potential_image' ? 1 : 0
  const activationCode = readActivationCode(session.metadata?.activationCode)
  const activationCodeHash = activationCode ? hashPaymentActivationCode(activationCode) : null

  await db
    .insert(schema.paymentEntitlements)
    .values({
      mobileInstallId,
      userId: accountId,
      anonymousActorId: null,
      stripeCheckoutSessionId: session.id,
      stripeCustomerId: readStripeId(session.customer),
      stripeSubscriptionId: readStripeId(session.subscription),
      stripePaymentIntentId: readStripeId(session.payment_intent),
      product,
      creditBalance: credits,
      subscriptionStatus: revoked ? (charge?.disputed ? 'disputed' : 'refunded') : subscriptionStatus,
      currentPeriodEnd,
      currentPeriodStart: readSubscriptionPeriodStart(subscription),
      creditExpiresAt: credits > 0 ? addCalendarMonths(purchasedAt, 6) : null,
      createdAt: purchasedAt,
      activationCodeHash,
      activationCodeLast4: activationCode ? activationCode.slice(-4) : null,
      activationCodeRedeemedAt: null,
      source: session.metadata?.source ?? null,
      metadata: {
        ...(isWebAnalysisProduct(product) && subscription?.start_date ? { scanAllowanceAnchor: new Date(subscription.start_date * 1000).toISOString() } : {}),
        checkoutMode: session.mode,
        flowId: session.metadata?.flowId,
        attemptId: session.metadata?.attemptId,
        flowVersion: session.metadata?.flowVersion,
        entryMode: session.metadata?.entryMode,
        stripePaymentStatus: session.payment_status,
        originalMobileInstallId: metadataInstallId ?? null,
        accountId,
        extras: {
          potentialImages: revoked ? 0 : extras,
        },
      },
    })
    .onConflictDoNothing({
      target: schema.paymentEntitlements.stripeCheckoutSessionId,
    })

}

export async function redeemPaymentActivationCode({
  code,
  mobileInstallId,
  userId,
}: {
  code: string
  mobileInstallId: string
  userId: string
}) {
  const normalizedCode = normalizeActivationCode(code)
  const codeHash = hashPaymentActivationCode(normalizedCode)
  await db.transaction(async (tx) => {
    const entitlement = await tx.query.paymentEntitlements.findFirst({
      where: and(
        eq(schema.paymentEntitlements.activationCodeHash, codeHash),
        eq(schema.paymentEntitlements.userId, userId)
      ),
    })
    if (!entitlement) throw new ApiError(404, 'Activation code not found for this account')
    if (!isRedeemableEntitlement(entitlement)) throw new ApiError(402, 'This activation code no longer has active access')

    await tx
      .update(schema.paymentEntitlements)
      .set({ mobileInstallId, activationCodeRedeemedAt: new Date(), updatedAt: new Date() })
      .where(and(
        eq(schema.paymentEntitlements.id, entitlement.id),
        eq(schema.paymentEntitlements.userId, userId),
        isNull(schema.paymentEntitlements.activationCodeRedeemedAt)
      ))
    // A retry by the same authenticated owner does not grant more credits.
  })

  return getEntitlementSummary({ mobileInstallId, userId })
}

export async function updateSubscriptionEntitlement(subscription: Stripe.Subscription) {
  const price = subscription.items?.data[0]?.price
  const webProduct = webAnalysisProductForLookupKey(price?.lookup_key)
  const interval = price?.recurring?.interval
  const product = webProduct ?? (isWebAnalysisProduct(subscription.metadata?.product) ? subscription.metadata.product : interval && ['week', 'month', 'year'].includes(interval)
    ? ({ week: 'mobile_subscription_weekly', month: 'mobile_subscription_monthly', year: 'mobile_subscription_yearly' } as const)[interval as 'week' | 'month' | 'year']
    : undefined)
  const periodStart = readSubscriptionPeriodStart(subscription)
  await db
    .update(schema.paymentEntitlements)
    .set({
      ...(product ? { product } : {}),
      subscriptionStatus: subscription.status,
      currentPeriodEnd: readSubscriptionPeriodEnd(subscription),
      currentPeriodStart: readSubscriptionPeriodStart(subscription),
      stripeCustomerId: readStripeId(subscription.customer),
      updatedAt: new Date(),
    })
    .where(and(
      eq(schema.paymentEntitlements.stripeSubscriptionId, subscription.id),
      // A provider refresh cannot revive a refunded/disputed billing period.
      // A later paid period may restore this subscription's access.
      or(
        sql`coalesce(${schema.paymentEntitlements.subscriptionStatus}, '') not in ('refunded', 'disputed')`,
        periodStart ? lt(schema.paymentEntitlements.currentPeriodStart, periodStart) : sql`false`
      )
    ))
}

export async function revokePaymentIntentEntitlement({
  paymentIntentId,
  status,
}: {
  paymentIntentId: string
  status: 'refunded' | 'disputed'
}) {
  await db
    .update(schema.paymentEntitlements)
    .set({
      creditBalance: 0,
      subscriptionStatus: status,
      updatedAt: new Date(),
    })
    .where(eq(schema.paymentEntitlements.stripePaymentIntentId, paymentIntentId))
}

type EntitlementRow = typeof schema.paymentEntitlements.$inferSelect
export type PaymentTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
const reservationTimeoutMs = 5 * 60 * 1000

function activeSubscription(row: EntitlementRow, now: Date) {
  if (!isSubscriptionAccessProduct(row.product)) return false
  if (!row.subscriptionStatus || !['active', 'trialing', 'complete'].includes(row.subscriptionStatus)) return false
  return row.product === 'mobile_lifetime' || Boolean(row.currentPeriodEnd && row.currentPeriodEnd > now)
}

async function loadScanAccess(owner: EntitlementOwner, verifiedSubscriber?: RevenueCatSubscriber | null) {
  if (!owner.userId) throw new ApiError(401, 'An account is required')
  await releaseAbandonedEvaluations(owner.userId)
  // Claimed guest IDs remain billing aliases. Reconcile each server-owned ID;
  // never accept an arbitrary RevenueCat ID from a request header.
  const aliases = await db.query.mobileGuests.findMany({ where: eq(schema.mobileGuests.claimedByUserId, owner.userId), columns: { userId: true } })
  for (const alias of aliases) {
    await db.update(schema.paymentEntitlements).set({ userId: owner.userId }).where(eq(schema.paymentEntitlements.userId, alias.userId))
  }
  const guestOwner = await db.query.mobileGuests.findFirst({ where: eq(schema.mobileGuests.userId, owner.userId), columns: { claimedByUserId: true } })
  if (guestOwner?.claimedByUserId) throw new ApiError(401, 'This guest account was saved. Sign in to continue.')
  const subscribers = (await Promise.all([
    verifiedSubscriber !== undefined ? verifiedSubscriber : fetchRevenueCatSubscriber(owner.userId).catch(() => null),
    ...aliases.map(alias => fetchRevenueCatSubscriber(alias.userId).catch(() => null)),
  ])).filter((value): value is RevenueCatSubscriber => Boolean(value))
  const subscriber = subscribers.find(value => readRevenueCatPro(value)?.active) ?? subscribers[0] ?? null
  if (subscriber?.original_app_user_id) {
    // Reuses the required provider verification; analytics failure must not deny paid access.
    try { await linkRevenueCatIdentity(owner.userId, subscriber.original_app_user_id) }
    catch { console.error('RevenueCat analytics identity linking failed') }
  }
  for (const verified of subscribers) await creditRevenueCatScans(owner.userId, owner.mobileInstallId, verified)
  let rows = await db.query.paymentEntitlements.findMany({ where: getOwnerWhere(owner) })
  // Reconcile provider state, including pre-migration rows and missed webhooks.
  const stripeIds = [...new Set(rows.flatMap(row => row.stripeSubscriptionId ? [row.stripeSubscriptionId] : []))]
  await Promise.all(stripeIds.map(async (id) => {
    try { await updateSubscriptionEntitlement(await getStripe().subscriptions.retrieve(id)) }
    catch { console.error('Stripe subscription refresh failed; using the last verified billing period', id) }
  }))
  if (stripeIds.length) rows = await db.query.paymentEntitlements.findMany({ where: getOwnerWhere(owner) })
  const now = new Date()
  const active = rows.filter(row => activeSubscription(row, now))
  const allowanceKeys: string[] = []
  const grant = async (key: string, period: ReturnType<typeof scanPeriod>, sandbox = false) => {
    if (!period) return
    const periodKey = `${key}:scans:${period.start.toISOString()}`
    const existing = await db.query.paymentEntitlements.findFirst({ where: eq(schema.paymentEntitlements.stripeCheckoutSessionId, periodKey), columns: { id: true } })
    if (existing) { allowanceKeys.push(periodKey); return }
    const [legacy] = await db.select({ used: count() }).from(schema.analyses)
      .innerJoin(schema.photos, eq(schema.photos.id, schema.analyses.photoId))
      .innerJoin(schema.users, eq(schema.users.id, schema.photos.userId))
      .where(and(eq(schema.users.id, owner.userId!), eq(schema.analyses.status, 'complete'),
        gte(schema.analyses.createdAt, period.start), lt(schema.analyses.createdAt, period.end),
        lt(schema.analyses.createdAt, schema.users.scanCreditPolicyStartedAt)))
    await db.insert(schema.paymentEntitlements).values({
      userId: owner.userId,
      mobileInstallId: owner.mobileInstallId || `account_${owner.userId}`,
      stripeCheckoutSessionId: periodKey,
      product: 'evaluation',
      source: 'subscription_allowance',
      metadata: { sandbox },
      creditBalance: Math.max(0, period.credits - (legacy?.used || 0)),
      creditExpiresAt: period.end,
      currentPeriodStart: period.start,
    }).onConflictDoNothing({ target: schema.paymentEntitlements.stripeCheckoutSessionId })
    allowanceKeys.push(periodKey)
  }
  for (const row of active) {
    if (row.product === 'mobile_lifetime') continue
    if (!row.currentPeriodStart || !row.currentPeriodEnd) continue
    const key = row.stripeSubscriptionId || row.id
    if (isWebAnalysisProduct(row.product)) {
      const plan = webAnalysisPlans[row.product]
      const anchor = validDate(typeof row.metadata.scanAllowanceAnchor === 'string' ? row.metadata.scanAllowanceAnchor : null) ?? row.createdAt
      const month = monthlyScanPeriod(anchor, now, plan.scans)
      if (plan.tier === 'pro') {
        await grant(key, month)
      } else {
        const previousKey = `${key}:scans:${month.start.toISOString()}`
        // Honor a Starter subscriber's already-issued monthly allowance until it expires.
        const existing = rows.find(item => item.stripeCheckoutSessionId === previousKey)
        if (existing) allowanceKeys.push(previousKey)
        else await grant(`${key}:starter`, starterScanPeriod(anchor, now))
      }
    } else {
      await grant(key, scanPeriod(row.product.replace('mobile_subscription_', '') as 'weekly' | 'monthly' | 'yearly', row.currentPeriodStart, row.currentPeriodEnd, now))
    }
  }
  for (const verified of subscribers) {
    const rc = readRevenueCatScanSubscription(verified)
    if (!rc) continue
    // Bind the paid billing transaction once, across aliases and all annual months.
    await db.insert(schema.paymentEntitlements).values({
      userId: owner.userId, mobileInstallId: owner.mobileInstallId || `account_${owner.userId}`,
      stripeCheckoutSessionId: rc.key, product: `mobile_subscription_${rc.plan}`,
      source: 'revenuecat_subscription', metadata: { sandbox: rc.sandbox }, creditBalance: 0,
      currentPeriodStart: rc.start, currentPeriodEnd: rc.end,
    }).onConflictDoNothing({ target: schema.paymentEntitlements.stripeCheckoutSessionId })
    const ownerRow = await db.query.paymentEntitlements.findFirst({ where: eq(schema.paymentEntitlements.stripeCheckoutSessionId, rc.key) })
    if (ownerRow?.userId === owner.userId) await grant(rc.key, scanPeriod(rc.plan, rc.start, rc.end, now), rc.sandbox)
  }
  rows = await db.query.paymentEntitlements.findMany({ where: getOwnerWhere(owner) })
  const spendable = rows.filter(row =>
    ['evaluation', 'evaluation_pack_3'].includes(row.product) && row.creditBalance > 0 && row.source !== 'web_basic_preview'
    && !['refunded', 'disputed'].includes(row.subscriptionStatus || '')
    && (!row.creditExpiresAt || row.creditExpiresAt > now)
    && (row.source !== 'subscription_allowance' || allowanceKeys.includes(row.stripeCheckoutSessionId))
  )
  const latest = active.sort((a, b) => (b.currentPeriodEnd?.getTime() || 0) - (a.currentPeriodEnd?.getTime() || 0))[0]
  const pro = readRevenueCatPro(subscriber)
  const proActive = active.some(row => isProAccessProduct(row.product)) || Boolean(pro?.active)
  const webTier = active.some(row => isWebAnalysisProduct(row.product)) ? (proActive ? 'pro' : 'basic') : undefined
  const lifetime = active.find(row => row.product === 'mobile_lifetime' || ['admin_invite_code', 'admin_referral_code'].includes(row.source || ''))
  const summary: EntitlementSummary = {
    mobileInstallId: owner.mobileInstallId || `account_${owner.userId}`,
    evaluationCredits: lifetime ? Number.MAX_SAFE_INTEGER : spendable.reduce((sum, row) => sum + row.creditBalance, 0),
    extras: { potentialImages: rows.filter(row => row.product === 'extra_potential_image' && !['refunded', 'disputed'].includes(row.subscriptionStatus || '')).reduce((sum, row) => sum + readPotentialImageExtras(row.metadata), 0) },
    subscription: {
      active: proActive,
      ...(webTier ? { tier: webTier } : {}),
      status: latest?.subscriptionStatus ?? pro?.status ?? null,
      currentPeriodEnd: latest?.currentPeriodEnd?.toISOString() ?? pro?.currentPeriodEnd?.toISOString() ?? null,
    },
  }
  return { summary, spendable, lifetime }
}

export async function getEntitlementSummary(ownerInput: string | EntitlementOwner, verifiedSubscriber?: RevenueCatSubscriber | null): Promise<EntitlementSummary> {
  return (await loadScanAccess(normalizeEntitlementOwner(ownerInput), verifiedSubscriber)).summary
}

// Reserve before any model work or report persistence. The row lock also protects
// against two devices spending the last credit simultaneously.
export class EvaluationProcessingError extends ApiError {
  constructor(readonly reservationId: string) {
    super(409, 'Your scan is still processing. Please retry shortly.', 'evaluation_processing')
  }
}

export async function reserveEvaluation(ownerInput: EntitlementOwner, requestId: string, requestHash: string, legacyMobileRetry = false) {
  const owner = normalizeEntitlementOwner(ownerInput)
  if (!owner.userId) throw new ApiError(401, 'An account is required')
  const id = `${owner.userId}:${requestId}`
  const access = await loadScanAccess(owner)
  return db.transaction(async tx => {
    // Serialize with account claiming so an in-flight scan cannot be orphaned.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`guest:${owner.userId}`}, 0))`)
    const guest = await tx.query.mobileGuests.findFirst({ where: eq(schema.mobileGuests.userId, owner.userId!), columns: { claimedByUserId: true } })
    if (guest?.claimedByUserId) throw new ApiError(401, 'This guest account was saved. Sign in to continue.')
    // Serialize identical request IDs even when the account has several packs.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${id}, 0))`)
    const prior = await tx.query.scanReservations.findFirst({ where: eq(schema.scanReservations.id, id) })
      ?? (legacyMobileRetry ? await tx.query.scanReservations.findFirst({
        where: and(eq(schema.scanReservations.userId, owner.userId!), eq(schema.scanReservations.requestHash, requestHash),
          inArray(schema.scanReservations.status, ['pending', 'complete']),
          gte(schema.scanReservations.createdAt, new Date(Date.now() - 5 * 60_000)),
          sql`starts_with(${schema.scanReservations.id}, ${`${owner.userId}:mobile-v2:`})`),
        orderBy: desc(schema.scanReservations.createdAt),
      }) : null)
    if (prior) {
      if (!prior.requestHash) throw new ApiError(409, 'This scan was deleted. Start a new scan to continue.')
      if (prior.requestHash !== requestHash) throw new ApiError(409, 'This scan request ID was already used for another photo')
      if (prior.status === 'pending') throw new EvaluationProcessingError(prior.id)
      return { id: prior.id, result: prior.result, summary: access.summary }
    }
    let entitlementId = access.lifetime?.id
    if (entitlementId) {
      // Recheck after locking: access may have expired or been revoked since reconciliation.
      const [current] = await tx.select().from(schema.paymentEntitlements)
        .where(and(eq(schema.paymentEntitlements.id, entitlementId), getOwnerWhere(owner))).for('update')
      if (!current || !activeSubscription(current, new Date())) throw new ApiError(402, 'This access has expired. Buy scans to continue.')
    }
    if (!entitlementId) {
      const ids = access.spendable.map(row => row.id)
      if (!ids.length) throw new ApiError(402, 'No scans available. Buy more scans or wait for your next allowance.')
      const [pack] = await tx.select().from(schema.paymentEntitlements)
        .where(and(inArray(schema.paymentEntitlements.id, ids), getOwnerWhere(owner), gt(schema.paymentEntitlements.creditBalance, 0),
          sql`coalesce(${schema.paymentEntitlements.subscriptionStatus}, '') not in ('refunded', 'disputed')`,
          or(isNull(schema.paymentEntitlements.creditExpiresAt), gt(schema.paymentEntitlements.creditExpiresAt, new Date()))))
        .orderBy(sql`case when ${schema.paymentEntitlements.source} = 'subscription_allowance' then 0 else 1 end`, schema.paymentEntitlements.creditExpiresAt, schema.paymentEntitlements.createdAt)
        .limit(1).for('update')
      if (!pack) throw new ApiError(402, 'No scans available. Buy more scans or wait for your next allowance.')
      await tx.update(schema.paymentEntitlements).set({ creditBalance: sql`${schema.paymentEntitlements.creditBalance} - 1`, updatedAt: new Date() }).where(eq(schema.paymentEntitlements.id, pack.id))
      entitlementId = pack.id
    }
    await tx.insert(schema.scanReservations).values({ id, userId: owner.userId!, entitlementId, requestHash, createdAt: new Date() })
    return { id, result: null, summary: { ...access.summary, evaluationCredits: access.lifetime ? access.summary.evaluationCredits : Math.max(0, access.summary.evaluationCredits - 1) } }
  })
}

export async function readMobileEvaluation(userId: string, requestId: string) {
  const read = () => db.query.scanReservations.findFirst({
    where: and(eq(schema.scanReservations.id, `${userId}:mobile-v2:${requestId}`), eq(schema.scanReservations.userId, userId)),
    columns: { status: true, requestHash: true, result: true, createdAt: true },
  })
  const reservation = await read()
  if (reservation?.status === 'pending' && reservation.createdAt.getTime() <= Date.now() - reservationTimeoutMs) {
    await releaseAbandonedEvaluations(userId)
    return read()
  }
  return reservation
}

export async function finishEvaluation(id: string, result: Record<string, unknown>, successful: boolean, transaction?: PaymentTransaction) {
  const settle = async (tx: PaymentTransaction) => {
    if (successful) {
      const [current] = await tx.select().from(schema.scanReservations).where(eq(schema.scanReservations.id, id)).for('update')
      if (!current || current.status === 'failed') throw new ApiError(409, 'This scan request expired. Please retry.')
      if (current.status === 'complete') {
        await tx.update(schema.scanReservations).set({ result }).where(eq(schema.scanReservations.id, id))
        return
      }
      await lockEvaluationReservation(tx, id)
    }
    const [reservation] = await tx.update(schema.scanReservations)
      .set({ result, status: successful ? 'complete' : 'failed' })
      .where(and(eq(schema.scanReservations.id, id), eq(schema.scanReservations.status, 'pending'))).returning()
    if (!reservation || successful) return
    await returnReservedCredit(tx, reservation.entitlementId)
  }
  if (transaction) await settle(transaction)
  else await db.transaction(settle)
}

async function returnReservedCredit(tx: PaymentTransaction, entitlementId: string) {
  // Keep the original expiry and never resurrect refunded purchases.
  await tx.update(schema.paymentEntitlements)
    .set({ creditBalance: sql`${schema.paymentEntitlements.creditBalance} + 1`, updatedAt: new Date() })
    .where(and(eq(schema.paymentEntitlements.id, entitlementId),
      inArray(schema.paymentEntitlements.product, ['evaluation', 'evaluation_pack_3']),
      sql`coalesce(${schema.paymentEntitlements.source}, '') <> 'web_basic_preview'`,
      sql`coalesce(${schema.paymentEntitlements.subscriptionStatus}, '') not in ('refunded', 'disputed')`))
}

export async function releaseAbandonedEvaluations(userId: string) {
  await db.transaction(async tx => {
    const abandoned = await tx.update(schema.scanReservations)
      .set({ status: 'failed', result: { analysis: { status: 'failed', failureReason: 'Scan timed out. Your scan was returned; please retry.' } } })
      .where(and(eq(schema.scanReservations.userId, userId), eq(schema.scanReservations.status, 'pending'),
        lt(schema.scanReservations.createdAt, new Date(Date.now() - reservationTimeoutMs))))
      .returning({ entitlementId: schema.scanReservations.entitlementId })
    for (const row of abandoned) await returnReservedCredit(tx, row.entitlementId)
  })
}

// Lock before saving the analysis, in the same transaction as its debit commit.
// An abandoned request can never publish a late report after its credit is returned.
export async function lockEvaluationReservation(tx: PaymentTransaction, id: string) {
  const [row] = await tx.select().from(schema.scanReservations).where(eq(schema.scanReservations.id, id)).for('update')
  if (!row || row.status !== 'pending' || row.createdAt.getTime() <= Date.now() - reservationTimeoutMs) {
    throw new ApiError(409, 'This scan request expired. Please retry.')
  }
}

export async function consumeEvaluationEntitlement(ownerInput: string | EntitlementOwner) {
  const reservation = await reserveEvaluation(normalizeEntitlementOwner(ownerInput), crypto.randomUUID(), 'direct')
  await finishEvaluation(reservation.id, {}, true)
  return reservation.summary
}

export async function assertEvaluationEntitlement(ownerInput: string | EntitlementOwner) {
  const summary = await getEntitlementSummary(ownerInput)
  if (summary.evaluationCredits > 0) return summary
  throw new ApiError(402, 'No scans available. Buy more scans or wait for your next allowance.')
}

function normalizeEntitlementOwner(owner: string | EntitlementOwner): EntitlementOwner {
  return typeof owner === 'string' ? { mobileInstallId: owner } : owner
}

function getOwnerWhere(owner: EntitlementOwner) {
  if (owner.userId) return eq(schema.paymentEntitlements.userId, owner.userId)
  if (owner.mobileInstallId) return eq(schema.paymentEntitlements.mobileInstallId, owner.mobileInstallId)
  if (owner.anonymousActorId) return eq(schema.paymentEntitlements.anonymousActorId, owner.anonymousActorId)
  throw new ApiError(401, 'An account is required')
}


function readPaymentProduct(value: unknown): PaymentProduct {
  if (typeof value === 'string' && paymentProductSchemaValues.includes(value as PaymentProduct)) {
    return value as PaymentProduct
  }
  throw new ApiError(400, 'Unsupported checkout product')
}

function readActivationCode(value: unknown) {
  if (typeof value !== 'string') return null
  const digits = value.replace(/\D/g, '')
  return /^\d{6}$/.test(digits) ? digits : null
}

function normalizeActivationCode(value: string) {
  const digits = value.replace(/\D/g, '')
  if (!/^\d{6}$/.test(digits)) {
    throw new ApiError(400, 'Activation code must be six digits')
  }
  return digits
}

function hashPaymentActivationCode(code: string) {
  return createHmac('sha256', getActivationCodeSecret())
    .update(`payment-activation:${normalizeActivationCode(code)}`)
    .digest('hex')
}

function getActivationCodeSecret() {
  return env.NEXTAUTH_SECRET || env.STRIPE_WEBHOOK_SECRET || env.DATABASE_URL
}

function readStripeId(value: string | { id: string } | null) {
  if (!value) return null
  if (typeof value === 'string') return value
  return value.id
}

function readOptionalMetadata(value: string | null | undefined) {
  return value ? value : null
}

export function readSubscriptionPeriodEnd(subscription: Stripe.Subscription | null) {
  const seconds = subscription?.items?.data[0]?.current_period_end
    ?? (subscription as (Stripe.Subscription & { current_period_end?: number }) | null)?.current_period_end
  return typeof seconds === 'number' ? new Date(seconds * 1000) : null
}

function readSubscriptionPeriodStart(subscription: Stripe.Subscription | null) {
  const seconds = subscription?.items?.data[0]?.current_period_start
    ?? (subscription as (Stripe.Subscription & { current_period_start?: number }) | null)?.current_period_start
  return typeof seconds === 'number' ? new Date(seconds * 1000) : null
}

function readPotentialImageExtras(metadata: Record<string, unknown>) {
  const extras = metadata.extras
  if (!extras || typeof extras !== 'object') return 0
  const potentialImages = (extras as Record<string, unknown>).potentialImages
  return typeof potentialImages === 'number' && Number.isFinite(potentialImages) ? potentialImages : 0
}

export function isRedeemableEntitlement(row: typeof schema.paymentEntitlements.$inferSelect) {
  if (['refunded', 'disputed'].includes(row.subscriptionStatus || '')) return false
  if (row.creditBalance > 0 && (!row.creditExpiresAt || row.creditExpiresAt.getTime() > Date.now())) return true
  if (row.product === 'extra_potential_image' && readPotentialImageExtras(row.metadata) > 0) return true
  if (!isSubscriptionAccessProduct(row.product)) return false
  if (!row.subscriptionStatus || !['active', 'trialing', 'complete'].includes(row.subscriptionStatus)) return false
  if (row.product === 'mobile_lifetime') return true
  return Boolean(row.currentPeriodEnd && row.currentPeriodEnd.getTime() > Date.now())
}

function isProAccessProduct(product: PaymentProduct) {
  return product.startsWith('mobile_subscription') || product === 'mobile_lifetime' || product === 'web_pro_monthly'
}

function isSubscriptionAccessProduct(product: PaymentProduct) {
  return isProAccessProduct(product) || isWebAnalysisProduct(product)
}

// Called only with a server-fetched subscriber, never client-supplied receipts or balances.
export async function creditRevenueCatScans(userId: string, mobileInstallId: string | undefined, subscriber: RevenueCatSubscriber) {
  for (const purchase of readRevenueCatScanPurchases(subscriber)) {
    await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`rc-purchase:${purchase.transactionId}`}, 0))`)
      const reversal = await tx.query.paymentEntitlements.findFirst({
        where: eq(schema.paymentEntitlements.stripeCheckoutSessionId, `revenuecat-refund:${purchase.transactionId}`),
        columns: { id: true },
      })
      const refunded = purchase.refunded || Boolean(reversal)
      if (purchase.purchasedAt) {
        await tx.insert(schema.paymentEntitlements).values({
          userId,
          mobileInstallId: mobileInstallId || `account_${userId}`,
          stripeCheckoutSessionId: purchase.key,
          product: purchase.product,
          creditBalance: refunded ? 0 : purchase.credits,
          source: 'revenuecat',
          createdAt: purchase.purchasedAt,
          creditExpiresAt: addCalendarMonths(purchase.purchasedAt, 6),
          subscriptionStatus: refunded ? 'refunded' : null,
          metadata: { transactionId: purchase.transactionId, productId: purchase.productId, sandbox: purchase.sandbox },
        }).onConflictDoNothing({ target: schema.paymentEntitlements.stripeCheckoutSessionId })
        // Repair historical expiry dates, never reset balances or ownership.
        await tx.update(schema.paymentEntitlements).set({ creditExpiresAt: addCalendarMonths(purchase.purchasedAt, 6) })
          .where(eq(schema.paymentEntitlements.stripeCheckoutSessionId, purchase.key))
      }
      if (refunded) await tx.update(schema.paymentEntitlements)
        .set({ creditBalance: 0, subscriptionStatus: 'refunded', updatedAt: new Date() })
        .where(eq(schema.paymentEntitlements.stripeCheckoutSessionId, purchase.key))
    })
  }
}

// The tombstone also covers a refund delivered before its original purchase sync.
export async function revokeRevenueCatPurchase(transactionId: string) {
  await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`rc-purchase:${transactionId}`}, 0))`)
    await tx.insert(schema.paymentEntitlements).values({
      mobileInstallId: 'revoked', stripeCheckoutSessionId: `revenuecat-refund:${transactionId}`,
      product: 'evaluation', source: 'revenuecat_refund', creditBalance: 0, subscriptionStatus: 'refunded',
    }).onConflictDoNothing({ target: schema.paymentEntitlements.stripeCheckoutSessionId })
    await tx.update(schema.paymentEntitlements)
      .set({ creditBalance: 0, subscriptionStatus: 'refunded', updatedAt: new Date() })
      .where(sql`${schema.paymentEntitlements.source} = 'revenuecat' and ${schema.paymentEntitlements.metadata}->>'transactionId' = ${transactionId}`)
  })
}

export async function syncRevenueCatScans(userId: string, mobileInstallId?: string) {
  const guest = await db.query.mobileGuests.findFirst({ where: eq(schema.mobileGuests.userId, userId), columns: { claimedByUserId: true } })
  const subscriber = await fetchRevenueCatSubscriber(userId, true)
  if (!subscriber) throw new ApiError(503, 'Unable to verify purchases.')
  await creditRevenueCatScans(guest?.claimedByUserId ?? userId, mobileInstallId, subscriber)
  return subscriber
}

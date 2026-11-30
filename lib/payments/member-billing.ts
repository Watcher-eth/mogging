import { and, eq, isNotNull } from 'drizzle-orm'
import type Stripe from 'stripe'
import { ApiError } from '@/lib/api/http'
import { db, schema } from '@/lib/db'
import { readSubscriptionPeriodEnd } from './entitlements'
import { getStripe } from './stripe'

const canEndRenewal = new Set<Stripe.Subscription.Status>(['active', 'trialing', 'past_due', 'unpaid', 'paused'])

function describeSubscription(subscription: Stripe.Subscription) {
  return {
    id: subscription.id,
    interval: subscription.items.data[0]?.price.recurring?.interval ?? null,
    endsAt: subscription.cancel_at
      ? new Date(subscription.cancel_at * 1000).toISOString()
      : readSubscriptionPeriodEnd(subscription)?.toISOString() ?? null,
    renewalCancelled: subscription.cancel_at_period_end || subscription.cancel_at !== null || subscription.status === 'canceled',
  }
}

export type MemberSubscription = ReturnType<typeof describeSubscription>

async function ownedSubscriptions(userId: string, subscriptionId?: string) {
  const table = schema.paymentEntitlements
  const rows = await db.selectDistinct({ id: table.stripeSubscriptionId, customerId: table.stripeCustomerId })
    .from(table).where(and(eq(table.userId, userId), subscriptionId
      ? eq(table.stripeSubscriptionId, subscriptionId) : isNotNull(table.stripeSubscriptionId)))
  const subscriptions = new Map<string, Set<string>>()
  for (const { id, customerId } of rows) {
    if (!id) continue
    const customers = subscriptions.get(id) ?? new Set<string>()
    if (customerId) customers.add(customerId)
    subscriptions.set(id, customers)
  }
  return subscriptions
}

async function readOwnedSubscription(id: string, customers: Set<string>) {
  const subscription = await getStripe().subscriptions.retrieve(id).catch(error => {
    if (error?.code === 'resource_missing') return null
    throw error
  })
  if (!subscription) return null
  const customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id
  return customers.size && (customers.size !== 1 || !customers.has(customerId)) ? null : subscription
}

export async function listMemberSubscriptions(userId: string): Promise<MemberSubscription[]> {
  const rows = await ownedSubscriptions(userId)
  const subscriptions = await Promise.all([...rows].map(([id, customers]) => readOwnedSubscription(id, customers)))
  return subscriptions.flatMap(subscription => subscription && canEndRenewal.has(subscription.status)
    ? [describeSubscription(subscription)] : [])
}

export async function cancelMemberSubscription(userId: string, id: string): Promise<MemberSubscription> {
  const customers = (await ownedSubscriptions(userId, id)).get(id)
  const subscription = customers && await readOwnedSubscription(id, customers)
  if (!subscription) throw new ApiError(404, 'Stripe subscription not found for this account.')
  const current = describeSubscription(subscription)
  if (current.renewalCancelled) return current
  if (!canEndRenewal.has(subscription.status)) throw new ApiError(409, 'This subscription is no longer active.')
  // Stripe remains the source of truth. Its normal subscription webhook
  // reconciles access; the paid-through entitlement stays in place.
  const updated = describeSubscription(await getStripe().subscriptions.update(id, { cancel_at_period_end: true }))
  if (!updated.renewalCancelled) throw new ApiError(502, 'Stripe did not confirm cancellation. Please try again.')
  return updated
}

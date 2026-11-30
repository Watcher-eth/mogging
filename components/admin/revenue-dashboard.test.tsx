import { expect, spyOn, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import type { AnalyticsDashboard } from '@/lib/admin/analytics'
import { getRevenueCatMetrics } from '@/lib/admin/revenuecat-metrics'
import { RevenueDashboard } from './revenue-dashboard'

function snapshot(): AnalyticsDashboard {
  return {
    generatedAt: '2026-10-27T22:00:00Z', filters: { days: '30', platform: 'all', section: 'Revenue' },
    revenue: [{ currency: 'EUR', net: '700', gross: '800', refunds: '100', paying_customers: 5, missing_amount_events: 0 },
      { currency: 'USD', net: '90', gross: '100', refunds: '10', paying_customers: 2, missing_amount_events: 0 }],
    revenueTotals: [{ currency: 'EUR', net: '9000' }, { currency: 'USD', net: '500' }],
    revenueComparison: [{ currency: 'USD', current_net: '90', previous_net: '60', missing_amount_events: 0 }],
    revenueFinancials: [{ currency: 'USD', gross: 100, refunds: 10, after_refunds: 90, taxes: 0, fees: 13.5, proceeds: 76.5, known_proceeds: 76.5, unknown_fee_events: 0, commission_mismatches: 1 }],
    revenueSubscriptionOverview: [{ auto_renewing: 8, cancelling: 2, trials: 0, billing_retry: 0, access_total: 10, ended: 3, starting_subscriptions: 10, churned_starting_subscriptions: 2, ended_in_period: 3, cancellation_requests: 4 }],
    revenueStreamComparison: [
      { source: 'Apple App Store', currency: 'USD', current_net: 70, previous_net: 50, current_gross: 80 },
      { source: 'Stripe', currency: 'USD', current_net: 20, previous_net: 10, current_gross: 20 },
    ],
    revenueUsdCoverage: [{ source: 'Apple App Store', after_refunds: null, covered_after_refunds: 82.34, covered_events: 3, monetary_events: 4 }],
    revenueSources: [{ source: 'Apple App Store', currency: 'USD', purchases: 3, refund_transactions: 1, gross: 100, refunds: 10, after_refunds: 90, proceeds: 76.5, provider_estimated_proceeds: 63 }],
    revenueCountries: [{ country: 'US', currency: 'USD', purchases: 3, refund_transactions: 1, gross: 100, refunds: 10, after_refunds: 90, proceeds: 76.5 }],
    revenueDaily: [], billingProducts: [], billingDimensions: [], billing: [],
    billingReporting: [{ missing_amount_events: 0, all_time_missing_amount_events: 0, unrecorded_stripe_purchases: 0,
      latest_event: '2026-10-27T21:30:00', latest_receipt: '2026-10-27T21:31:00', webhook_ready: 'true' }],
    revenueActivity: [
      { metric: 'active_subscriptions', total: 10, previous_24h: 9, unknown_status: 0 },
      { metric: 'scheduled_cancellations', total: 2, previous_24h: 1, unknown_status: 0 },
      { metric: 'canceled_subscriptions', total: 55 },
      { metric: 'new_subscriptions', total: 100, period_total: 7 },
      { metric: 'scans_bought', total: 200, period_total: 12 },
    ],
  } as unknown as AnalyticsDashboard
}

test('period revenue, lifetime totals and currencies remain distinct', () => {
  const html = renderToStaticMarkup(<RevenueDashboard data={snapshot()} days={30} />)
  expect(html).toContain('>$90.00</p>')
  expect(html).toContain('>$100.00</p>')
  expect(html).toContain('all-time after refunds: $500.00')
  expect(html).toContain('50.0% vs previous period')
  expect(html).toContain('Previous after refunds: $60.00')
  expect(html).toContain('+40.0% vs previous period')
  expect(html).toContain('+100.0% vs previous period')
  expect(html).toContain('80.0%')
  expect(html).toContain('$82.34')
  expect(html).toContain('3 / 4')
  expect(html).not.toContain('$790.00')
  expect(html).toContain('>7</p>')
  expect(html).toContain('100 all time')
  expect(html).toContain('Cancelled · access remains')
  expect(html).toContain('>2</p>')
  expect(html).not.toContain('Canceled / discontinued')
  expect(html).toContain('2:31 PM PDT')
})

test('missing monetary amounts and missing Stripe purchases prevent a definitive growth claim', () => {
  const data = snapshot()
  data.revenueComparison![0].missing_amount_events = 1
  data.billingReporting![0].missing_amount_events = 1
  data.billingReporting![0].unrecorded_stripe_purchases = 3
  data.revenue.find(row => row.currency === 'USD')!.net = null
  const html = renderToStaticMarkup(<RevenueDashboard data={data} days={30} />)
  expect(html).toContain('3 live Stripe purchases are missing')
  expect(html).toContain('1 monetary billing events in this period')
  expect(html).toContain('Comparison unavailable')
  expect(html).not.toContain('50.0% vs previous period')
  expect(html).not.toContain('>$0.00</p>')
})

test('a lifetime currency with no period entries has recorded zero activity, not unknown amounts', () => {
  const data = snapshot()
  data.revenue = data.revenue.filter(row => row.currency !== 'USD')
  data.revenueComparison![0].current_net = '0'
  const html = renderToStaticMarkup(<RevenueDashboard data={data} days={30} />)
  expect(html).toContain('No billing events were recorded in USD')
  expect(html).toContain('>$0.00</p>')
  expect(html).toContain('all-time after refunds: $500.00')
})

test('zero and negative comparison baselines use finite, meaningful changes', () => {
  const data = snapshot()
  data.revenueComparison![0].previous_net = '0'
  const zero = renderToStaticMarkup(<RevenueDashboard data={data} days={30} />)
  expect(zero).toContain('+$90.00 vs previous period')
  expect(zero).not.toContain('Infinity')
  data.revenueComparison![0].previous_net = '-10'
  const negative = renderToStaticMarkup(<RevenueDashboard data={data} days={30} />)
  expect(negative).toContain('+$100.00 vs previous period')
})

test('subscription access with unknown expiry is qualified and empty money is not fabricated', () => {
  const data = snapshot()
  data.revenue = []
  data.revenueTotals = []
  data.revenueComparison = []
  data.revenueActivity![0].unknown_status = 4
  const html = renderToStaticMarkup(<RevenueDashboard data={data} days={30} />)
  expect(html).toContain('No verified monetary billing records')
  expect(html).toContain('4 expiries unconfirmed')
  expect(html).toContain('confirmed minimum')
  expect(html).not.toContain('>$0.00</p>')
  expect(html).not.toContain('NaN')
})


test('proceeds, renewal intent, churn and country totals have explicit independent definitions', () => {
  const html = renderToStaticMarkup(<RevenueDashboard data={snapshot()} days={30} />)
  expect(html).toContain('>$76.50</p>')
  expect(html).toContain('Active · set to renew')
  expect(html).toContain('>8</p>')
  expect(html).toContain('>20.0%</p>')
  expect(html).toContain('2 lost from 10 subscriptions')
  expect(html).toContain('United States')
  expect(html).toContain('Apple App Store')
  expect(html).toContain('15% App Store commission')
  expect(html).toContain('provider commission estimates that differ')
  expect(html).toContain('Proceeds are not business profit')
})

test('unknown processing fees cannot turn gross collections into profit', () => {
  const data = snapshot()
  Object.assign(data.revenueFinancials![0], { proceeds: null, unknown_fee_events: 2, known_proceeds: 50 })
  data.revenueSubscriptionOverview![0].starting_subscriptions = 0
  data.revenueSubscriptionOverview![0].churned_starting_subscriptions = 0
  const html = renderToStaticMarkup(<RevenueDashboard data={data} days={30} />)
  expect(html).toContain('Full proceeds are unavailable')
  expect(html).toContain('covered transactions contribute $50.00')
  expect(html).not.toContain('>$76.50</p>')
  expect(html).not.toContain('NaN')
})


test('headline comparisons show growth, decline and first-time paying customers for 24 hours', () => {
  const data = snapshot()
  Object.assign(data.revenueComparison![0], { current_gross: 100, previous_gross: 80,
    current_refunds: 10, previous_refunds: 20, current_paying_customers: 2, previous_paying_customers: 4,
    current_new_customers: 1, previous_new_customers: 0 })
  const html = renderToStaticMarkup(<RevenueDashboard data={data} days={1} />)
  expect(html).toContain('Last 24 hours')
  expect(html).toContain('New customers')
  expect(html).toContain('First recorded payment in this period · renewals excluded')
  expect(html).toContain('+25.0% versus previous 24 hours')
  expect(html).toContain('−50.0% versus previous 24 hours')
  expect(html).toContain('+1 versus previous 24 hours')
  data.revenueComparison![0].missing_amount_events = 1
  const incomplete = renderToStaticMarkup(<RevenueDashboard data={data} days={1} />)
  expect(incomplete).not.toContain('+25.0% versus previous 24 hours')
})


test('combined USD headlines and stream breakdown use the same international totals', () => {
  const data=snapshot()
  data.revenue.push({ currency:'USD_TOTAL',gross:48.693,refunds:0,net:48.693,paying_customers:7,missing_amount_events:0 })
  data.revenueTotals!.push({ currency:'USD_TOTAL',net:400 })
  data.revenueComparison!.push({currency:'USD_TOTAL',current_gross:48.693,previous_gross:49.882,current_net:48.693,previous_net:49.882,current_new_customers:6,missing_amount_events:0})
  data.revenueStreamComparison!.push({source:'Apple App Store',currency:'USD_TOTAL',current_net:33.713,previous_net:49.882,current_gross:33.713},
    {source:'Stripe',currency:'USD_TOTAL',current_net:14.98,previous_net:0,current_gross:14.98})
  data.revenueSources = [
    { source:'Apple App Store',currency:'EUR',comparable_usd:33.713,missing_usd_events:0 },
    { source:'Apple App Store',currency:'USD_TOTAL',comparable_usd:33.713,missing_usd_events:0 },
    { source:'Stripe',currency:'USD',comparable_usd:14.98,missing_usd_events:0 },
    { source:'Stripe',currency:'USD_TOTAL',comparable_usd:null,missing_usd_events:1 },
  ]
  const html=renderToStaticMarkup(<RevenueDashboard data={data} days={1} />)
  const combined = html.slice(html.indexOf('Combined recorded')).split('</tr>')[0]
  expect(combined).toContain('$48.69')
  expect(combined).not.toContain('(partial)')
  expect(html).not.toContain('$82.41')
  expect(html).toContain('Total gross collections')
  expect(html).toContain('>$48.69</p>')
  expect(html).toContain('$33.71')
  expect(html).toContain('$14.98')
  expect(html).toContain('69.2%')
  expect(html).toContain('30.8%')
  expect(html).toContain('>7</p>')
  expect(html).toContain('>6</p>')
  expect(html).not.toContain('USD_TOTAL purchases')
})


test('RevenueCat metrics stay visible when the provider returns a null update time', async () => {
  const env = {
    REVENUECAT_METRICS_PROJECT_ID: 'fixture-project',
    REVENUECAT_METRICS_API_KEY: 'fixture-key',
  }
  const previous = Object.keys(env).map(key => [key, process.env[key]] as const)
  Object.assign(process.env, env)
  const fetch = spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json({
    currency: 'USD',
    metrics: [{ id: 'mrr', name: 'Provider MRR', period: 'P28D', value: 123.45, last_updated_at: null }],
  }))
  try {
    const revenueCatMetrics = await getRevenueCatMetrics()
    expect(revenueCatMetrics.status).toBe('ready')
    const html = renderToStaticMarkup(<RevenueDashboard data={{ ...snapshot(), revenueCatMetrics }} days={30} />)
    expect(html).toContain('Provider MRR')
    expect(html).toContain('$123.45')
    expect(html).toContain('No record available')
  } finally {
    fetch.mockRestore()
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})

test('subscription revenue shows separate first-time and recurring collections and leaves incomplete totals blank', () => {
  const data = snapshot()
  data.revenueDaily = [
    { day: '2026-10-26T07:00:00Z', currency: 'USD', gross: '90', new_subscription_revenue: '19.49', renewal_revenue: '41.73', other_subscription_revenue: '9.11' },
    { day: '2026-10-27T07:00:00Z', currency: 'USD', gross: '10', new_subscription_revenue: '5.25', renewal_revenue: null, other_subscription_revenue: '0' },
    { day: '2026-10-27T07:00:00Z', currency: 'EUR', gross: '10', new_subscription_revenue: '10', renewal_revenue: '0', other_subscription_revenue: '0' },
  ]
  const html = renderToStaticMarkup(<RevenueDashboard data={data} days={30} />)
  expect(html).toContain('New subscriber revenue')
  expect(html).toContain('Renewal revenue')
  expect(html).toContain('>$24.74</p>')
  expect(html).toContain('Renewal revenue: unavailable')
  expect(html).toContain('$41.73')
  expect(html).toContain('$9.11')
  expect(html).not.toContain('€10.00')
})

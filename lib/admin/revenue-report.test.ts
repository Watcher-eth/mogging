import { expect, test } from 'bun:test'
import { sql } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { revenueReportCTEs, revenueReportingCTEs, revenueSubscriptionChargeCTE, subscriptionChargeTotal, APP_STORE_COMMISSION_RATE } from './revenue-report'

const dialect = new PgDialect()
const query = dialect.sqlToQuery(revenueReportCTEs(7, '2026-10-21T00:00:00Z', '2026-10-28T00:00:00Z'))

test('financial reporting keeps unknown costs unknown and refunds signed', () => {
  expect(APP_STORE_COMMISSION_RATE).toBe(0.15)
  expect(query.sql).toContain('amount*tax_rate as taxes')
  expect(query.sql).toContain('count(*) filter(where proceeds is null)=0')
  expect(query.sql).toContain('sum(proceeds) as known_proceeds')
  expect(query.sql).toContain('tax_rate+provider_commission<=1')
  expect(query.params).toContain(0.15)
  expect(query.sql).not.toContain('coalesce(proceeds,0)')
})

test('renewal intent excludes trials, cancellations and billing retry; churn has a starting cohort', () => {
  expect(query.sql).toContain('has_access and not canceled and not trial and not billing_retry')
  expect(query.sql).toContain('initial.snapshot=2')
  expect(query.sql).toContain('active_at_start and (ended or ends_at<=at)')
  expect(query.params).toContain('2026-10-21T00:00:00Z')
  expect(query.params).toContain('2026-10-28T00:00:00Z')
  expect(query.sql).not.toContain('now()')
})

// Disposable local PostgreSQL only: exercise the report SQL rather than matching its text.
const integrationAddress = process.env.REVENUE_REPORT_TEST_DATABASE_URL
if (integrationAddress) {
  const url = new URL(integrationAddress)
  if (url.hostname !== '127.0.0.1' || url.port !== '55448') throw Error('Use disposable local PostgreSQL')
}
test.skipIf(!integrationAddress)('MRR separates renewal intent, currency and missing prices without counting trials or expired access', async () => {
  const { default: postgres } = await import('postgres')
  const client = postgres(integrationAddress!, { max: 1 })
  const fixtures: Array<{ id: string; product: string; amount: number | null; cancelled?: boolean;
    trial?: boolean; ended?: boolean; retry?: boolean; currency?: string; provider?: string; usd?: number; surface?: string; recurring?: number }> = [
    { id: 'weekly', product: 'mogging.pro.weekly', amount: 5 },
    { id: 'cancelled', product: 'mogging.pro.weekly', amount: 5, cancelled: true },
    { id: 'yearly', product: 'mogging.pro.yearly', amount: 120 },
    { id: 'trial', product: 'mogging.pro.weekly', amount: 0, trial: true },
    { id: 'expired', product: 'mogging.pro.weekly', amount: 5, ended: true },
    { id: 'retry', product: 'mogging.pro.weekly', amount: 5, retry: true },
    { id: 'foreign', product: 'mogging.pro.monthly', amount: 10, currency: 'EUR', usd: 11 },
    { id: 'stripe', product: 'mobile_subscription_monthly', amount: 10, provider: 'stripe' },
    { id: 'mobile-web', product: 'web_basic_monthly', amount: 13.49, recurring: 1499, surface: 'mobile_web', provider: 'stripe' },
  ]
  const run = async (input: typeof fixtures, report = sql`select * from revenue_subscription_mrr`) => {
    const compiled = dialect.sqlToQuery(sql`with fixtures as (
      select * from jsonb_to_recordset(${JSON.stringify(input)}::text::jsonb)
        as x(id text,product text,amount numeric,cancelled boolean,trial boolean,ended boolean,retry boolean,currency text,provider text,usd numeric,surface text,recurring numeric)
    ), subscription_facts as (
      select id,coalesce(provider,'revenuecat') as provider,id as subscription_id,product as product_id,
        amount,coalesce(currency,'USD') as currency,jsonb_strip_nulls(jsonb_build_object('store','APP_STORE','usd_amount',usd,'web_surface',surface,'recurring_unit_amount',recurring,'recurring_currency',case when recurring is not null then 'USD' end)) as properties,
        case when trial then 'trial_started' else 'subscription_started' end as event_name,
        '2026-10-20'::timestamp as occurred_at,'2026-10-20'::timestamp as received_at from fixtures
      union all
      select id || '-retry',coalesce(provider,'revenuecat'),id,product,0,coalesce(currency,'USD'),jsonb_build_object('store','APP_STORE'),
        'billing_issue_started','2026-10-21'::timestamp,'2026-10-21'::timestamp from fixtures where retry
    ), e as (select 'web'::text as platform, '{"flow_id":"legacy-desktop","device_platform":"desktop"}'::jsonb as properties),
    billing_history as (
      select *,null::text as transaction_id from subscription_facts
      union all select 'legacy-purchase','stripe',null,'evaluation',10,'USD','{"flow_id":"legacy-desktop"}'::jsonb,
        'one_time_purchase','2026-10-20'::timestamp,'2026-10-20'::timestamp,'pi_legacy'
      union all select 'legacy-refund','stripe',null,'evaluation',-5,'USD','{}'::jsonb,
        'subscription_refunded','2026-10-21'::timestamp,'2026-10-21'::timestamp,'pi_legacy'
    ),
    b as (select * from billing_history), revenue_reporting_history as (select * from b), revenue_reporting_period as (select * from b), subscription_snapshots as (
      select 0 as snapshot,'2026-10-31'::timestamp as at,coalesce(provider,'revenuecat') as provider,id as subscription_id,
        case when ended then '2026-10-25'::timestamp else '2026-11-20'::timestamp end as ends_at,
        coalesce(cancelled,false) as canceled,coalesce(ended,false) as ended from fixtures
    ), ${revenueReportCTEs(30,'2026-10-01T00:00:00Z','2026-10-31T00:00:00Z')}
    ${report}`)
    return client.unsafe(compiled.sql, compiled.params as Parameters<typeof client.unsafe>[1])
  }
  try {
    const rows = await run(fixtures)
    const usd = rows.find(r => r.source === 'Apple App Store' && r.currency === 'USD')!
    expect(Number(usd.renewing_subscriptions)).toBe(2)
    expect(Number(usd.renewing_mrr)).toBe(30)
    expect(Number(usd.cancelling_mrr)).toBe(20)
    expect(Number(usd.active_access_mrr)).toBe(70)
    expect(Number(usd.billing_retry_subscriptions)).toBe(1)
    expect(Number(rows.find(r => r.currency === 'EUR')!.renewing_mrr)).toBe(10)
    expect(Number(rows.find(r => r.currency === 'EUR')!.active_mrr_usd)).toBe(11)
    expect(Number(rows.find(r => r.channel === 'unknown_web')!.renewing_mrr)).toBe(10)
    expect(Number(rows.find(r => r.channel === 'mobile_web')!.renewing_mrr)).toBe(14.99)
    const channels = await run(fixtures, sql`select * from revenue_channels where currency='USD'`)
    expect(channels.find(row => row.channel === 'desktop_web')).toMatchObject({ gross: '10', refunds: '5', after_refunds: '5' })
    expect(channels.find(row => row.channel === 'unknown_web')).toMatchObject({ gross: '10' })
    expect(channels.find(row => row.channel === 'mobile_web')).toMatchObject({ gross: '13.49' })
    const incomplete = await run([...fixtures,{id:'unknown',product:'mogging.pro.monthly',amount:null}])
    const missing = incomplete.find(r => r.source === 'Apple App Store' && r.currency === 'USD')!
    expect(missing.renewing_mrr).toBeNull()
    expect(Number(missing.known_renewing_mrr)).toBe(30)
    expect(Number(missing.missing_price_subscriptions)).toBe(1)
  } finally { await client.end() }
})

test.skipIf(!integrationAddress)('daily subscription revenue separates first-time payers, trial conversions and recurring charges', async () => {
  const { default: postgres } = await import('postgres')
  const client = postgres(integrationAddress!, { max: 1 })
  const rows = [
    ['scan','scan-then-sub','one_time_purchase','2026-10-01',12],
    ['old','returning','subscription_started','2026-10-01',5],
    ['new','scan-then-sub','subscription_started','2026-10-27',10],
    ['retry','scan-then-sub','subscription_started','2026-10-27',10],
    ['renew','returning','subscription_renewed','2026-10-27',8],
    ['restart','returning','subscription_started','2026-10-27',3],
    ['trial','trial-ios','trial_converted','2026-10-27',7],
    ['missing-old','unknown-history','subscription_renewed','2026-10-27',6],
    ['unlinked',null,'subscription_started','2026-10-27',4],
    ['stripe-free','trial-stripe','trial_started','2026-10-25',0],
    ['stripe-paid','trial-stripe','subscription_renewed','2026-10-27',11],
    ['stripe-new','new-stripe','invoice_paid','2026-10-27',13],
    ['stripe-change','first-seen-upgrade','invoice_paid','2026-10-27',2],
    ['refund','scan-then-sub','subscription_refunded','2026-10-27',-10],
    ['missing-fx','renewal-fx','subscription_renewed','2026-10-28',9],
  ]
  try {
    const compiled = dialect.sqlToQuery(sql`with billing_history as (
      select id,case when id like 'stripe-%' then 'stripe' else 'revenuecat' end as provider,
        id as provider_event_id,event_name as provider_type,event_name,'production' as environment,
        account_id,null::text as external_user_id,
        case when id in ('stripe-free','stripe-paid') then 'stripe-trial-sub' else id end as subscription_id,
        case when id='retry' then 'new' else id end as transaction_id,
        'weekly' as product_id,
        case when id='stripe-change' then '{"billing_reason":"subscription_update"}'::jsonb else '{}'::jsonb end as properties,
        at as occurred_at,at as received_at,case when id='missing-fx' then 'EUR' else 'USD' end as currency,amount
      from jsonb_to_recordset(${JSON.stringify(rows.map(([id,account_id,event_name,at,amount]) => ({id,account_id,event_name,at,amount})))}::text::jsonb)
        as r(id text,account_id text,event_name text,at timestamp,amount numeric)
    ), purchase_order_history as (
      select distinct on (provider,transaction_id) *, 'account:' || account_id as customer,
        case when event_name='one_time_purchase' then 'other' else 'subscription' end as kind
      from billing_history where amount>0 and event_name in ('subscription_started','trial_converted','subscription_renewed','invoice_paid','one_time_purchase')
      order by provider,transaction_id,occurred_at,received_at,id
    ), ${revenueReportingCTEs('2026-10-27')}, ${revenueSubscriptionChargeCTE()}
    select occurred_at::date::text as day, currency, ${subscriptionChargeTotal('new')} as new_revenue,
      ${subscriptionChargeTotal('renewal')} as renewals, ${subscriptionChargeTotal('other')} as other
    from revenue_reporting_period left join revenue_subscription_charge_types using(id) group by 1,2`)
    const report = await client.unsafe(compiled.sql, compiled.params as Parameters<typeof client.unsafe>[1])
    expect(report.find(row => row.day === '2026-10-27' && row.currency === 'USD_TOTAL')).toMatchObject({
      new_revenue: '41', renewals: '14', other: '9',
    })
    expect(report.find(row => row.day === '2026-10-28' && row.currency === 'USD_TOTAL')).toMatchObject({ new_revenue: '0', renewals: null })
    expect(report.find(row => row.day === '2026-10-28' && row.currency === 'EUR')).toMatchObject({ renewals: '9' })
  } finally { await client.end() }
})

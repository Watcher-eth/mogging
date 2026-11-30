import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import type { AdminPayment } from './creator-types'
import { SubmissionPayoutSummary } from './submission-payout-summary'

function payment(id: string, amountCents: number, status: AdminPayment['status']): AdminPayment {
  return { id, amountCents, status, currency: 'USD', paymentOption: 'paypal', paidAt: '2026-10-14T12:00:00Z', createdAt: '2026-10-14T12:00:00Z', providerReference: id, hasReceipt: status === 'paid', creatorProfileId: 'creator', creatorName: 'Creator', creatorEmail: 'creator@example.com', submissionId: 'submission', submissionTitle: 'Video' }
}

test('rereview shows the new milestone minus actual settled payouts and links their receipts', () => {
  const html = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={4500} payments={[payment('first', 2275, 'paid')]} />)
  expect(html).toContain('Milestone total</dt><dd class="font-medium">$45.00')
  expect(html).toContain('Already paid</dt><dd class="font-medium">$22.75')
  expect(html).toContain('Additional to pay</dt><dd class="text-xl font-semibold tracking-tight">$22.25')
  expect(html).toContain('/api/admin/creator/payments/first/receipt')
})

test('rejected review shows zero additional payment while retaining paid history', () => {
  const html = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={4500} payments={[payment('first', 2275, 'paid')]} additionalToPayOverrideCents={0} />)
  expect(html).toContain('Additional to pay</dt><dd class="text-xl font-semibold tracking-tight">$0.00')
  expect(html).toContain('Already paid</dt><dd class="font-medium">$22.75')
  expect(html).toContain('/api/admin/creator/payments/first/receipt')
  expect(html).toContain('This rejected review creates no new payment.')
})

test('scheduled payouts are reserved separately and failed or cancelled payouts do not reduce the difference', () => {
  const html = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={6000} payments={[
    payment('first', 1000, 'paid'), payment('second', 1250, 'paid'),
    payment('pending', 500, 'pending'), payment('processing', 750, 'processing'),
    payment('failed', 6000, 'failed'), payment('cancelled', 6000, 'cancelled'),
  ]} />)
  expect(html).toContain('Already paid</dt><dd class="font-medium">$22.50')
  expect(html).toContain('Already scheduled</dt><dd class="font-medium">$12.50')
  expect(html).toContain('Additional to pay</dt><dd class="text-xl font-semibold tracking-tight">$25.00')
  expect(html).toContain('Paid history (2)')
  expect(html).not.toContain('/payments/failed/receipt')
})

test('paid history remains visible without an estimate and a lower milestone never creates a negative payout', () => {
  const payments = [payment('settled', 2275, 'paid')]
  const missing = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={null} payments={payments} />)
  expect(missing).toContain('Already paid</dt><dd class="font-medium">$22.75')
  expect(missing).toContain('Additional to pay</dt><dd class="text-xl font-semibold tracking-tight">—')
  const lower = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={2250} payments={payments} />)
  expect(lower).toContain('Additional to pay</dt><dd class="text-xl font-semibold tracking-tight">$0.00')
})

test('an automatic audience bonus is added to post earnings and total outstanding before any payout is requested', () => {
  const bonus = { ...payment('bonus', 1000, 'pending'), submissionId: null, bonusSprintId: 'campaign', bonusKey: 'audience:submission:1000', bonusNote: 'Audience excellence · General Looksmaxxing Content', paidAt: null }
  const html = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={3000} payments={[]} bonuses={[bonus]} />)
  expect(html).toContain('Audience excellence')
  expect(html).toContain('Added to balance')
  expect(html).toContain('+$10.00')
  expect(html).toContain('Total earnings including bonuses</dt><dd class="font-semibold">$40.00')
  expect(html).toContain('Additional to pay</dt><dd class="text-xl font-semibold tracking-tight">$40.00')
})

test('bonus payouts already paid or reserved are deducted once from combined earnings', () => {
  const bonus = { ...payment('bonus', 1000, 'pending'), submissionId: null, bonusSprintId: 'campaign', bonusKey: 'audience:submission:1000', bonusNote: 'Audience excellence', payoutRequestId: 'bundle' }
  const pending = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={3000} payments={[payment('base', 3000, 'paid')]} bonuses={[bonus]} />)
  expect(pending).toContain('Total earnings including bonuses</dt><dd class="font-semibold">$40.00')
  expect(pending).toContain('Already scheduled</dt><dd class="font-medium">$10.00')
  expect(pending).toContain('Additional to pay</dt><dd class="text-xl font-semibold tracking-tight">$0.00')
  const paid = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={3000} payments={[payment('base', 3000, 'paid')]} bonuses={[{ ...bonus, status: 'paid' }]} />)
  expect(paid).toContain('Already paid</dt><dd class="font-medium">$40.00')
  expect(paid).toContain('Additional to pay</dt><dd class="text-xl font-semibold tracking-tight">$0.00')
})


test('a qualifying unsaved review includes the automatic bonus in the total and additional earnings', () => {
  const html = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={3000} payments={[]} projectedBonuses={[{subject:'audience:submission',cents:1000,label:'Audience excellence'}]} />)
  expect(html).toContain('Audience excellence')
  expect(html).toContain('Automatically added on approval')
  expect(html).toContain('+$10.00')
  expect(html).toContain('Total earnings including bonuses</dt><dd class="font-semibold">$40.00')
  expect(html).toContain('Additional to pay</dt><dd class="text-xl font-semibold tracking-tight">$40.00')
  expect(html).not.toContain('Added to balance')
})

test('shows a provisional milestone independently of the amount payable while reach awaits verification', () => {
  const html = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={null} payments={[]} pendingReach={{ estimateCents: 400 }} />)
  expect(html).toContain('Estimated milestone total')
  expect(html).toContain('$4.00')
  expect(html).toContain('Awaiting verification')
  expect(html).toContain('Enter the missing or unreadable counts')

  const missing = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={null} payments={[]} pendingReach={{ estimateCents: null }} />)
  expect(missing).toContain('Awaiting analytics')

  const confirmed = renderToStaticMarkup(<SubmissionPayoutSummary totalCents={340} payments={[]} />)
  expect(confirmed).toContain('$3.40')
  expect(confirmed).not.toContain('Awaiting verification')
})

import { MissingPaymentData } from '@/components/creator/missing-payment-data'
import Link from 'next/link'
import styles from './money.module.css'
import { useRouter } from 'next/router'
import { useSession } from 'next-auth/react'
import { ArrowRight, Loader2, Wallet } from '@/components/ui/mogging-glyphs'
import useSWR from 'swr'
import { CreatorHeader, CreatorShell } from '@/components/creator/creator-shell'
import { StudioTabs, StudioTabContent } from '@/components/creator/studio-tabs'
import { PayoutInformation } from '@/components/creator/payout-information-form'
import { PiggyBank } from '@/components/creator/piggy-bank'
import { BundledPayoutControls } from '@/components/creator/bundled-payout-controls'
import type { CreatorMoneyData, CreatorMoneySubmission } from '@/components/creator/types'
import { apiGet } from '@/lib/api/client'
import {
  creatorBundlePlan,
  creatorMoneySummary,
  creatorMissingPaymentData,
  creatorPaymentLabel,
  creatorSubmissionSplit,
  hasCreatorPayoutMethod,
} from '@/lib/creator/money'
import { sprintMoney, sprintViews } from '@/lib/creator/sprints'
import { cn } from '@/lib/utils'
const tabs = [
  { value: 'wallet', label: 'Wallet' },
  { value: 'cashouts', label: 'Cashouts' },
  { value: 'earnings', label: 'Earnings' },
  { value: 'methods', label: 'Payout methods' },
]
export default function MoneyPage() {
  return (
    <CreatorShell>
      <MoneyContent />
    </CreatorShell>
  )
}
function MoneyContent() {
  const router = useRouter()
  const { data: session } = useSession()
  const dashboardKey = router.pathname === '/creator/money' ? '/api/creator?view=money' : '/api/creator'
  const { data, isLoading, error, mutate } = useSWR<CreatorMoneyData>(
    dashboardKey,
    apiGet,
  )
  const tab = tabs.some((item) => item.value === router.query.tab)
    ? String(router.query.tab)
    : 'wallet'
  const change = (value: string) => {
    void router.replace(
      {
        pathname: '/creator/money',
        query: value === 'wallet' ? {} : { tab: value },
      },
      undefined,
      { shallow: true },
    )
  }
  if (isLoading) return <Loader2 className="mx-auto my-16 animate-spin" />
  if (!data || error)
    return (
      <p role="alert">
        Could not load Money.{' '}
        <button className="text-[#00A8EF]" onClick={() => void mutate()}>
          Try again
        </button>
      </p>
    )
  const { cashouts, earnings, bonusEarnings, balanceCents, totalPaidCents, pendingReview, debtCents, overpaymentCents, unpaid } =
    creatorMoneySummary(data.submissions, data.payments)
  const ready = hasCreatorPayoutMethod(data.profile)
  const request = data.payoutRequests?.find(item => item.status === 'pending')
  const bundled = Boolean(data.profile?.bundledPayouts)
  const displayedBalance = debtCents ? -debtCents : request?.amountCents ?? (bundled ? creatorBundlePlan(data.submissions, data.payments).amountCents : balanceCents)
  return (
    <>
      <div className={styles.header}>
      <CreatorHeader
        eyebrow="Earnings & payments"
        title="Money"
        description="Your creator earnings and payouts."
        action={
          <div className="text-right">
            {request ? <p className="mb-1 text-xs text-zinc-500">Payout requested{debtCents ? ` · ${sprintMoney(request.amountCents)}` : ''}</p> : null}
            <p
              aria-label={
                ready
                  ? `Balance ${sprintMoney(displayedBalance)}`
                  : 'Select a payout method to view your balance'
              }
              className={cn(
                'text-4xl font-semibold tracking-[-0.05em] tabular-nums sm:text-6xl',
                !ready && 'select-none blur-md',
              )}
              aria-hidden={!ready}
            >
              {sprintMoney(displayedBalance)}
            </p>
            {overpaymentCents > 0 ? <p className="mt-2 max-w-xs text-xs text-zinc-500">Campaign correction · {sprintMoney(debtCents)} left to offset against submission earnings</p> : null}
            {!ready ? (
              <button
                onClick={() => change('methods')}
                className="mt-3 flex min-h-11 items-center gap-2 text-sm font-medium sm:justify-end text-[#00A8EF]"
              >
                Connect a payout method
                <ArrowRight className="size-4" />
              </button>
            ) : null}
          </div>
        }
      />
      </div>
      <MissingPaymentData data={data} />
      {data.incomingReferral ? <p className="creator-surface mb-5 px-5 py-4 text-sm leading-6 text-zinc-600">
        <strong className="font-medium text-zinc-900">Your creator invite split.</strong> You receive {100 - data.incomingReferral.percent}% of covered post earnings. {data.incomingReferral.name} receives {data.incomingReferral.percent}% when you’re paid.
      </p> : null}
      <StudioTabs value={tab} onChange={change} items={tabs}>
        <StudioTabContent value="wallet">
          <section className="creator-surface overflow-hidden">
            <div className="p-6 sm:p-8">
              <div className="grid min-h-52 place-items-center"><PiggyBank /></div>
              <BundledPayoutControls data={data} onSaved={mutate} />
              <button className="mt-6 text-sm text-[#00A8EF]" onClick={() => change('earnings')}>View earnings breakdown →</button>
            </div>
          </section>
        </StudioTabContent>
        <StudioTabContent value="cashouts">
          <p className="mb-5 text-sm text-zinc-500">{sprintMoney(totalPaidCents)} total paid</p>
          {cashouts.length ? (
            <div className="grid gap-3">
              {cashouts.map((payment) => {
                const submission = data.submissions.find(
                  (item) => item.id === payment.submissionId,
                )
                return (
                  <article
                    key={payment.id}
                    className="creator-surface flex flex-wrap items-center gap-4 p-5"
                  >
                    <Wallet className="size-8 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-sm font-semibold">
                        {payment.bonusNote || submission?.title || 'Creator payout'}
                      </h2>
                      <p className="mt-1 text-xs text-zinc-500">
                        {creatorPaymentLabel(payment.paymentOption)}
                        {payment.paidAt
                          ? ` · ${new Date(payment.paidAt).toLocaleDateString()}`
                          : ''}
                      </p>
                      {submission?.referralSharePercent && data.incomingReferral ? <p className="mt-1 text-xs text-zinc-600">Your {100 - submission.referralSharePercent}% portion · {data.incomingReferral.name} receives {submission.referralSharePercent}%</p> : null}
                      {submission?.postUrl ? (
                        <a
                          href={submission.postUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-block text-xs text-[#00A8EF]"
                        >
                          View video ↗
                        </a>
                      ) : null}
                    </div>
                    <strong className="text-lg tabular-nums">
                      {sprintMoney(payment.amountCents)}
                    </strong>
                    <span className="rounded-lg bg-[#29CE53] px-3 py-1 text-xs text-white">
                      Sent
                    </span>
                  </article>
                )
              })}
            </div>
          ) : (
            <Empty
              title="No cashouts yet"
              description="Completed payments for your approved videos will appear here."
            />
          )}
        </StudioTabContent>
        <StudioTabContent value="earnings">
          {bonusEarnings.map(payment => <article key={payment.id} className="creator-surface mb-3 flex items-center justify-between gap-4 p-5"><div><h2 className="text-sm font-semibold">{payment.bonusNote || 'Campaign bonus'}</h2><p className="mt-1 text-xs text-zinc-500">{payment.status === 'failed' ? 'Payment needs an admin retry' : payment.payoutRequestId ? 'Included in your payout request' : payment.creatorReferralAwardId ? 'Referral earnings · awaiting payment' : 'Approved bonus · awaiting payment'}</p></div><span className="shrink-0 text-sm font-semibold tabular-nums">{sprintMoney(payment.amountCents)}</span></article>)}
          <p className="mb-5 text-sm text-zinc-500">{earnings.length} posts awaiting payment · {pendingReview} in review</p>
          {earnings.length ? (
            <div className="grid gap-3">
              {earnings.map((submission) => {
                const payment = data.payments.find(
                  (item) => item.submissionId === submission.id && item.status !== 'paid' && item.status !== 'cancelled',
                )
                return (
                  <article key={submission.id} className="creator-surface p-5">
                    <div className="flex justify-between gap-4">
                      <div>
                        <h2 className="font-semibold">{submission.title}</h2>
                        <p className="mt-1 text-xs text-zinc-500">
                          {submission.platform} ·{' '}
                          {sprintViews(submission.adminViewCountThreshold || 0)}{' '}
                          verified views
                        </p>
                      </div>
                      <strong className="text-lg tabular-nums">
                        {sprintMoney((unpaid.get(submission.id) ?? 0))}
                      </strong>
                    </div>
                    <ReferralSplitBreakdown submission={submission} inviterName={data.incomingReferral?.name} />
                    <div className="mt-4 flex justify-between border-t border-zinc-100 pt-4 text-xs">
                      <span className="rounded-lg bg-[#f5f6f7] px-3 py-1 text-zinc-600">
                        {creatorMissingPaymentData(data.profile, [submission], data.payments) ? 'Missing Payment Data' : payment
                          ? payment.status === 'processing'
                            ? 'Processing'
                            : payment.status === 'failed'
                              ? 'Payment failed · team reviewing'
                              : payment.status === 'cancelled'
                                ? 'Payment cancelled · contact support'
                                : 'Payment scheduled'
                          : 'Approved · awaiting payment'}
                      </span>
                      {submission.postUrl ? (
                        <a
                          href={submission.postUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#00A8EF]"
                        >
                          View video ↗
                        </a>
                      ) : null}
                    </div>
                  </article>
                )
              })}
            </div>
          ) : bonusEarnings.length ? null : (
            <Empty
              title="No reviewed earnings yet"
              description="Eligible, approved videos will appear here until their payments are sent."
            />
          )}
        </StudioTabContent>
        <StudioTabContent value="methods">
          <PayoutInformation
            email={session?.user?.email || ''}
            dashboardKey={dashboardKey}
            onSaved={async () => change('wallet')}
          />
        </StudioTabContent>
      </StudioTabs>
    </>
  )
}

function ReferralSplitBreakdown({ submission, inviterName }: { submission: CreatorMoneySubmission; inviterName?: string }) {
  if (!submission.referralSharePercent) return null
  const { grossCents, shareCents, netCents } = creatorSubmissionSplit(submission)
  return <dl className="mt-4 space-y-1 rounded-xl bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
    {([
      ['Gross post earnings', grossCents],
      [`${inviterName || 'Inviting creator'} · ${submission.referralSharePercent}%`, shareCents],
      [`Your share · ${100 - submission.referralSharePercent}%`, netCents],
    ] as const).map(([label, cents]) => <div key={label} className="flex items-center justify-between gap-3">
      <dt>{label}</dt><dd className="shrink-0 tabular-nums">{sprintMoney(cents)}</dd>
    </div>)}
  </dl>
}
function Empty({ title, description }: { title: string; description: string }) {
  return (
    <div className="creator-surface grid min-h-56 place-items-center p-8 text-center">
      <div>
        <Wallet className="mx-auto mb-4 size-9" />
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-zinc-500">{description}</p>
        <Link
          href="/creator/sprints"
          className="mt-5 inline-block text-sm text-[#00A8EF]"
        >
          Explore campaigns →
        </Link>
      </div>
    </div>
  )
}

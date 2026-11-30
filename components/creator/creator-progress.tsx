import Link from 'next/link'
import { ChevronDown } from '@/components/ui/mogging-glyphs'
import type { CreatorProgressReport } from '@/lib/creator/progress-report'
import { sprintMoney } from '@/lib/creator/sprints'
import { CreatorConversionChart } from './creator-conversion-chart'
import { CreatorReferralsSection } from './creator-referrals'

const formatNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format
const maxScore = 1000

function CreatorScore({ score, reviewTarget }: { score: CreatorProgressReport['score']; reviewTarget: number }) {
  const total = score?.assessed ? score.total : 0
  const currentPosition = `${total / maxScore * 100}%`
  const reviewPosition = `${reviewTarget / maxScore * 100}%`

  return (
    <section aria-labelledby="creator-score-title" className="border-b border-zinc-100 pb-9 sm:pb-11">
      <div className="grid gap-6 sm:grid-cols-[1fr_minmax(0,1.1fr)] sm:items-center sm:gap-12">
        <div>
          <h2 id="creator-score-title" className="text-lg font-semibold tracking-tight">Creator score</h2>
          {score?.assessed ? (
            <p className="mt-3 text-[clamp(3.25rem,8vw,4.75rem)] font-medium leading-none tracking-[-0.065em] tabular-nums">
              {formatNumber(total)} <span className="text-lg font-normal tracking-tight text-zinc-500">/ 1,000</span>
            </p>
          ) : <p className="mt-3 text-2xl font-medium tracking-tight">Awaiting activity</p>}
        </div>
        <div>
          {score?.assessed ? (
            <div className="pt-7">
              <div className="relative h-3 rounded-full bg-zinc-100">
                <div className="h-full rounded-full bg-gradient-to-r from-sky-200 via-sky-400 to-[#009cde]"
                  role="meter" aria-labelledby="creator-score-title" aria-valuemin={0} aria-valuemax={maxScore} aria-valuenow={total}
                  style={{ width: currentPosition }} />
                <span aria-hidden="true" className="absolute top-full h-2.5 w-0.5 -translate-x-1/2 rounded-b-full bg-zinc-500" style={{ left: reviewPosition }} />
                <div aria-hidden="true" className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: currentPosition }}>
                  <span className="absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold leading-4 text-sky-800">You</span>
                  <span className="block size-4 rounded-full border-[3px] border-white bg-[#008bc8] shadow-sm ring-1 ring-sky-600/20" />
                </div>
              </div>
              <div className="relative mt-2 flex min-h-8 justify-between text-xs tabular-nums text-zinc-500">
                <span aria-hidden="true">0</span>
                <span className="absolute top-4 -translate-x-1/2 whitespace-nowrap text-center text-zinc-700" style={{ left: reviewPosition }}>
                  <span className="font-semibold">{formatNumber(reviewTarget)}</span> <span>review target</span>
                  <span className="sr-only"> for higher campaign rates</span>
                </span>
                <span aria-hidden="true">1,000</span>
              </div>
            </div>
          ) : null}
          <p className="mt-3 max-w-sm text-sm leading-6 text-zinc-500">{score?.assessed ? 'Your score is provisional while we validate paid conversions and profitability.' : 'Submit a post or invite a creator who submits one to start building your score.'}</p>
        </div>
      </div>
      {score?.assessed ? (
        <details className="group mt-4">
          <summary className="flex min-h-10 w-fit cursor-pointer list-none items-center gap-2 rounded-sm text-sm font-medium text-zinc-600 hover:text-zinc-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-500 [&::-webkit-details-marker]:hidden">
            Score breakdown <ChevronDown className="size-4 motion-safe:transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <dl className="grid gap-x-12 gap-y-3 pb-4 pt-3 sm:grid-cols-2">
            {score.components.map(component => (
              <div key={component.id} className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs leading-5">
                <dt className="text-zinc-600">{component.label}{component.status === 'provisional' ? <span className="ml-1 text-zinc-500">· provisional</span> : null}</dt>
                <dd className="tabular-nums text-zinc-950">{formatNumber(component.points)} / {component.maximum}</dd>
              </div>
            ))}
            {score.deductions > 0 ? <div className="flex justify-between gap-3 text-xs"><dt className="text-zinc-600">Deductions</dt><dd className="tabular-nums text-zinc-950">−{score.deductions}</dd></div> : null}
          </dl>
          <p className="text-xs leading-5 text-zinc-600">Approved posts in Detailed Analysis and Face Feature Comparison carry more campaign points. Qualifying posts from invited creators and approved posts submitted through Studio also add points.</p>
        </details>
      ) : null}
    </section>
  )
}

function CreatorPayoutTier({ unlocked, increasePercent, reviewTarget }: CreatorProgressReport['preferredPayout']) {
  return (
    <section aria-labelledby="payout-tier-title" className="border-b border-zinc-100 py-7 sm:py-9">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="payout-tier-title" className="text-lg font-semibold tracking-tight">Campaign payout tier</h2>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${unlocked ? 'bg-sky-50 text-sky-800' : 'bg-zinc-100 text-zinc-700'}`}>
          {unlocked ? 'Higher rates unlocked' : 'Standard rates'}
        </span>
      </div>
      <p className="mt-2 text-sm leading-6 text-zinc-600">
        {unlocked
          ? `You earn ${increasePercent}% more at each milestone on new submissions to eligible campaigns. Detailed Facial Analysis uses its standard rates.`
          : `Aim for ${formatNumber(reviewTarget)} points to be considered for ${increasePercent}% higher rates on eligible campaigns.`}
      </p>
      {unlocked ? (
        <Link href="/creator/sprints" className="mt-3 inline-block text-sm font-medium text-sky-700">See your campaign rates</Link>
      ) : (
        <ul className="mt-4 grid gap-x-6 gap-y-3 text-sm leading-6 text-zinc-600 sm:grid-cols-2">
          <li><strong className="font-medium text-zinc-900">Invite active creators.</strong> Refer people who submit posts.</li>
          <li><strong className="font-medium text-zinc-900">Drive conversions.</strong> Keep your creator link in bio and turn clicks into purchases.</li>
          <li><strong className="font-medium text-zinc-900">Build a consistent record.</strong> Submit original posts regularly and follow campaign requirements.</li>
          <li><strong className="font-medium text-zinc-900">Grow quality reach.</strong> Sustain a 40%+ Tier 1 audience across posts and build high verified views.</li>
          <li><strong className="font-medium text-zinc-900">Choose stronger formats.</strong> Get posts approved in Face Feature Comparison or Detailed Facial Analysis.</li>
        </ul>
      )}
    </section>
  )
}

export function CreatorProgress({ report }: { report: CreatorProgressReport }) {
  const stats = [
    { label: 'Link clicks', value: formatNumber(report.linkClicks) },
    { label: 'Direct conversions', value: formatNumber(report.directConversions), detail: 'Verified first purchases attributed to you' },
    { label: 'Referral earnings', value: sprintMoney(report.referralEarnedCents), detail: 'Bonuses from customer conversions' },
    { label: 'Analyses driven', value: formatNumber(report.analysesDriven), detail: 'Completed reports linked to your referrals' },
  ]
  return (
    <div className="mx-auto max-w-5xl pb-14">
      <h1 className="mb-9 text-3xl font-semibold tracking-[-0.045em] sm:mb-12 sm:text-4xl">Progress</h1>
      <CreatorScore score={report.score} reviewTarget={report.preferredPayout.reviewTarget} />
      {report.score ? <CreatorPayoutTier {...report.preferredPayout} /> : null}
      <section id="conversions" aria-labelledby="conversion-overview-title" className="scroll-mt-5 py-9 sm:py-11">
        <div className="mb-6 flex items-baseline justify-between gap-3 sm:mb-7">
          <h2 id="conversion-overview-title" className="text-lg font-semibold tracking-tight">Conversion overview</h2>
          <span className="text-xs text-zinc-500">All time</span>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-7 md:grid-cols-4 md:gap-x-8">
          {stats.map(({ label, value, detail }) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm font-medium text-zinc-700">{label}</dt>
              <dd className="mt-1.5 break-words text-3xl font-medium tracking-[-0.045em] tabular-nums sm:text-4xl">{value}</dd>
              {detail ? <dd className="mt-1 text-xs leading-5 text-zinc-500">{detail}</dd> : null}
            </div>
          ))}
        </dl>
        <CreatorConversionChart daily={report.dailyConversions} />
      </section>
      {report.score ? <CreatorReferralsSection /> : <section className="border-t border-zinc-100 pt-9 sm:pt-11"><h2 className="text-lg font-semibold tracking-tight">Creator referrals</h2><p className="mt-2 text-sm text-zinc-600"><Link href="/creator/setup" className="font-medium text-sky-700 underline underline-offset-4">Finish creator setup</Link> to get your personal invite link.</p></section>}
    </div>
  )
}

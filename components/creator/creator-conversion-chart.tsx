import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import type { CreatorProgressReport } from '@/lib/creator/progress-report'

const config = { conversions: { label: 'Conversions', color: '#00a8ef' } }
const shortDate = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', timeZone: 'UTC' })

export function CreatorConversionChartPlaceholder({ loading = false }: { loading?: boolean }) {
  return (
    <div className="relative grid h-48 place-items-center overflow-hidden rounded-xl border border-zinc-100 bg-zinc-50" aria-busy={loading || undefined}>
      <div aria-hidden="true" className={`absolute inset-x-6 inset-y-5 grid grid-rows-4 divide-y divide-zinc-200 ${loading ? 'motion-safe:animate-pulse' : ''}`}>
        <span /><span /><span /><span />
      </div>
      <p role={loading ? 'status' : undefined} className="relative m-4 bg-zinc-50 px-3 py-1 text-center text-sm text-zinc-600">
        {loading ? 'Loading conversions…' : 'Your first attributed purchase will appear here.'}
      </p>
    </div>
  )
}

export function CreatorConversionChart({ daily }: { daily: CreatorProgressReport['dailyConversions'] }) {
  const dayCount = daily.filter(day => day.conversions > 0).length
  return (
    <div className="mt-8 sm:mt-10">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium text-zinc-800">Daily conversions</h3>
        <span className="text-xs text-zinc-500">Last 30 days · UTC</span>
      </div>
      {dayCount > 0 ? (
        <ChartContainer config={config} className="h-48 w-full" aria-label="Daily first purchases attributed to your creator links">
          <LineChart data={daily} accessibilityLayer margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 4" />
            <XAxis dataKey="day" tickFormatter={day => shortDate.format(new Date(day))} interval="preserveStartEnd" minTickGap={28} axisLine={false} tickLine={false} tickMargin={8} />
            <YAxis allowDecimals={false} axisLine={false} tickLine={false} width={25} domain={[0, 'auto']} />
            <ChartTooltip content={<ChartTooltipContent labelFormatter={day => shortDate.format(new Date(day))} />} />
            <Line type="linear" dataKey="conversions" stroke="var(--color-conversions)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ChartContainer>
      ) : <CreatorConversionChartPlaceholder />}
    </div>
  )
}

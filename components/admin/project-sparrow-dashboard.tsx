import { useState } from 'react'
import type { ProjectSparrowReport, SparrowPlatform } from '@/lib/admin/project-sparrow'
import type { MetricRow } from '@/lib/admin/analytics'
import { AnalyticsChart, chartColors } from './analytics-chart'
import { AnalyticsSelect } from './analytics-select'
import { count, DataDetails, Notice, Panel, Stat, Table } from './analytics-ui'

const platforms: Record<SparrowPlatform, string> = { youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok' }
const connectionStatus = {
  connected: 'Available',
  synced: 'Nightly snapshot',
  studio: 'Studio snapshot',
  unconfigured: 'Connection needed',
  unavailable: 'API unavailable',
  no_data: 'No metrics returned',
}
const platformOptions = Object.entries(platforms).map(([value, label]) => ({ value, label }))
const trendMetrics = { views: 'Daily views', watchMinutes: 'Daily watch minutes', netFollowers: 'Daily net followers' } as const
const colors = [chartColors.blue, chartColors.violet, chartColors.green, chartColors.orange, chartColors.ink]
type Account = ProjectSparrowReport['accounts'][number]

function observedTotal(values: (number | null | undefined)[]) {
  const available = values.filter((value): value is number => value != null)
  return { value: available.length ? available.reduce((sum, value) => sum + value, 0) : null, coverage: available.length }
}

function AccountTrends({ accounts, days }: { accounts: Account[]; days: number }) {
  const [metric, setMetric] = useState<keyof typeof trendMetrics>('views')
  const byDay = new Map<string, MetricRow>()
  const series = accounts.flatMap(({ handle, platform, social }, index) => {
    const observations = social.daily.filter(row => row[metric] != null)
    if (!observations.length) return []
    const key = `${platform}:${handle}`
    for (const row of observations) {
      const day = byDay.get(row.day) ?? { day: row.day }
      day[key] = row[metric]
      byDay.set(row.day, day)
    }
    return [{ key, label: `@${handle}`, color: colors[index % colors.length] }]
  })
  const rows = [...byDay.values()].sort((a, b) => String(a.day).localeCompare(String(b.day)))
  return <Panel title="Growth over time" description="Daily provider observations by account"
    action={<AnalyticsSelect label="Trend metric" value={metric} onChange={value => setMetric(value as keyof typeof trendMetrics)}
      options={Object.entries(trendMetrics).map(([value, label]) => ({ value, label }))} />}
    note="Missing dates remain blank in the source table. The chart connects observations and may span reporting gaps. The dates represent provider reporting days.">
    {series.length ? <>
      <AnalyticsChart title={trendMetrics[metric]} rows={rows} metrics={series} days={days} granularity="daily" timeZone="UTC" fitToData />
      <DataDetails><Table rows={rows} columns={['day', ...series.map(item => item.key)]} /></DataDetails>
    </> : <Notice>No daily observations for this metric and period.</Notice>}
  </Panel>
}

function PostPerformance({ accounts }: { accounts: Account[] }) {
  const [platform, setPlatform] = useState<SparrowPlatform>(() => accounts.find(account => account.social.posts.length)?.platform ?? 'youtube')
  const posts = accounts.filter(account => account.platform === platform).flatMap(({ social, handle }) =>
    social.posts.map(post => ({ ...post, handle }))).sort((a, b) => (b.views ?? -1) - (a.views ?? -1))
  const period = platform === 'youtube' ? 'Activity during the selected period, up to 25 posts per channel'
    : platform === 'instagram' ? 'Lifetime metrics on Reels returned by Meta, up to 12 per profile'
      : 'Lifetime metrics on videos published in the selected period, using recent videos and Studio snapshots'
  return <Panel title="Post and script performance" description={period}
    action={<AnalyticsSelect label="Post platform" value={platform} onChange={value => setPlatform(value as SparrowPlatform)}
      options={platformOptions} />}
    note="Script labels require a verified platform post ID and final export hash. Watch depth and engagement describe the observed post and depend on its distribution, age, and audience.">
    {posts.length ? <Table rows={posts.map(post => ({
      account: `@${post.handle}`, post: post.title, script: post.script?.label ?? null, platform_id: post.id,
      views: post.views, engaged_views: post.engagedViews ?? null, watch_minutes: post.watchMinutes ?? null,
      avg_watch_seconds: post.averageWatchSeconds ?? null, avg_viewed_percent: post.averageViewedPercent ?? null,
      release: post.releaseMode ?? null, reach: post.reach ?? null, likes: post.likes ?? null, comments: post.comments ?? null,
      shares: post.shares ?? null, saves: post.saves ?? null, followers_gained: post.followersGained ?? null,
    }))} columns={['account', 'post', 'script', 'views', ...(platform === 'youtube' ? ['engaged_views'] : []),
      'watch_minutes', 'avg_watch_seconds', ...(platform === 'instagram' ? [] : ['avg_viewed_percent']),
      'shares', 'likes', 'comments', ...(platform === 'youtube' ? [] : ['saves']),
      ...(platform === 'instagram' ? ['release', 'reach'] : []), 'followers_gained', 'platform_id']} />
      : <Notice>No post metrics are available for {platforms[platform]} in this period.</Notice>}
  </Panel>
}

const summaryMetrics = [
  { key: 'views', title: 'Views', note: 'Platform-reported views', read: (account: Account) => account.social.metrics.views, fullPeriod: true },
  { key: 'watch_minutes', title: 'Watch minutes', note: 'Account-level watch time', read: (account: Account) => account.social.metrics.watchMinutes, fullPeriod: true },
  { key: 'subscribers_or_followers', title: 'Subscribers and followers', note: 'Latest account counts', read: (account: Account) => account.social.metrics.followers },
  { key: 'tracked_bio_visits', title: 'Tracked bio visits', note: 'Tagged website entries', read: (account: Account) => account.attribution?.entries },
  { key: 'paid_checkout_visits', title: 'Visits with paid checkout', note: 'Verified Stripe outcomes', read: (account: Account) => account.attribution?.paid_entries },
] as const

function summarize(accounts: Account[], reportingStart: string) {
  return summaryMetrics.map(metric => ({
    ...metric,
    ...observedTotal(accounts.map(account => 'fullPeriod' in metric && account.socialStart !== reportingStart ? null : metric.read(account))),
  }))
}

export default function ProjectSparrowDashboard({ report, days }: { report?: ProjectSparrowReport; days: number }) {
  const [platform, setPlatform] = useState('all')
  if (!report) return <Notice>Owned distribution data is unavailable.</Notice>
  const { accounts, socialStart, socialEnd } = report
  const selected = platform === 'all' ? accounts : accounts.filter(account => account.platform === platform)
  const windowLabel = socialStart === socialEnd ? socialStart : `${socialStart} to ${socialEnd}`
  const attributionWindow = days === 1 ? 'Last 24 hours' : `Last ${days} days`
  const headline = summarize(accounts, socialStart)
  const platformRows = [{ value: 'all', label: 'All platforms' }, ...platformOptions].map(({ value, label }) => {
    const matching = value === 'all' ? accounts : accounts.filter(account => account.platform === value)
    const metrics = value === 'all' ? headline : summarize(matching, socialStart)
    return {
      platform: label,
      accounts: matching.length,
      views_reporting: `${metrics[0].coverage}/${matching.length}`,
      watch_time_reporting: `${metrics[1].coverage}/${matching.length}`,
      ...Object.fromEntries(metrics.map(metric => [metric.key, metric.value])),
    }
  })

  return <>
    <div className="admin-stats-grid">
      {headline.filter(metric => metric.key !== 'paid_checkout_visits').map(({ key, title, value, coverage, note }) => <Stat key={key} title={title} value={count(value)}
        note={`${note} · ${coverage}/${accounts.length} accounts reporting`} />)}
    </div>
    <Panel title="Platform totals" description={`Social reporting period · ${windowLabel}`}
      note="Views and watch time include accounts with available totals for the full selected period. Platforms count views differently. Subscriber and follower counts are current snapshots and may include the same person on multiple accounts. Bio visits and paid checkout visits use the rolling website attribution window.">
      {days > 30 && <p className="mb-4 text-sm text-[#73777d]">Instagram provides up to 30 days of account Insights. See the shorter Instagram period under Account performance.</p>}
      <Table rows={platformRows} columns={['platform', 'views', 'views_reporting', 'watch_minutes', 'watch_time_reporting',
        'subscribers_or_followers', 'tracked_bio_visits', 'paid_checkout_visits', 'accounts']} />
    </Panel>
    <Panel title="Account performance" description="Social activity, audience size and website outcomes by account"
      action={<AnalyticsSelect label="Account platform" value={platform} onChange={setPlatform}
        options={[{ value: 'all', label: 'All platforms' }, ...platformOptions]} />}
      note="Social activity uses complete reporting days. A dash indicates unavailable data. The account connection status refers to platform analytics. Observed daily views show the sum for dates with data. Full-period totals require complete coverage. Website attribution can be available independently.">
      <Table rows={selected.map(({ platform, handle, socialStart: start, social, attribution }) => ({
        account: `@${handle}`, platform: platforms[platform], connection: connectionStatus[social.status],
        reporting_from: start, observed_daily_views: social.metrics.observedViews ?? null, days_with_views: social.metrics.viewDays ?? null,
        shares: social.metrics.shares ?? null, subscribers_gained: social.metrics.subscribersGained ?? null, views: social.metrics.views ?? null, engaged_views: social.metrics.engagedViews ?? null,
        watch_minutes: social.metrics.watchMinutes ?? null, subscribers_or_followers: social.metrics.followers ?? null,
        net_change: social.metrics.netFollowers ?? null, reach: social.metrics.reach ?? null, profile_link_taps: social.metrics.profileLinkTaps ?? null,
        tracked_bio_visits: attribution?.entries ?? null, paid_checkout_visits: attribution?.paid_entries ?? null,
      }))} columns={['account', 'platform', 'views', 'watch_minutes', 'subscribers_or_followers', 'tracked_bio_visits', 'paid_checkout_visits',
        'observed_daily_views', 'days_with_views', 'connection', 'reporting_from', 'engaged_views', 'shares', 'subscribers_gained', 'net_change', 'reach', 'profile_link_taps']} />
    </Panel>
    <AccountTrends accounts={selected} days={days} />
    <Panel title="Bio link attribution" description={`Tracked website activity · ${attributionWindow}`}
      note="Tagged visits use the account’s campaign and platform tags. Store clicks, analysis opens, and verified paid Stripe checkouts are joined by landing ID within seven days. Native profile taps and website visits cover different parts of the funnel.">
      {selected.length > 0 && selected.every(account => !account.attribution) && <Notice>Website attribution could not be loaded.</Notice>}
      <Table rows={selected.map(({ platform, handle, campaign, attribution }) => ({
        account: `${platforms[platform]} · @${handle}`, campaign,
        tracked_bio_visits: attribution?.entries ?? null,
        visits_with_store_click: attribution?.store_click_entries ?? null,
        visits_opening_analysis: attribution?.analysis_entries ?? null,
        paid_checkout_visits: attribution?.paid_entries ?? null,
      }))} columns={['account', 'tracked_bio_visits', 'visits_with_store_click', 'visits_opening_analysis', 'paid_checkout_visits', 'campaign']} />
    </Panel>
    <PostPerformance accounts={accounts} />
  </>
}

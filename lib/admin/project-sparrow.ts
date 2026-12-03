import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { audienceCTEs, customerEvent } from './audience'
import { loadOwnedObservations, type OwnedObservation } from './owned-observations'
import { performanceDay } from './creator-performance'

const accounts = [
  { platform: 'youtube', handle: 'MogLabsStudio', id: 'UCSBY2_tjblNukrKcVk_FVnQ' },
  { platform: 'youtube', handle: 'MorphiusInc', id: 'UCBze2UjiO-WlzmvvI1e607w' },
  { platform: 'instagram', handle: 'mogginglabs', id: '17841456995532191' },
  { platform: 'instagram', handle: 'moggingcom', id: '17841443384359751' },
  { platform: 'instagram', handle: 'ascendwithmogging', id: '17841424189103849' },
  { platform: 'tiktok', handle: 'matheomaxxing', id: 'matheomaxxing' },
  { platform: 'tiktok', handle: 'natemogs', id: 'natemogs' },
] as const

const campaignFor = (account: Account) =>
  (account.platform === 'tiktok' && account.handle === 'matheomaxxing' && process.env.SPARROW_TIKTOK_BIO_CAMPAIGN?.trim())
  || `owned_bio_${account.platform}_${account.handle.toLowerCase()}`

type AttributionRow = {
  campaign: string; entries: number; store_click_entries: number; analysis_entries: number; paid_entries: number
}
export type SparrowPlatform = typeof accounts[number]['platform']
export type SparrowDay = {
  day: string
  views: number | null
  watchMinutes: number | null
  netFollowers: number | null
  engagedViews?: number | null
  shares?: number | null
  subscribersGained?: number | null
}
export type SparrowPost = {
  id: string
  title: string
  views: number | null
  engagedViews?: number | null
  watchMinutes?: number | null
  averageWatchSeconds?: number | null
  averageViewedPercent?: number | null
  shares?: number | null
  saves?: number | null
  followersGained?: number | null
  reach?: number | null
  likes?: number | null
  comments?: number | null
  releaseMode?: 'trial' | 'regular'
  script?: { label: string; exportSha256: string }
}
type SocialMetrics = {
  observedViews?: number | null
  viewDays?: number
  shares?: number | null
  subscribersGained?: number | null
  views?: number | null
  engagedViews?: number | null
  watchMinutes?: number | null
  reach?: number | null
  profileLinkTaps?: number | null
  followers?: number | null
  netFollowers?: number | null
}
type SocialResult = {
  status: 'connected' | 'synced' | 'studio' | 'unconfigured' | 'unavailable' | 'no_data'
  metrics: SocialMetrics
  daily: SparrowDay[]
  posts: SparrowPost[]
}

export type ProjectSparrowReport = {
  socialStart: string; socialEnd: string
  accounts: Array<{
    handle: string; platform: SparrowPlatform; campaign: string; socialStart: string
    attribution: AttributionRow | null; social: SocialResult
  }>
}

export function sparrowAttributionQuery(days: number, now: Date, roster: readonly Account[] = accounts) {
  const start = new Date(now.getTime() - days * 86_400_000).toISOString()
  const end = now.toISOString()
  const keys = sql.join(roster.map(account => sql`(${campaignFor(account)}::text, ${account.platform}::text)`), sql`,`)
  return sql`with ${audienceCTEs()}, campaigns(campaign, source) as (values ${keys}),
    entries as materialized (
      select distinct on (a.properties->>'landing_id')
        a.properties->>'landing_id' as landing_id, c.campaign, a.occurred_at
      from analytics_events a
      join campaigns c on c.campaign = a.properties->>'utm_campaign' and c.source = a.properties->>'utm_source'
      where a.environment = 'production' and a.platform = 'web' and a.event_name = 'landing_viewed'
        and a.occurred_at >= ${start}::timestamp and a.occurred_at < ${end}::timestamp
        and a.properties->>'path' = '/' and nullif(a.properties->>'landing_id','') is not null
        and ${customerEvent('a')}
      order by a.properties->>'landing_id', a.occurred_at, a.event_id
    ), outcomes as materialized (
      select a.properties->>'landing_id' as landing_id, a.occurred_at,
        a.event_name = 'app_store_redirected' and a.platform = 'web'
          and coalesce(a.properties->>'placement','') not in ('automatic_iphone','iphone_handoff') as store_click,
        a.event_name = 'page_viewed' and a.platform = 'web' and a.properties->>'path' = '/analysis' as analysis_open,
        a.event_name = 'checkout_completed' and a.platform = 'server' and a.source = 'stripe_verified'
          and a.properties->>'status' = 'paid'
          and case when jsonb_typeof(a.properties->'price') = 'number' then (a.properties->>'price')::numeric > 0 else false end as paid
      from analytics_events a
      where a.environment = 'production' and a.occurred_at >= ${start}::timestamp and a.occurred_at < ${end}::timestamp
        and a.event_name in ('app_store_redirected','page_viewed','checkout_completed')
        and a.properties->>'landing_id' in (select landing_id from entries)
        and ${customerEvent('a')}
    ), matched as (
      select e.campaign, e.landing_id, bool_or(o.store_click) as store_click,
        bool_or(o.analysis_open) as analysis_open, bool_or(o.paid) as paid
      from entries e left join outcomes o on o.landing_id = e.landing_id
        and o.occurred_at >= e.occurred_at and o.occurred_at < e.occurred_at + interval '7 days'
      group by e.campaign, e.landing_id
    )
    select c.campaign, count(m.landing_id)::int as entries,
      count(*) filter(where m.store_click)::int as store_click_entries,
      count(*) filter(where m.analysis_open)::int as analysis_entries,
      count(*) filter(where m.paid)::int as paid_entries
    from campaigns c left join matched m on m.campaign = c.campaign group by c.campaign`
}

const credentialsSchema = z.record(z.string(), z.record(z.string(), z.unknown()))
const youtubeCredential = z.object({ client_id: z.string().min(1), client_secret: z.string().optional(), refresh_token: z.string().min(1) })
const instagramCredential = z.object({ token: z.string().min(1), version: z.string().regex(/^v\d+\.0$/) })

function readCredentials() {
  if (!process.env.SPARROW_SOCIAL_CREDENTIALS) return {}
  return credentialsSchema.parse(JSON.parse(process.env.SPARROW_SOCIAL_CREDENTIALS))
}

const value = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null

async function readJson<T>(url: string | URL, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3_500) })
  if (!response.ok) throw new Error(`Platform API HTTP ${response.status}`)
  return response.json()
}

function platformGet<T>(url: string, query: Record<string, string>, token: string) {
  return readJson<T>(url + '?' + new URLSearchParams(query), { headers: { Authorization: `Bearer ${token}` } })
}

type Account = { platform: SparrowPlatform; handle: string; id: string }

function registeredAccounts(snapshots: z.infer<typeof nativeReportsSchema>): Account[] {
  try {
    const handles = [...new Set([...Object.keys(readCredentials().tiktok ?? {}), ...Object.keys(snapshots)])]
      .filter(handle => !accounts.some(account => account.platform === 'tiktok' && account.handle === handle) && /^[a-z0-9_.]{2,24}$/.test(handle))
    return [...accounts, ...handles.map(handle => ({ platform: 'tiktok' as const, handle, id: handle }))]
  } catch {
    return [...accounts]
  }
}
const nullableMetric = z.number().finite().nonnegative().nullable().optional()
const nativeReportsSchema = z.record(z.string(), z.object({
  daily: z.array(z.object({
    day: z.string().date(),
    views: nullableMetric,
    watchMinutes: nullableMetric,
    netFollowers: z.number().finite().nullable().optional(),
  })).max(90).default([]),
  posts: z.array(z.object({
    id: z.string().regex(/^\d+$/), day: z.string().date(), title: z.string().min(1).max(200),
    views: nullableMetric, watchMinutes: nullableMetric, averageWatchSeconds: nullableMetric,
    averageViewedPercent: nullableMetric, shares: nullableMetric, saves: nullableMetric, followersGained: nullableMetric,
  })).max(40).default([]),
}))

function readTikTokStudio(): z.infer<typeof nativeReportsSchema> {
  try { return nativeReportsSchema.parse(JSON.parse(process.env.SPARROW_TIKTOK_STUDIO ?? '{}')) }
  catch { return {} }
}

function readNativeTikTok(report: z.infer<typeof nativeReportsSchema>[string] | undefined, start: string, end: string) {
  const inWindow = (row: { day: string }) => row.day >= start && row.day <= end
  const daily: SparrowDay[] = [...new Map(report?.daily.filter(inWindow).map(row => [row.day, row])).values()]
    .map(({ day, views, watchMinutes, netFollowers }) => ({ day, views: views ?? null, watchMinutes: watchMinutes ?? null, netFollowers: netFollowers ?? null }))
  return { daily, posts: report?.posts.filter(inWindow) ?? [] }
}

function completeTotal(days: SparrowDay[], key: 'views' | 'watchMinutes' | 'netFollowers' | 'engagedViews' | 'shares' | 'subscribersGained', start: string, end: string) {
  if (days.length !== (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1 || days.some(day => day[key] == null)) return null
  return days.reduce((total, day) => total + (day[key] ?? 0), 0)
}

function mergeTikTokStudio(social: SocialResult, report: z.infer<typeof nativeReportsSchema>[string] | undefined, start: string, end: string): SocialResult {
  const studio = readNativeTikTok(report, start, end)
  if (!studio.daily.length && !studio.posts.length) return social
  const posts = new Map<string, SparrowPost>(social.posts.map(post => [post.id, post]))
  for (const { id, title, views, watchMinutes, averageWatchSeconds, averageViewedPercent, shares, saves, followersGained } of studio.posts) {
    const live = posts.get(id)
    posts.set(id, { id, title: live?.title ?? title, views: live?.views ?? views ?? null, shares: live?.shares ?? shares,
      watchMinutes, averageWatchSeconds, averageViewedPercent, saves, followersGained })
  }
  return { status: social.status === 'connected' ? 'connected' : 'studio', daily: studio.daily, posts: [...posts.values()], metrics: { ...social.metrics,
    views: completeTotal(studio.daily, 'views', start, end),
    watchMinutes: completeTotal(studio.daily, 'watchMinutes', start, end),
    netFollowers: completeTotal(studio.daily, 'netFollowers', start, end),
  } }
}
type YouTubeReport = { rows?: unknown[][]; columnHeaders?: { name: string }[] }

function youtubeRows(report: YouTubeReport | null) {
  return (report?.rows ?? []).map(row => Object.fromEntries(
    (report?.columnHeaders ?? []).map((header, index) => [header.name, row[index]]),
  ))
}

function completeDifference(gained: unknown, lost: unknown) {
  const additions = value(gained), removals = value(lost)
  return additions == null || removals == null ? null : additions - removals
}

const optional = <T>(request: Promise<T>) => request.catch(() => null)

async function youtubeSocial(account: Account, config: unknown, start: string, end: string) {
  const credential = youtubeCredential.parse(config)
  const { access_token: token } = await readJson<{ access_token: string }>('https://oauth2.googleapis.com/token', {
    method: 'POST', body: new URLSearchParams({
      client_id: credential.client_id, ...(credential.client_secret ? { client_secret: credential.client_secret } : {}),
      refresh_token: credential.refresh_token, grant_type: 'refresh_token',
    }),
  })
  const query = (options: Record<string, string>) => optional(platformGet<YouTubeReport>(
    'https://youtubeanalytics.googleapis.com/v2/reports',
    { ids: `channel==${account.id}`, startDate: start, endDate: end, ...options }, token,
  ))
  const metrics = 'views,estimatedMinutesWatched,subscribersGained,subscribersLost'
  const [totals, trends, ranked, profile, engaged] = await Promise.all([
    query({ metrics }),
    query({ dimensions: 'day', metrics, sort: 'day' }),
    query({ dimensions: 'video', metrics: 'views,engagedViews,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,shares,subscribersGained', sort: '-views', maxResults: '25' }),
    optional(platformGet<{ items?: { statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean } }[] }>(
      'https://www.googleapis.com/youtube/v3/channels', { part: 'statistics', id: account.id }, token)),
    query({ metrics: 'engagedViews' }),
  ])
  const total = youtubeRows(totals)[0]
  const subscribers = profile?.items?.[0]?.statistics
  const videoRows = youtubeRows(ranked).filter(row => typeof row.video === 'string' && /^[\w-]{11}$/.test(row.video))
  const titles = videoRows.length ? await optional(platformGet<{ items?: { id: string; snippet?: { title?: string } }[] }>(
    'https://www.googleapis.com/youtube/v3/videos', { part: 'snippet', id: videoRows.map(row => row.video).join(',') }, token)) : null
  const titleById = new Map(titles?.items?.map(item => [item.id, item.snippet?.title]))
  return {
    available: Boolean(totals || trends || ranked || engaged || profile),
    metrics: {
      views: value(total?.views), watchMinutes: value(total?.estimatedMinutesWatched),
      engagedViews: value(youtubeRows(engaged)[0]?.engagedViews),
      followers: subscribers?.subscriberCount && subscribers.hiddenSubscriberCount !== true ? value(Number(subscribers.subscriberCount)) : null,
      netFollowers: completeDifference(total?.subscribersGained, total?.subscribersLost),
    },
    daily: youtubeRows(trends).flatMap(row => typeof row.day === 'string' ? [{
      day: row.day, views: value(row.views), watchMinutes: value(row.estimatedMinutesWatched),
      netFollowers: completeDifference(row.subscribersGained, row.subscribersLost),
    }] : []),
    posts: videoRows.map(row => ({
      id: row.video as string, title: titleById.get(row.video as string) ?? String(row.video),
      views: value(row.views), engagedViews: value(row.engagedViews), watchMinutes: value(row.estimatedMinutesWatched),
      averageWatchSeconds: value(row.averageViewDuration), averageViewedPercent: value(row.averageViewPercentage),
      shares: value(row.shares), followersGained: value(row.subscribersGained),
    })),
  }
}

type MetaInsight = { name: string; total_value?: { value: unknown }; values?: { end_time?: string; value: unknown }[] }
type MetaMedia = { id: string; caption?: string; timestamp: string; media_product_type: string }

async function instagramSocial(account: Account, config: unknown, start: string, end: string) {
  const { token, version } = instagramCredential.parse(config)
  const root = `https://graph.facebook.com/${version}/`
  const get = <T>(edge: string, params: Record<string, string>) => optional(platformGet<T>(root + edge, params, token))
  const until = new Date(Date.parse(end) + 86_400_000).toISOString().slice(0, 10)
  const insights = (metric: string, metric_type: string) => get<{ data?: MetaInsight[] }>(`${account.id}/insights`, {
    metric, period: 'day', metric_type, since: start, until,
  })
  const [views, reach, taps, trend, profile, media] = await Promise.all([
    insights('views', 'total_value'), insights('reach', 'total_value'), insights('profile_links_taps', 'total_value'),
    // Some Graph versions only support views as a period total.
    insights('views', 'time_series'),
    get<{ followers_count?: number }>(account.id, { fields: 'followers_count' }),
    get<{ data?: MetaMedia[] }>(`${account.id}/media`, { fields: 'id,caption,timestamp,media_product_type', limit: '50' }),
  ])
  const reels = (media?.data ?? []).filter(item => {
    const stamp = Date.parse(item.timestamp)
    const day = Number.isFinite(stamp) ? performanceDay(new Date(stamp)) : null
    return item.media_product_type === 'REELS' && day != null && day >= start && day <= end
  })
  // Limit account fan-out and keep the request within a single timeout window.
  const posts = await Promise.all(reels.slice(0, 12).map(async reel => {
    const read = (metric: string) => get<{ data?: MetaInsight[] }>(`${reel.id}/insights`, { metric })
    const coreMetrics = ['views', 'ig_reels_video_view_total_time', 'ig_reels_avg_watch_time', 'shares', 'saved']
    const [records, follows] = await Promise.all([read(coreMetrics.join(',')), read('follows')])
    const core = records?.data ?? (await Promise.all(coreMetrics.map(read))).flatMap(result => result?.data ?? [])
    const observations = [...core, ...(follows?.data ?? [])]
    const metric = (name: string) => {
      const row = observations.find(item => item.name === name)
      return value(row?.total_value?.value ?? row?.values?.[0]?.value)
    }
    const watch = metric('ig_reels_video_view_total_time'), average = metric('ig_reels_avg_watch_time')
    return { id: reel.id, title: reel.caption?.split('\n')[0].slice(0, 150) || reel.id,
      views: metric('views'), watchMinutes: watch == null ? null : watch / 60_000,
      averageWatchSeconds: average == null ? null : average / 1000, shares: metric('shares'),
      saves: metric('saved'), followersGained: metric('follows'),
    }
  }))
  return {
    available: Boolean(views || reach || taps || trend || profile || media),
    metrics: { views: value(views?.data?.[0]?.total_value?.value), reach: value(reach?.data?.[0]?.total_value?.value),
      profileLinkTaps: value(taps?.data?.[0]?.total_value?.value), followers: value(profile?.followers_count) },
    daily: (trend?.data?.[0]?.values ?? []).flatMap(({ end_time, value: views }) => {
      const stamp = end_time ? Date.parse(end_time) : NaN
      if (!Number.isFinite(stamp)) return []
      const day = new Date(stamp - 86_400_000).toISOString().slice(0, 10)
      return day < start || day > end ? [] : [{ day, views: value(views), watchMinutes: null, netFollowers: null }]
    }),
    posts,
  }
}

const tiktokCredential = z.object({ token: z.string().min(1), open_id: z.string().min(1) })

async function tiktokSocial(config: unknown, start: string, end: string) {
  const { token, open_id } = tiktokCredential.parse(config)
  const root = 'https://open.tiktokapis.com/v2/'
  const profile = await platformGet<{ data?: { user?: { open_id: string; follower_count?: number } } }>(
    root + 'user/info/', { fields: 'open_id,follower_count' }, token)
  if (profile.data?.user?.open_id !== open_id) throw new Error('Unexpected TikTok account')
  type Item = { id: string; title?: string; video_description?: string; create_time: number; view_count?: number; share_count?: number }
  const report = await optional(readJson<{ data?: { videos?: Item[] } }>(root + 'video/list/?fields=id,title,video_description,create_time,view_count,share_count', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ max_count: 20 }),
  }))
  return {
    available: true,
    metrics: { followers: value(profile.data.user.follower_count) },
    daily: [],
    posts: (report?.data?.videos ?? []).flatMap(item => {
      if (!Number.isFinite(item.create_time)) return []
      const day = performanceDay(new Date(item.create_time * 1000))
      if (!day || day < start || day > end) return []
      return [{ id: item.id, title: item.title || item.video_description?.split('\n')[0].slice(0, 150) || item.id,
        views: value(item.view_count), shares: value(item.share_count) }]
    }),
  }
}

const scriptMapSchema = z.record(z.string(), z.object({
  label: z.string().trim().min(1).max(140),
  exportSha256: z.string().regex(/^[a-f0-9]{64}$/),
}))

function readScriptMap(): z.infer<typeof scriptMapSchema> {
  try { return scriptMapSchema.parse(JSON.parse(process.env.SPARROW_CREATIVE_MAP ?? '{}')) }
  catch { return {} }
}

async function readSocial(account: Account, start: string, end: string): Promise<SocialResult> {
  const empty = { metrics: {}, daily: [], posts: [] }
  try {
    const config = readCredentials()[account.platform]?.[account.handle.toLowerCase()]
    if (config == null) return { status: 'unconfigured', ...empty }
    const { available, metrics, daily, posts } = account.platform === 'youtube' ? await youtubeSocial(account, config, start, end)
      : account.platform === 'instagram' ? await instagramSocial(account, config, start, end)
        : await tiktokSocial(config, start, end)
    const observed = Object.values(metrics).some(metric => metric != null) || daily.length > 0 || posts.length > 0
    return { status: observed ? 'connected' : available ? 'no_data' : 'unavailable', metrics, daily,
      posts }
  } catch (error) {
    console.error('Project Sparrow platform report unavailable', account.platform, account.handle, error instanceof Error ? error.name : 'Unknown error')
    return { status: 'unavailable', ...empty }
  }
}

function mergeOwnedObservation(social: SocialResult, snapshot: OwnedObservation | undefined, start: string, end: string): SocialResult {
  if (!snapshot) return social
  const inside = ({ day }: { day: string }) => day >= start && day <= end
  const dailyByDay = new Map<string, SparrowDay>()
  for (const day of snapshot.daily.filter(inside)) {
    dailyByDay.set(day.day, { ...day, views: day.views ?? null, watchMinutes: day.watchMinutes ?? null, netFollowers: null })
  }
  for (const day of social.daily) {
    const previous = dailyByDay.get(day.day)
    dailyByDay.set(day.day, { ...previous, ...day, views: day.views ?? previous?.views ?? null,
      watchMinutes: day.watchMinutes ?? previous?.watchMinutes ?? null })
  }
  const daily = [...dailyByDay.values()].sort((a, b) => a.day.localeCompare(b.day))
  const period = snapshot.periods?.find(period => period.start === start && period.end === end)
  const viewedDays = daily.filter(day => day.views != null)
  const posts = new Map<string, SparrowPost>()
  for (const post of snapshot.posts.filter(inside)) posts.set(post.id, { ...post, views: post.views ?? null })
  for (const live of social.posts) {
    const fallback = posts.get(live.id)
    posts.set(live.id, { ...fallback, ...Object.fromEntries(Object.entries(live).filter(([, value]) => value != null)),
      id: live.id, title: live.title, views: live.views ?? fallback?.views ?? null })
  }
  const observed = !!period || daily.length > 0 || posts.size > 0 || snapshot.followers != null
  return {
    status: social.status === 'connected' || !observed ? social.status : 'synced',
    daily,
    posts: [...posts.values()],
    metrics: {
      ...social.metrics,
      followers: social.metrics.followers ?? snapshot.followers,
      views: social.metrics.views ?? period?.views ?? completeTotal(daily, 'views', start, end),
      engagedViews: social.metrics.engagedViews ?? period?.engagedViews ?? completeTotal(daily, 'engagedViews', start, end),
      watchMinutes: social.metrics.watchMinutes ?? period?.watchMinutes ?? completeTotal(daily, 'watchMinutes', start, end),
      reach: social.metrics.reach ?? period?.reach,
      profileLinkTaps: social.metrics.profileLinkTaps ?? period?.profileLinkTaps,
      shares: period?.shares ?? completeTotal(daily, 'shares', start, end),
      subscribersGained: period?.subscribersGained ?? completeTotal(daily, 'subscribersGained', start, end),
      observedViews: viewedDays.length ? viewedDays.reduce((sum, row) => sum + (row.views ?? 0), 0) : null,
      viewDays: viewedDays.length,
    },
  }
}

export async function getProjectSparrowReport(days: number, now: Date): Promise<ProjectSparrowReport> {
  const today = performanceDay(now)!
  const dateBefore = (offset: number) => new Date(Date.parse(today) - offset * 86_400_000).toISOString().slice(0, 10)
  const socialStart = dateBefore(days), metaStart = dateBefore(Math.min(days, 30)), socialEnd = dateBefore(1)
  const scripts = readScriptMap()
  const snapshots = readTikTokStudio()
  const roster = registeredAccounts(snapshots)
  const [attribution, social, observations] = await Promise.all([
    db.transaction(async tx => {
      await tx.execute(sql`set transaction read only`)
      await tx.execute(sql`set local statement_timeout = '8s'`)
      return await tx.execute<AttributionRow>(sparrowAttributionQuery(days, now, roster))
    }).catch(error => {
      console.error('Project Sparrow attribution unavailable', error instanceof Error ? error.name : 'Unknown error')
      return []
    }),
    Promise.all(roster.map(account => readSocial(account, account.platform === 'instagram' ? metaStart : socialStart, socialEnd))),
    loadOwnedObservations().catch(() => []),
  ])
  return {
    socialStart, socialEnd,
    accounts: roster.map(({ platform, handle }, index) => {
      const campaign = campaignFor(roster[index])
      const start = platform === 'instagram' ? metaStart : socialStart
      const live = platform === 'tiktok' ? mergeTikTokStudio(social[index], snapshots[handle], start, socialEnd) : social[index]
      const activity = mergeOwnedObservation(live, observations.find(row => row.account === `${platform}:${handle.toLowerCase()}`), start, socialEnd)
      return { platform, handle, campaign, socialStart: platform === 'instagram' ? metaStart : socialStart, attribution: attribution.find(row => row.campaign === campaign) ?? null,
        social: { ...activity, posts: activity.posts.map(post => ({ ...post,
          script: scripts[`${platform}:${post.id}`],
        })) } }
    }),
  }
}

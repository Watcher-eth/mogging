import { readdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { ownedObservation, type OwnedObservation } from '../../lib/admin/owned-observations'

const publisher = resolve(process.env.MOG_SOCIAL_PUBLISHER ?? '/Users/watcher/Desktop/mogging/outputs/youtube-launch')
const now = new Date()
const pacificDate = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
const daysAgo = (days: number) => pacificDate(new Date(now.getTime() - days * 86_400_000))
const input = async (path: string) => {
  const file = Bun.file(path)
  return await file.exists() ? await file.json() : undefined
}
const files = async (dir: string, pattern: RegExp) => (await readdir(dir).catch(() => []))
  .filter(file => pattern.test(file)).sort().map(file => resolve(dir, file))
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
const measure = (value: unknown, divisor: number) => { const found = number(value); return found == null ? undefined : found / divisor }
const checked = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= daysAgo(90) && day < daysAgo(0)
type Daily = OwnedObservation['daily'][number]
type Post = OwnedObservation['posts'][number]
type Columns = Record<string, unknown>

function fromStudio(day: string, row: Columns): Daily {
  return { day, views: number(row.views), engagedViews: number(row.engagedViews),
    reach: number(row.uniqueReach), watchMinutes: measure(row.watchHours, 1 / 60),
    averageWatchSeconds: number(row.averageViewDurationSeconds ?? row.averageViewSeconds ?? row.avgSeconds),
    averageViewedPercent: number(row.averagePercentageViewed ?? row.avgPct),
    stayedToWatchPercent: number(row.stayedToWatchPercentage ?? row.stayedToWatchPct),
    shares: number(row.shares), subscribersGained: number(row.subscribersGained) }
}

const youtubeRoot = resolve(publisher, '.youtube-private')
const youtubeStudio = await Promise.all((await files(resolve(youtubeRoot, 'analytics'), /^studio-\d{4}-\d{2}-\d{2}\.json$/)).map(input))
async function youtube(channel: 'moglabs' | 'morphius', account: OwnedObservation['account'], channelId: string) {
  const daily = new Map<string, Daily>()
  const posts = new Map<string, Post>()
  const label = channel === 'moglabs' ? 'MogLabs' : 'Morphius'
  let followers: number | undefined
  const remember = (row: Daily) => {
    if (!checked(row.day)) return
    const available = Object.fromEntries(Object.entries(row).filter(([, value]) => value != null))
    daily.set(row.day, { ...daily.get(row.day), ...available } as Daily)
  }
  for (const report of youtubeStudio) {
    const rows = report?.daily?.[label] ?? report?.calendar?.[label]
    const headers = report?.dateColumns ?? report?.calendarColumns
    if (Array.isArray(rows) && Array.isArray(headers) && headers[0] === 'datePacific') {
      for (const row of rows) remember(fromStudio(row[0], Object.fromEntries(headers.map((name, i) => [name, row[i]]))))
    }
    const date = report?.reviewDatePacific
    if (typeof date === 'string' && (checked(date) || date === daysAgo(0))) {
      const previous = new Date(Date.parse(date) - 86_400_000)
      const key = previous.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).toLowerCase().replace(' ', '')
      const values = report.channelActivity?.[key]?.[channel]
      if (Array.isArray(values) && Array.isArray(report.columns))
        remember(fromStudio(previous.toISOString().slice(0, 10), Object.fromEntries(report.columns.map((name: string, i: number) => [name, values[i]]))))
    }
  }
  for (const path of await files(resolve(youtubeRoot, 'analytics', channel), /^\d{4}-\d{2}-\d{2}\.json$/)) {
    const report = await input(path)
    if (report?.target !== channel) continue
    for (const row of report.rows ?? []) {
      if (!/^[\w-]{11}$/.test(row.remote_id) || !/^[a-f0-9]{64}$/.test(row.sha256) || !row.publishDatePacific) continue
      const values = row.lifetimeCounters ?? {}
      const observed = (value: unknown) => typeof value === 'string' && /^\d+$/.test(value) ? number(Number(value)) : undefined
      posts.set(row.remote_id, { id: row.remote_id, title: String(row.title ?? row.remote_id).slice(0, 160), day: row.publishDatePacific,
        views: observed(values.viewCount), likes: observed(values.likeCount), comments: observed(values.commentCount) })
    }
  }

  const analytics = await input(resolve(youtubeRoot, channel + '-analytics.json'))
  const credential = analytics ?? await input(resolve(youtubeRoot, channel + '.json'))
  if (credential?.client_id && credential?.refresh_token) try {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', body: new URLSearchParams({
        client_id: credential.client_id, ...(credential.client_secret ? { client_secret: credential.client_secret } : {}),
        refresh_token: credential.refresh_token, grant_type: 'refresh_token',
      }), signal: AbortSignal.timeout(15_000), redirect: 'error',
    })
    const { access_token: token } = await response.json()
    if (!response.ok || !token) throw new Error('token unavailable')
    const get = async (url: string, query: Record<string, string>) => {
      const response = await fetch(url + '?' + new URLSearchParams(query), {
        headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15_000), redirect: 'error',
      })
      return response.ok ? await response.json() : null
    }
    const identity = await get('https://www.googleapis.com/youtube/v3/channels', { mine: 'true', part: 'id,statistics' })
    const profile = identity?.items?.find((item: { id: string }) => item.id === channelId)
    if (!profile) throw new Error('channel identity unavailable')
    if (!profile.statistics?.hiddenSubscriberCount) followers = number(Number(profile.statistics?.subscriberCount))
    const query = (metrics: string) => get('https://youtubeanalytics.googleapis.com/v2/reports', {
      ids: 'channel==' + channelId, startDate: daysAgo(90), endDate: daysAgo(1), dimensions: 'day', metrics,
    })
    const reports = analytics ? await Promise.all([
      query('views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,shares,subscribersGained'),
      query('engagedViews'),
    ]) : []
    if (!analytics) console.error(`${account}: using Studio observations for daily analytics.`)
    for (const report of reports) for (const row of report?.rows ?? []) {
      const metrics = Object.fromEntries(report.columnHeaders.map(({ name }: { name: string }, i: number) => [name, row[i]]))
      remember({ ...fromStudio(row[0], metrics), watchMinutes: number(metrics.estimatedMinutesWatched),
        averageWatchSeconds: number(metrics.averageViewDuration) })
    }
  } catch { console.error(`${account}: YouTube Analytics grant unavailable, using verified Studio observations.`) }
  else console.error(`${account}: no local analytics-only grant, using verified Studio observations.`)
  return { account, collectedAt: now.toISOString(), followers, daily: [...daily.values()], posts: [...posts.values()].slice(-100) }
}

const metaRoot = resolve(publisher, '.instagram-private')
async function instagram(handle: string, profileId: string, account: OwnedObservation['account']): Promise<OwnedObservation> {
  const dir = handle === 'mogginglabs' ? metaRoot : resolve(metaRoot, handle)
  const posts = new Map<string, Post>()
  for (const path of await files(resolve(dir, 'analytics'), /^\d{4}-\d{2}-\d{2}\.json$/)) {
    const report = await input(path)
    if (report?.profileId !== profileId) continue
    for (const row of report.rows ?? []) {
      if (row.profileId !== profileId || !/^\d+$/.test(row.reel?.id) || !/^[a-f0-9]{64}$/.test(row.sha256) || !row.values) continue
      const v = row.values
      posts.set(row.reel.id, {
        id: row.reel.id, title: String(row.title ?? row.episode).slice(0, 160),
        day: pacificDate(new Date(row.reel.timestamp)), releaseMode: row.releaseMode,
        views: number(v.views), reach: number(v.reach), comments: number(v.comments), likes: number(v.likes),
        shares: number(v.shares), saves: number(v.saved), followersGained: number(v.follows),
        watchMinutes: measure(v.ig_reels_video_view_total_time, 60_000),
        averageWatchSeconds: measure(v.ig_reels_avg_watch_time, 1000),
      })
    }
  }
  const own = await input(resolve(dir, 'connection.json'))
  const credential = own ?? (handle === 'ascendwithmogging' ? await input(resolve(metaRoot, 'moggingcom/connection.json')) : undefined)
  const daily: Daily[] = []
  const periods: NonNullable<OwnedObservation['periods']> = []
  let verified = false
  let followers: number | undefined
  if (credential?.token && /^v\d+\.0$/.test(credential.version)) try {
    const get = async (path: string, query: Record<string, string>) => {
      const response = await fetch(`https://graph.facebook.com/${credential.version}/${path}?` + new URLSearchParams(query), {
        headers: { Authorization: 'Bearer ' + credential.token }, signal: AbortSignal.timeout(15_000), redirect: 'error',
      })
      const result = await response.json()
      if (!response.ok || result.error) throw Error(`Meta HTTP ${response.status} / ${result.error?.code ?? '?'}${result.error?.error_subcode ? '/' + result.error.error_subcode : ''}`)
      return result
    }
    const profile = await get(profileId, { fields: 'id,username,followers_count' })
    if (profile.id !== profileId || profile.username?.toLowerCase() !== handle) throw Error('profile identity mismatch')
    verified = true
    followers = number(profile.followers_count)
    const read = (metric: string, kind: string, since: string) =>
      get(profileId + '/insights', { metric, period: 'day', metric_type: kind, since, until: daysAgo(0) })
    const settled = (metric: string, kind: string, since: string) => read(metric, kind, since).catch(() => null)
    const [data, ...windows] = await Promise.all([
      settled('views', 'time_series', daysAgo(29)),
      ...[1, 7, 14, 30].map(async days => {
        const start = daysAgo(days)
        const [views, reach, taps] = await Promise.all(['views', 'reach', 'profile_links_taps'].map(metric => settled(metric, 'total_value', start)))
        const total = (report: { data?: { total_value?: { value?: number } }[] } | null) => number(report?.data?.[0]?.total_value?.value)
        return { start, end: daysAgo(1), views: total(views), reach: total(reach), profileLinkTaps: total(taps) }
      }),
    ])
    periods.push(...windows.filter(p => p.views != null || p.reach != null || p.profileLinkTaps != null))
    for (const item of data?.data?.[0]?.values ?? []) {
      if (!item.end_time || !Number.isFinite(Date.parse(item.end_time))) continue
      const day = pacificDate(new Date(Date.parse(item.end_time) - 1))
      if (checked(day)) daily.push({ day, views: number(item.value) })
    }
  } catch (error) {
    console.error(`${account}: ${error instanceof Error ? error.message.replaceAll(credential.token, '[redacted]') : 'Meta unavailable'}.`)
  }
  return { account, collectedAt: now.toISOString(), followers, daily, periods, posts: verified ? [...posts.values()].slice(-100) : [] }
}

const snapshots: OwnedObservation[] = await Promise.all([
  youtube('moglabs', 'youtube:moglabsstudio', 'UCSBY2_tjblNukrKcVk_FVnQ'),
  youtube('morphius', 'youtube:morphiusinc', 'UCBze2UjiO-WlzmvvI1e607w'),
  instagram('mogginglabs', '17841456995532191', 'instagram:mogginglabs'),
  instagram('moggingcom', '17841443384359751', 'instagram:moggingcom'),
  instagram('ascendwithmogging', '17841424189103849', 'instagram:ascendwithmogging'),
])
const native = await input(resolve(publisher, 'analytics', '.owned-distribution-native.json'))
for (const row of native ?? []) if (['tiktok:matheomaxxing', 'tiktok:natemogs'].includes(row.account)) snapshots.push(row)

const tokenPath = process.env.SPARROW_SYNC_TOKEN_FILE ?? '/Users/watcher/.codex/worktrees/studio-recent-presets/moggingnew/.local/owned-distribution-sync-token'
const check = process.argv.includes('--check')
const token = check ? '' : (await Bun.file(tokenPath).text()).trim()
let failed = false
for (const raw of snapshots) {
  const parsed = ownedObservation.safeParse(raw)
  if (!parsed.success) {
    failed = true
    console.error(`${raw.account}: invalid observation fields: ${parsed.error.issues.map(issue => issue.path.join('.')).join(', ')}`)
    continue
  }
  const snapshot = parsed.data
  if (snapshot.followers == null && !snapshot.posts.length && !snapshot.daily.length && !snapshot.periods?.length) continue
  if (!check) {
    const result = await fetch('https://www.mogging.com/api/cron/owned-distribution-sync', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot), redirect: 'error', signal: AbortSignal.timeout(25_000),
    })
    if (!result.ok) {
      failed = true
      console.error(`${snapshot.account}: sync returned HTTP ${result.status}`)
      continue
    }
  }
  console.log(`${snapshot.account}: ${snapshot.daily.length} daily rows, ${snapshot.posts.length} posts, ${snapshot.periods?.length ?? 0} account periods, audience ${snapshot.followers == null ? 'unavailable' : 'available'}`)
}
if (failed) process.exitCode = 1

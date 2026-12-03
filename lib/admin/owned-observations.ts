import { Redis } from '@upstash/redis'
import { z } from 'zod'

export const ownedKeys = [
  'youtube:moglabsstudio', 'youtube:morphiusinc', 'instagram:mogginglabs',
  'instagram:moggingcom', 'instagram:ascendwithmogging', 'tiktok:matheomaxxing', 'tiktok:natemogs',
] as const
const metric = z.number().finite().nonnegative().nullish()
const date = z.string().date()
const numbers = z.object({
  views: metric, engagedViews: metric, watchMinutes: metric, reach: metric, subscribersGained: metric,
  shares: metric, likes: metric, comments: metric, saves: metric, averageWatchSeconds: metric,
  averageViewedPercent: metric, stayedToWatchPercent: metric, followersGained: metric,
}).strict()

export const ownedObservation = z.object({
  account: z.enum(ownedKeys),
  collectedAt: z.string().datetime(),
  followers: metric,
  periods: z.array(numbers.extend({ start: date, end: date, profileLinkTaps: metric })).max(5).optional(),
  daily: z.array(numbers.extend({ day: date })).max(90),
  posts: z.array(numbers.extend({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,30}$/),
    title: z.string().trim().min(1).max(160), day: date,
    releaseMode: z.enum(['trial', 'regular']).optional(),
  })).max(100),
}).strict()
export type OwnedObservation = z.infer<typeof ownedObservation>

let redis: Redis | undefined
function store() {
  const { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token } = process.env
  return url && token ? redis ??= new Redis({ url, token }) : undefined
}

const key = (account: string) => 'owned-distribution:v1:' + account
export async function loadOwnedObservations() {
  const rows = await store()?.mget<unknown[]>(...ownedKeys.map(key)) ?? []
  return rows.flatMap(row => {
    const parsed = ownedObservation.safeParse(row)
    return parsed.success ? [parsed.data] : []
  })
}

export async function saveOwnedObservation(snapshot: OwnedObservation) {
  const client = store()
  if (!client) throw new Error('Owned distribution storage is unavailable')
  await client.set(key(snapshot.account), snapshot, { ex: 30 * 86_400 })
}

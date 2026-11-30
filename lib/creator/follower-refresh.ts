import { and, eq, sql } from 'drizzle-orm'
import { getTikTokUserInfo } from '@/lib/auth/tiktok-api'
import { db, schema } from '@/lib/db'
import { fetchInstagramFollowers } from './referral-placement'
import { getCreatorTikTokAccessToken } from './service'
import { followersFromOAuth } from './tiktok-anchor'
import { fetchTikTokFollowers } from './tiktok-followers'

export async function refreshCreatorFollowers() {
  // Claim first so overlapping cron runs do not check the same accounts.
  const lastCheck = sql`greatest(a.follower_refresh_attempted_at,
    case when a.followers->>'source' in ('oauth', 'public', 'manual')
      then (a.followers->>'checkedAt')::timestamptz at time zone 'UTC' end,
    '-infinity'::timestamp)`
  const claimed = await db.execute<{ id: string; handle: string; platform: 'tiktok' | 'instagram'; user_id: string; connection_method: string; attempted: string }>(sql`
    with due as (
      select a.id, p.user_id
      from creator_social_accounts a
      join creator_profiles p on p.id = a.creator_profile_id
      where p.auth_status <> 'suspended' and a.status = 'approved'
        and a.platform in ('tiktok', 'instagram') and a.handle is not null
        and ${lastCheck} <= (now() at time zone 'UTC') - interval '1 month'
      order by ${lastCheck}, a.id limit 24 for update of a skip locked
    )
    update creator_social_accounts a
      set follower_refresh_attempted_at = now() at time zone 'UTC'
      from due where a.id = due.id
      returning a.id, a.handle, a.platform, a.connection_method, due.user_id,
        (a.follower_refresh_attempted_at at time zone 'UTC')::text as attempted
  `)
  const accounts = schema.creatorSocialAccounts
  let refreshed = 0
  for (let start = 0; start < claimed.length; start += 8) {
    await Promise.all(claimed.slice(start, start + 8).map(async account => {
      const token = account.platform === 'tiktok' && account.connection_method === 'oauth'
        ? await getCreatorTikTokAccessToken(account.user_id, account.id) : null
      const oauth = token
        ? await getTikTokUserInfo(token, ['follower_count'], AbortSignal.timeout(4000))
          .then(result => followersFromOAuth(result.data?.user)).catch(() => null)
        : null
      const followers = oauth ?? (account.platform === 'tiktok'
        ? await fetchTikTokFollowers(account.handle) : await fetchInstagramFollowers(account.handle))
      if (!followers) return
      const saved = await db.update(accounts).set({ followers }).where(and(
        eq(accounts.id, account.id),
        eq(accounts.handle, account.handle),
        eq(accounts.platform, account.platform),
        sql`coalesce((${accounts.followers}->>'checkedAt')::timestamptz < ${account.attempted}::timestamptz, true)`,
      )).returning({ id: accounts.id })
      refreshed += saved.length
    }))
  }
  return { checked: claimed.length, refreshed }
}

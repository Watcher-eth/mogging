import { eq, sql } from 'drizzle-orm'
import { db, schema } from '@/lib/db'
import { getAgeBucket } from '@/lib/appearance/types'

const ageBounds = { '18-24': [18, 24], '25-34': [25, 34], '35-44': [35, 44], '45+': [45, 120] } as const
export type SkinAgeComparison = {
  age: number | null
  group?: string
  counts?: { younger: number; same: number; older: number }
}

export async function readSkinAgeComparison(userId: string): Promise<SkinAgeComparison> {
  const [profile] = await db.select({ age: schema.users.age }).from(schema.users).where(eq(schema.users.id, userId))
  const age = profile?.age ?? null
  const band = age !== null && age >= 18 && age <= 120 ? getAgeBucket(age) : null
  if (!band) return { age: null }

  const [min, max] = ageBounds[band]
  const [counts] = await db.execute<NonNullable<SkinAgeComparison['counts']>>(sql`
    with recent as (
      select distinct on (p.user_id) u.age as actual_age,
        (a.metrics #>> '{webReportV2,skinAgeYears}')::int as skin_age
      from photos p
      join analyses a on a.photo_id = p.id
      join users u on u.id = p.user_id
      where u.age between ${min} and ${max}
        and u.id <> ${userId} and not u.analytics_internal
        and p.source = 'user' and p.photo_type = 'face' and a.status = 'complete'
        and a.created_at >= now() - interval '90 days'
        and a.metrics #>> '{webReportV2,skinAgeYears}' ~ '^(1[89]|[2-9][0-9]|100)$'
      order by p.user_id, a.created_at desc, a.id desc
    )
    select count(*) filter (where skin_age < actual_age)::int as younger,
      count(*) filter (where skin_age = actual_age)::int as same,
      count(*) filter (where skin_age > actual_age)::int as older
      from recent having count(*) >= 30
  `)
  return { age, group: band.replace('-', '–'), counts }
}

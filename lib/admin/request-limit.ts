import { sql } from 'drizzle-orm'
import type { NextApiResponse } from 'next'
import { ApiError } from '@/lib/api/http'
import { db } from '@/lib/db'

export function enforceAdminUnlockLimit(email: string, res: NextApiResponse) {
  return enforceAdminLimit(email, res, 5, 900, 'Too many admin password attempts. Try again in 15 minutes.')
}

export function enforceAdminReportLimit(email: string, res: NextApiResponse, report: string) {
  return enforceAdminLimit(`report:${report}:${email}`, res, 30, 60, 'Too many report requests. Try again in a minute.')
}

async function enforceAdminLimit(
  key: string,
  res: NextApiResponse,
  limit: number,
  windowSeconds: number,
  message: string,
) {
  // Keep one Postgres counter per authorized account and scope, independent of Redis.
  const [bucket] = await db.execute<{ attempts: number; reset: number }>(sql`
    INSERT INTO admin_unlock_attempts (admin_email, attempts, reset_at)
    VALUES (${key}, 1, now() + ${windowSeconds} * interval '1 second')
    ON CONFLICT (admin_email) DO UPDATE SET
      attempts = CASE
        WHEN admin_unlock_attempts.reset_at <= now() THEN 1
        ELSE LEAST(admin_unlock_attempts.attempts + 1, ${limit + 1})
      END,
      reset_at = CASE
        WHEN admin_unlock_attempts.reset_at <= now() THEN EXCLUDED.reset_at
        ELSE admin_unlock_attempts.reset_at
      END
    RETURNING attempts, ceil(extract(epoch FROM reset_at))::float8 AS reset
  `)
  res.setHeader('RateLimit-Limit', String(limit))
  res.setHeader('RateLimit-Remaining', String(Math.max(limit - bucket.attempts, 0)))
  res.setHeader('RateLimit-Reset', String(bucket.reset))
  if (bucket.attempts > limit) {
    throw new ApiError(429, message, 'rate_limited')
  }
}

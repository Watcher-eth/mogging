import type { NextApiRequest, NextApiResponse } from 'next'
import { and, eq, gte } from 'drizzle-orm'
import { z } from 'zod'
import { getRequestUserId } from '@/lib/auth/mobile-session'
import { ApiError, handleApiError, json, methodNotAllowed } from '@/lib/api/http'
import { enforceRateLimit } from '@/lib/api/rateLimit'
import { db, schema } from '@/lib/db'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(value + 'T12:00:00Z')
  return Number.isFinite(+date) && date.toISOString().startsWith(value) &&
    date.getTime() > Date.now() - 400 * 86_400_000 && date.getTime() < Date.now() + 90 * 86_400_000
})
const task = z.object({ day, taskKey: z.string().regex(/^[a-zA-Z0-9._:-]{1,150}$/) })
const payload = z.discriminatedUnion('action', [
  z.object({ action: z.literal('set'), task: task.extend({ completed: z.boolean() }) }),
  z.object({ action: z.literal('import'), tasks: z.array(task).max(400) }),
])

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  try {
    if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res, ['GET', 'POST'])
    const userId = await getRequestUserId(req, res)
    if (!userId) throw new ApiError(401, 'Sign in to sync your Protocol')
    await enforceRateLimit(req, res, { key: 'member_protocol_tasks', limit: 120, windowMs: 60_000 })

    if (req.method === 'GET') {
      const since = new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10)
      const rows = await db.select({ day: schema.memberProtocolTasks.day, taskKey: schema.memberProtocolTasks.taskKey,
        completedAt: schema.memberProtocolTasks.completedAt }).from(schema.memberProtocolTasks)
        .where(and(eq(schema.memberProtocolTasks.userId, userId), gte(schema.memberProtocolTasks.day, since)))
      return json(res, 200, { tasks: rows.map(({ completedAt, ...row }) => ({ ...row, completed: completedAt !== null })) })
    }

    const input = payload.parse(req.body)
    const table = schema.memberProtocolTasks
    if (input.action === 'set') {
      const { day, taskKey, completed } = input.task
      const completedAt = completed ? new Date() : null
      await db.insert(table).values({ userId, day, taskKey, completedAt }).onConflictDoUpdate({
        target: [table.userId, table.day, table.taskKey], set: { completedAt },
      })
    } else if (input.tasks.length) {
      // An old local copy must never override a choice already synced by another device.
      await db.insert(table).values(input.tasks.map(task => ({ ...task, userId, completedAt: new Date(task.day + 'T00:00:00Z') })))
        .onConflictDoNothing()
    }
    return json(res, 200, { ok: true })
  } catch (error) { return handleApiError(error, res) }
}

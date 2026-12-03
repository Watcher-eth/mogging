import { timingSafeEqual } from 'node:crypto'
import type { NextApiRequest, NextApiResponse } from 'next'
import { ownedObservation, saveOwnedObservation } from '@/lib/admin/owned-observations'

export const config = { api: { bodyParser: { sizeLimit: '128kb' } }, maxDuration: 15 }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).end()
  }
  const token = process.env.SPARROW_SYNC_TOKEN?.trim()
  const received = Buffer.from(req.headers.authorization ?? '')
  const expected = Buffer.from(`Bearer ${token ?? ''}`)
  if (!token || received.length !== expected.length || !timingSafeEqual(received, expected)) return res.status(401).end()
  const result = ownedObservation.safeParse(req.body)
  if (!result.success || Date.parse(result.data.collectedAt) > Date.now() + 300_000)
    return res.status(400).json({ error: 'Invalid observation' })
  try {
    await saveOwnedObservation(result.data)
    return res.status(200).json({ account: result.data.account, days: result.data.daily.length, posts: result.data.posts.length })
  } catch {
    return res.status(503).json({ error: 'Observation storage is unavailable' })
  }
}

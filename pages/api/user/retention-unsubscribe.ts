import type { NextApiRequest, NextApiResponse } from 'next'
import { unsubscribeRetentionEmail } from '@/lib/push/retention-email'
import { methodNotAllowed } from '@/lib/api/http'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  const token = req.query.token
  if (typeof token !== 'string' || token.length > 1000 || !await unsubscribeRetentionEmail(token)) return res.status(400).end()
  return res.status(204).end()
}

import type { NextApiRequest, NextApiResponse } from 'next'
import { androidPackage, getAndroidDownloadUrl, getAndroidRelease } from '@/lib/android-release'

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).end()
  }
  const release = getAndroidRelease(getAndroidDownloadUrl(), process.env.MOGGING_ANDROID_RELEASE)
  if (!release) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(404).end()
  }
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60')
  return res.json({ packageName: androidPackage, ...release })
}

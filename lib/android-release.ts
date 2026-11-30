export const androidPackage = 'app.mogging.scan'

export type AndroidRelease = {
  versionCode: number
  versionName: string
  bytes: number
  url: string
}

// Match metadata to the immutable APK filename so a URL-only deploy never
// advertises an update for a different artifact.
const currentApk = { file: 'mogging-9699ae53e8bb.apk', versionCode: 91, versionName: '1.50.91', bytes: 127_127_231 }
const currentApkUrl = `https://pub-5d08741c541340c2b446a6609cd36e29.r2.dev/downloads/android/${currentApk.file}`

export function getAndroidDownloadUrl() {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_MOGGING_ANDROID_APK_URL ?? '')
    if (url.protocol !== 'https:' || url.username || url.password || !url.pathname.endsWith('.apk')) return null
    const configured = getAndroidRelease(url.href, process.env.MOGGING_ANDROID_RELEASE)
    return configured && configured.versionCode >= currentApk.versionCode ? configured.url : currentApkUrl
  } catch { return null }
}

export function getAndroidRelease(url: string | null, metadata?: string): AndroidRelease | null {
  if (!url) return null
  try {
    const filename = new URL(url).pathname.split('/').at(-1)
    const release: typeof currentApk = filename === currentApk.file ? currentApk : metadata ? JSON.parse(metadata) : currentApk
    if (release.file !== filename || !Number.isSafeInteger(release.versionCode) || release.versionCode < 1
      || typeof release.versionName !== 'string' || !/^\d+(\.\d+)*$/.test(release.versionName)
      || !Number.isSafeInteger(release.bytes) || release.bytes < 1) return null
    return { url, versionCode: release.versionCode, versionName: release.versionName, bytes: release.bytes }
  } catch { return null }
}

export function androidAppAction(version: string | undefined, release: AndroidRelease | null) {
  if (!version || !/^\d+(\.\d+)*$/.test(version)) return 'download'
  if (!release) return 'open'
  if (!version.includes('.')) return Number(version) < release.versionCode ? 'update' : 'open'
  const installed = version.split('.').map(Number)
  const available = release.versionName.split('.').map(Number)
  for (let i = 0; i < Math.max(installed.length, available.length); i++) {
    const difference = (installed[i] ?? 0) - (available[i] ?? 0)
    if (difference) return difference < 0 ? 'update' : 'open'
  }
  return 'open'
}

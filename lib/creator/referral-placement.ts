import { captionContainsCreatorCode } from './post-guidance'
import { getCreatorPostPreview } from './post-preview'

export type BioLinkStatus = 'verified' | 'missing' | 'needs_review'
type Platform = 'tiktok' | 'instagram'

const maxHtmlBytes = 2 * 1024 * 1024

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

function parseLink(value: unknown) {
  if (typeof value !== 'string') return null
  let link = URL.parse(value.trim())
  if (link?.protocol !== 'https:' || link.port || link.username || link.password) return null
  if (link.hostname === 'l.instagram.com' && link.pathname === '/') {
    link = URL.parse(link.searchParams.get('u') ?? '')
  } else if (link.hostname === 'www.tiktok.com' && /^\/link\/v2\/?$/.test(link.pathname)) {
    link = URL.parse(link.searchParams.get('target') ?? '')
  }
  return link?.protocol === 'https:' && !link.port && !link.username && !link.password ? link : null
}

function matchesLink(link: URL, expected: URL) {
  return link.hostname.replace(/^www\./, '') === expected.hostname.replace(/^www\./, '')
    && link.pathname.replace(/\/$/, '') === expected.pathname.replace(/\/$/, '')
    && (!expected.search || link.search === expected.search)
}

function readTikTokProfile(payload: unknown, handle: string, expected: URL, hubs: Set<string>): BioLinkStatus {
  const scope = object(object(payload)?.__DEFAULT_SCOPE__)
  const detail = object(scope?.['webapp.user-detail'])
  const user = object(object(detail?.userInfo)?.user)
  if (detail?.statusCode !== 0 || typeof user?.uniqueId !== 'string' || user.uniqueId.toLowerCase() !== handle || user.privateAccount === true) return 'needs_review'
  const website = object(user.bioLink)?.link
  const link = parseLink(website)
  if (link) return observeProfileLink(link, expected, hubs) ? 'verified' : 'missing'
  // TikTok can omit the field from a valid page even when the app shows it.
  return 'needs_review'
}

function readInstagramProfile(payload: unknown, handle: string, expected: URL, hubs: Set<string>): BioLinkStatus {
  const nodes: unknown[] = [payload]
  let completeWithoutMatch = false
  for (let visited = 0; nodes.length && visited < 20_000; visited++) {
    const node = nodes.pop()
    if (Array.isArray(node)) { for (const value of node) if (value && typeof value === 'object') nodes.push(value); continue }
    const profile = object(node)
    if (!profile) continue
    if (typeof profile.username === 'string' && profile.username.toLowerCase() === handle && profile.is_private !== true) {
      const links = profile.bio_links
      const legacyLink = parseLink(profile.external_url)
      if (legacyLink && observeProfileLink(legacyLink, expected, hubs)) return 'verified'
      if (Array.isArray(links)) {
        const parsed = links.map(value => {
          const entry = object(value)
          return parseLink(entry?.url) ?? parseLink(entry?.lynx_url)
        })
        if (parsed.some(link => link && observeProfileLink(link, expected, hubs))) return 'verified'
        if (profile.is_private === false && parsed.every(Boolean)) completeWithoutMatch = true
      }
    }
    for (const value of Object.values(profile)) if (value !== null && typeof value === 'object') nodes.push(value)
  }
  return completeWithoutMatch ? 'missing' : 'needs_review'
}

export function extractBioLinkStatus(html: string, platform: Platform, handle: string, expectedUrl: string, hubs = new Set<string>()): BioLinkStatus {
  const expected = parseLink(expectedUrl)
  if (!expected || html.length > maxHtmlBytes) return 'needs_review'
  let status: BioLinkStatus = 'needs_review'
  for (const [, attributes, content] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const profileScript = platform === 'tiktok'
      ? /\s(?:id)\s*=\s*["']__UNIVERSAL_DATA_FOR_REHYDRATION__["']/i.test(attributes)
      : /\stype\s*=\s*["']application\/(?:ld\+)?json["']/i.test(attributes)
    if (!profileScript) continue
    let payload: unknown
    try { payload = JSON.parse(content) } catch { continue }
    const result = platform === 'tiktok'
      ? readTikTokProfile(payload, handle.toLowerCase(), expected, hubs)
      : readInstagramProfile(payload, handle.toLowerCase(), expected, hubs)
    if (result === 'verified') return result
    if (result === 'missing') status = result
  }
  return status
}

function observeProfileLink(link: URL, expected: URL, hubs: Set<string>) {
  // Fetch a known provider only. Never follow redirects or arbitrary links from bios.
  if (link.hostname === 'linktr.ee' && /^\/[a-z0-9_-]{1,80}\/?$/i.test(link.pathname)) {
    hubs.add(`https://linktr.ee${link.pathname.replace(/\/$/, '')}`)
  }
  return matchesLink(link, expected)
}

async function fetchPublicProfileHtml(url: string) {
  try {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(4_000) })
    if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('text/html')
      || Number(response.headers.get('content-length')) > maxHtmlBytes) {
      await response.body?.cancel()
      return null
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let size = 0
    let html = ''
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > maxHtmlBytes) return null
        html += decoder.decode(value, { stream: true })
      }
      return html + decoder.decode()
    } finally {
      await reader.cancel().catch(() => undefined)
    }
  } catch {
    return null
  }
}

export async function fetchInstagramFollowers(handle: string) {
  if (!/^[a-z0-9._]{1,30}$/i.test(handle) || handle === '.' || handle === '..') return null
  const html = await fetchPublicProfileHtml(`https://www.instagram.com/${handle}/`)
  if (!html) return null
  for (const [, attributes, content] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!/\stype\s*=\s*["']application\/(?:ld\+)?json["']/i.test(attributes)) continue
    let payload: unknown
    try { payload = JSON.parse(content) } catch { continue }
    const nodes = [payload]
    for (let visited = 0; nodes.length && visited < 20_000; visited++) {
      const profile = object(nodes.pop())
      if (!profile) continue
      if (typeof profile.username === 'string' && profile.username.toLowerCase() === handle.toLowerCase()) {
        const count = profile.follower_count ?? object(profile.edge_followed_by)?.count
        if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0) {
          return { source: 'public' as const, count, checkedAt: new Date().toISOString() }
        }
      }
      for (const child of Object.values(profile)) {
        if (Array.isArray(child)) nodes.push(...child)
        else if (child && typeof child === 'object') nodes.push(child)
      }
    }
  }
  return null
}

export async function checkPublicBioLink(platform: Platform, handle: string, expectedUrl: string): Promise<BioLinkStatus> {
  if (!/^[a-z0-9._]{1,40}$/i.test(handle) || handle === '.' || handle === '..') return 'needs_review'
  const profile = platform === 'tiktok'
    ? `https://www.tiktok.com/@${handle}`
    : `https://www.instagram.com/${handle}/`
  const html = await fetchPublicProfileHtml(profile)
  const expected = parseLink(expectedUrl)
  if (!html || !expected) return 'needs_review'
  const hubs = new Set<string>()
  const status = extractBioLinkStatus(html, platform, handle, expectedUrl, hubs)
  if (status === 'verified' || !hubs.size) return status
  const pages = await Promise.all([...hubs].slice(0, 3).map(fetchPublicProfileHtml))
  for (const page of pages) {
    if (!page) continue
    for (const [, , href] of page.matchAll(/<a\b[^>]*?\shref\s*=\s*(["'])(.*?)\1/gi)) {
      const destination = parseLink(href.replace(/&amp;|&#38;/g, '&'))
      if (destination && matchesLink(destination, expected)) return 'verified'
    }
  }
  // A hub may render links client-side or be blocked. Leave it for the reviewer.
  return 'needs_review'
}

export async function referralCaptionEvidence(link: { publicUrl: string; slug: string }, post: { caption: string | null; postUrl: string | null }) {
  const publicCode = `mogging-${new URL(link.publicUrl).pathname.split('/').at(-1)}`
  const caption = post.caption ?? (await getCreatorPostPreview(post.postUrl)).caption ?? ''
  return [publicCode, link.slug].some(code => captionContainsCreatorCode(caption, code))
}

function matchingLink(value: unknown, ownUrl: string) {
  if (typeof value !== 'string') return false;
  const target = new URL(ownUrl);
  return (value.match(/https?:\/\/[^\s<>"']+/g) ?? []).some(raw => {
    try { const link = new URL(raw); return link.protocol === 'https:' && !link.port && !link.username && !link.password && link.hostname.replace(/^www\./, '') === target.hostname.replace(/^www\./, '') && link.pathname.replace(/\/$/, '') === target.pathname.replace(/\/$/, ''); }
    catch { return false; }
  });
}

export function profileHasCreatorLink(payload: unknown, platform: 'tiktok' | 'instagram', handle: string, ownUrl: string) {
  const nodes: unknown[] = [payload];
  for (let visited = 0; nodes.length && visited < 20_000; visited++) {
    const node = nodes.pop();
    if (!node || typeof node !== 'object') continue;
    const user = node as Record<string, unknown>;
    const username = platform === 'tiktok' ? user.uniqueId : user.username;
    if (typeof username === 'string' && username.toLowerCase() === handle.toLowerCase()) {
      const bioLink = user.bioLink as { link?: unknown } | undefined;
      if ([user.signature, user.biography, user.external_url, user.bio_description, bioLink?.link].some(value => matchingLink(value, ownUrl))) return true;
    }
    nodes.push(...Object.values(user));
  }
  return false;
}

export async function referralPlacementEvidence(account: { platform: 'tiktok' | 'instagram'; handle: string | null; oauthProfile: Record<string, unknown> | null }, link: { publicUrl: string; slug: string }, post: { caption: string | null; postUrl: string | null }) {
  const bioLinkVerified = Boolean(account.handle && (profileHasCreatorLink(account.oauthProfile, account.platform, account.handle, link.publicUrl)
    || await checkPublicBioLink(account.platform, account.handle, link.publicUrl) === 'verified'))
  return { bioLinkVerified, captionCodeVerified: await referralCaptionEvidence(link, post) }
}

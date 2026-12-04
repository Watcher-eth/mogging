import type { ParsedUrlQuery } from 'node:querystring'
import { installCampaignUrl } from '@/lib/homepage-routing'
import { appStoreUrl } from '@/lib/seo'

// Installed iOS apps intercept Universal Links; remaining browser requests go to the store.
export function creatorLinkPlatform(userAgent: string): 'ios' | 'android' | 'web' {
  if (/iPhone|iPad|iPod|Macintosh.*Mobile/i.test(userAgent)) return 'ios'
  return /Android/i.test(userAgent) ? 'android' : 'web'
}

export function creatorLinkRedirect(
  device: ReturnType<typeof creatorLinkPlatform>,
  query: ParsedUrlQuery,
  stayOnPage: boolean,
  webUrl: URL,
  creatorStoreUrl: string | null,
) {
  if (stayOnPage || query.fallback || query.login || query.next) return null
  if (device === 'ios') {
    const storeUrl = installCampaignUrl(creatorStoreUrl || appStoreUrl, '1') ?? appStoreUrl
    return installCampaignUrl(storeUrl, query.install) ?? storeUrl
  }
  if (device === 'android') webUrl.searchParams.set('entry', 'scan')
  return webUrl.pathname + webUrl.search
}

export function buildCreatorDeepLink(slug: string, token: string) {
  const url = new URL(`mogging://r/${encodeURIComponent(slug)}`)
  url.searchParams.set('attribution_token', token)
  return url.toString()
}

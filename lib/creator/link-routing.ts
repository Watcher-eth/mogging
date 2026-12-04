import type { ParsedUrlQuery } from 'node:querystring'
import { appStoreCampaigns, installCampaignUrl, tagAppStoreUrl } from '@/lib/homepage-routing'
import { appStoreUrl } from '@/lib/seo'
import { webRequestContext } from '@/lib/analytics/web-context'

export function isTikTokCreatorBrowser(userAgent: string) {
  return webRequestContext(userAgent).browser_family === 'tiktok'
}

export function creatorStoreCampaignToken(linkId: string, tiktokHandoff = false) {
  return `${tiktokHandoff ? 't' : 'c'}-${linkId.replaceAll('-', '').slice(0, 24)}`
}

export function creatorBrowserHandoffUrl(href: string, token: string) {
  const url = new URL(href)
  url.searchParams.set('attribution_token', token)
  return url.href
}

export function isSharedFaceAnalysisCampaign(storeUrl: string | undefined | null) {
  if (!storeUrl) return false
  const valid = installCampaignUrl(storeUrl, '1')
  if (!valid) return false
  const url = new URL(valid)
  const facePage = new URL(installCampaignUrl(appStoreUrl, 'face-analysis')!).searchParams.get('ppid')
  return url.searchParams.get('ct') === appStoreCampaigns.creatorFaceAnalysis && url.searchParams.get('ppid') === facePage
}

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
  campaign?: string,
) {
  if (stayOnPage || query.fallback || query.login || query.next) return null
  if (device === 'ios') {
    const storeUrl = installCampaignUrl(creatorStoreUrl || appStoreUrl, '1') ?? appStoreUrl
    const destination = installCampaignUrl(storeUrl, query.install) ?? storeUrl
    const shared = query.install === 'face-analysis' || (query.install !== 'skincare-routine' && isSharedFaceAnalysisCampaign(storeUrl))
    const token = shared ? appStoreCampaigns.creatorFaceAnalysis : campaign
    return token ? tagAppStoreUrl(destination, token) : destination
  }
  if (device === 'android') webUrl.searchParams.set('entry', 'scan')
  return webUrl.pathname + webUrl.search
}

export function buildCreatorDeepLink(slug: string, token: string) {
  const url = new URL(`mogging://r/${encodeURIComponent(slug)}`)
  url.searchParams.set('attribution_token', token)
  return url.toString()
}

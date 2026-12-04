import type { ParsedUrlQuery } from 'node:querystring'
import { appStoreUrl } from '@/lib/seo'

export const appStoreCampaigns = {
  creatorFaceAnalysis: 'mog-face-creator',
  homepage: 'mog-iphone-home',
  homepageControl: 'mog-iphone-home-control',
  homepageHandoff: 'mog-iphone-home-handoff',
  homepageTikTok: 'mog-iphone-home-tiktok',
  analysisEntry: 'mog-iphone-analysis',
} as const

export function tagAppStoreUrl(storeUrl: string, campaign: string) {
  const url = new URL(storeUrl)
  url.searchParams.set('pt', '127053121')
  url.searchParams.set('ct', campaign)
  url.searchParams.set('mt', '8')
  return url.href
}

export function analysisEntryStoreUrl(tiktok: boolean) {
  if (tiktok) return '/?install=face-analysis&store_entry=analysis'
  return tagAppStoreUrl(installCampaignUrl(appStoreUrl, 'face-analysis')!, appStoreCampaigns.analysisEntry)
}

export function homepageTikTokHandoff(path: string) {
  const url = new URL(path, 'https://www.mogging.com')
  if (!installCampaignUrl(appStoreUrl, url.searchParams.get('install') ?? undefined)) url.searchParams.set('install', '1')
  if (url.searchParams.get('store_entry') !== 'analysis') url.searchParams.set('store_entry', 'home-tiktok')
  return url.pathname.replace(/^\/+/, '/') + url.search
}

export function homepageHandoffCampaign(entry: ParsedUrlQuery[string]) {
  if (entry === 'analysis') return appStoreCampaigns.analysisEntry
  if (entry === 'home-tiktok') return appStoreCampaigns.homepageTikTok
  return undefined
}

const campaignPages = {
  'face-analysis': 'a107f85a-974a-4d0e-9fff-ed5b8c63f755',
  'skincare-routine': 'f071187a-181b-4d21-ad42-6bb43abbb3fa',
} as const

export function installCampaignUrl(storeUrl: string, intent: ParsedUrlQuery[string]) {
  if (intent !== '1' && intent !== 'face-analysis' && intent !== 'skincare-routine') return null
  if (!URL.canParse(storeUrl)) return null
  const url = new URL(storeUrl)
  if (url.origin !== 'https://apps.apple.com' || !url.pathname.endsWith('/id6771414050')) return null
  if (intent !== '1') url.searchParams.set('ppid', campaignPages[intent])
  return url.href
}

export function iphoneHomepageStoreUrl(storeUrl: string, arm?: string) {
  const campaign = arm === 'iphone_install_a' ? appStoreCampaigns.homepageControl
    : arm === 'iphone_install_b' ? appStoreCampaigns.homepageHandoff
    : appStoreCampaigns.homepage
  return tagAppStoreUrl(storeUrl, campaign)
}

export function mobileWebEntryPath(query: ParsedUrlQuery, startWithPhoto = false) {
  const params = new URLSearchParams({ entry: 'scan' })
  if (startWithPhoto) params.set('start', '1')
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid', 'ttclid']) {
    const value = query[key]
    if (typeof value === 'string') params.set(key, value)
  }
  return `/analysis?${params}`
}

export function phonePwaEntryPath(query: ParsedUrlQuery) {
  if (query.checkout === 'success' && typeof query.session_id === 'string') {
    return `/app/handoff?session_id=${encodeURIComponent(query.session_id)}`
  }
  if (query.login === '1') {
    const params = new URLSearchParams({ login: '1' })
    if (typeof query.next === 'string') params.set('next', query.next)
    return `/analysis?${params}`
  }
  if (query.start === '1') {
    const params = new URLSearchParams({ start: '1' })
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      const value = query[key]
      if (typeof value === 'string') params.set(key, value)
    }
    return `/analysis?${params}`
  }
  return '/analysis'
}

export function signedInHomepagePath(query: ParsedUrlQuery) {
  if (query.checkout === 'success' && typeof query.session_id === 'string') return phonePwaEntryPath(query)
  if (query.checkout === 'cancelled') return null
  if (query.login === '1' && typeof query.next === 'string') {
    const next = query.next
    if (next.startsWith('/') && !next.startsWith('//') && !/[\\\s]/.test(next) &&
      new URL(next, 'https://www.mogging.com').pathname !== '/') return next
  }
  return '/app/home'
}

export function homepageDestinationCookie(destination: 'web' | 'store', secure: boolean) {
  return `mogging.homepage.destination=${destination === 'web' ? 'web' : ''}; Path=/; SameSite=Lax; Max-Age=${destination === 'web' ? 7776000 : 0}${secure ? '; Secure' : ''}`
}

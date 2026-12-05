import { expect, test } from 'bun:test'
import { analysisEntryStoreUrl, appStoreCampaigns, homepageHandoffCampaign, homepageBrowserHandoff, homepageDestinationCookie, installCampaignUrl, tagAppStoreUrl, mobileWebEntryPath, phonePwaEntryPath, signedInHomepagePath } from './homepage-routing'

test('phone entry starts PWA onboarding and preserves sign-in and checkout returns', () => {
  expect(phonePwaEntryPath({})).toBe('/analysis')
  expect(phonePwaEntryPath({ plan: 'web_basic_monthly' })).toBe('/analysis')
  expect(phonePwaEntryPath({ start: '1', utm_source: 'tiktok', next: 'https://example.com' })).toBe('/analysis?start=1&utm_source=tiktok')
  expect(phonePwaEntryPath({ login: '1', next: '/app/home?tab=progress' })).toBe('/analysis?login=1&next=%2Fapp%2Fhome%3Ftab%3Dprogress')
  expect(phonePwaEntryPath({ checkout: 'success', session_id: 'cs_test_123' })).toBe('/app/handoff?session_id=cs_test_123')
})

test('website choice persists; a store attempt clears the old destination cookie', () => {
  expect(homepageDestinationCookie('web', true)).toContain('Max-Age=7776000')
  expect(homepageDestinationCookie('store', true)).toContain('mogging.homepage.destination=;')
  expect(homepageDestinationCookie('store', true)).toContain('Max-Age=0')
  expect(homepageDestinationCookie('store', true)).toContain('; Secure')
  expect(homepageDestinationCookie('web', false)).not.toContain('; Secure')
})

test('signed-in homepage opens the app while preserving valid checkout and sign-in destinations', () => {
  expect(signedInHomepagePath({})).toBe('/app/home')
  expect(signedInHomepagePath({ checkout: 'success', session_id: 'cs_test_123' })).toBe('/app/handoff?session_id=cs_test_123')
  expect(signedInHomepagePath({ checkout: 'cancelled' })).toBeNull()
  expect(signedInHomepagePath({ login: '1', next: '/app/home?tab=protocol' })).toBe('/app/home?tab=protocol')
  expect(signedInHomepagePath({ login: '1', next: '//example.com' })).toBe('/app/home')
  expect(signedInHomepagePath({ login: '1', next: '/\\example.com' })).toBe('/app/home')
  expect(signedInHomepagePath({ login: '1', next: '/?login=1' })).toBe('/app/home')
})

test('mobile acquisition keeps Android campaign attribution on web and tags iPhone App Store destinations', () => {
  const store = 'https://apps.apple.com/app/id6771414050?pt=127053121&ct=creator-original'
  expect(mobileWebEntryPath({ utm_source: 'tiktok', utm_campaign: 'face-analysis' }, true)).toBe('/analysis?entry=scan&start=1&utm_source=tiktok&utm_campaign=face-analysis')
  expect(mobileWebEntryPath({ utm_source: 'tiktok', utm_campaign: 'skin', next: '/account' })).toBe('/analysis?entry=scan&utm_source=tiktok&utm_campaign=skin')
  const customPage = new URL(installCampaignUrl(store, 'face-analysis')!)
  expect(customPage.searchParams.get('ct')).toBe('creator-original')
  expect(customPage.searchParams.get('ppid')).toBe('a107f85a-974a-4d0e-9fff-ed5b8c63f755')
  expect(installCampaignUrl('https://example.com/app/id6771414050', '1')).toBeNull()
  expect(installCampaignUrl('/invalid', '1')).toBeNull()
  const automaticStore = new URL(tagAppStoreUrl(store, appStoreCampaigns.homepageAutomatic))
  expect(automaticStore.searchParams.get('ct')).toBe('mog-iphone-home-auto')
  expect(automaticStore.searchParams.get('pt')).toBe('127053121')
})

test('social browser handoffs retain install intent and mark the original entry point', () => {
  const home = new URL(homepageBrowserHandoff('/?utm_source=tiktok', 'tiktok'), 'https://www.mogging.com')
  expect(home.pathname).toBe('/')
  expect(home.searchParams.get('install')).toBe('1')
  expect(home.searchParams.get('utm_source')).toBe('tiktok')
  expect(homepageHandoffCampaign(home.searchParams.get('store_entry') ?? undefined)).toBe(appStoreCampaigns.homepageTikTok)
  const instagram = new URL(homepageBrowserHandoff('/?install=face-analysis&utm_campaign=creator#scan', 'instagram'), 'https://www.mogging.com')
  expect(instagram.searchParams.get('install')).toBe('face-analysis')
  expect(instagram.searchParams.get('utm_campaign')).toBe('creator')
  expect(instagram.hash).toBe('#scan')
  expect(homepageHandoffCampaign(instagram.searchParams.get('store_entry') ?? undefined)).toBe(appStoreCampaigns.homepageInstagram)
  expect(homepageBrowserHandoff(instagram.href, 'instagram')).toBe(instagram.pathname + instagram.search + instagram.hash)
  const analysis = analysisEntryStoreUrl(true)
  expect(homepageBrowserHandoff(analysis, 'tiktok')).toBe(analysis)
  const store = new URL(analysisEntryStoreUrl(false))
  expect(store.searchParams.get('ct')).toBe(appStoreCampaigns.analysisEntry)
  expect(store.searchParams.has('ppid')).toBe(true)
})

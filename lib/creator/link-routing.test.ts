import { appStoreCampaigns } from '@/lib/homepage-routing'
import { expect, test } from 'bun:test'
import { buildCreatorDeepLink, creatorBrowserHandoffUrl, creatorLinkPlatform, creatorLinkRedirect, creatorStoreCampaignToken } from './link-routing'

test('device routing recognizes iPhone, Android and iPad desktop-mode mobile UA', () => {
  expect(creatorLinkPlatform('Mozilla iPhone Safari')).toBe('ios')
  expect(creatorLinkPlatform('Mozilla Macintosh Mobile/15 Safari')).toBe('ios')
  expect(creatorLinkPlatform('Mozilla Android')).toBe('android')
  expect(creatorLinkPlatform('Mozilla Macintosh Safari')).toBe('web')
  expect(creatorLinkPlatform('')).toBe('web')
})
test('creator link has one signed token and requires no provider', () => {
  const url = new URL(buildCreatorDeepLink('tiktok-test-12345678', 'click.signature'))
  expect(url.protocol).toBe('mogging:')
  expect(url.hostname).toBe('r')
  expect(url.pathname).toBe('/tiktok-test-12345678')
  expect(url.searchParams.get('attribution_token')).toBe('click.signature')
})

test('creator acquisition uses the tagged App Store URL on iOS and keeps web entry on other devices', () => {
  const store = 'https://apps.apple.com/app/id6771414050?pt=127053121&ct=c-test'
  const web = () => new URL('https://www.mogging.com/analysis?utm_source=tiktok&creator_entry=direct')
  expect(creatorLinkRedirect('ios', {}, false, web(), store)).toBe(store)
  const custom = new URL(creatorLinkRedirect('ios', { install: 'face-analysis' }, false, web(), store)!)
  expect(custom.searchParams.get('ct')).toBe(appStoreCampaigns.creatorFaceAnalysis)
  expect(custom.searchParams.get('pt')).toBe('127053121')
  expect(custom.searchParams.get('ppid')).toBe('a107f85a-974a-4d0e-9fff-ed5b8c63f755')
  expect(creatorLinkRedirect('ios', {}, false, web(), null)).toMatch(/^https:\/\/apps\.apple\.com\/.*\/id6771414050$/)
  expect(creatorLinkRedirect('android', { install: '1' }, false, web(), store)).toBe('/analysis?utm_source=tiktok&creator_entry=direct&entry=scan')
  expect(creatorLinkRedirect('web', {}, false, web(), store)).toBe('/analysis?utm_source=tiktok&creator_entry=direct')
  expect(creatorLinkRedirect('ios', { fallback: '1' }, false, web(), store)).toBeNull()
  expect(creatorLinkRedirect('ios', { login: '1', next: '/analysis' }, false, web(), store)).toBeNull()
  expect(creatorLinkRedirect('ios', {}, true, web(), store)).toBeNull()
  const signed = new URL(creatorBrowserHandoffUrl('https://www.mogging.com/r/example?install=face-analysis', 'click.signature'))
  const campaign = creatorStoreCampaignToken('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', true)
  const forwarded = new URL(creatorLinkRedirect('ios', Object.fromEntries(signed.searchParams), false, web(), store, campaign)!)
  expect(signed.searchParams.get('attribution_token')).toBe('click.signature')
  expect(forwarded.searchParams.get('ct')).toBe(appStoreCampaigns.creatorFaceAnalysis)
  expect(new URL(creatorLinkRedirect('ios', {}, false, web(), store, campaign)!).searchParams.get('ct')).toBe(campaign)
  expect(forwarded.searchParams.get('pt')).toBe('127053121')
  expect(forwarded.searchParams.get('ppid')).toBe(custom.searchParams.get('ppid'))
  expect(forwarded.searchParams.has('attribution_token')).toBe(false)
  expect(creatorLinkRedirect('ios', {}, false, web(), custom.href, campaign)).toBe(custom.href)
  const skin = new URL(creatorLinkRedirect('ios', { install: 'skincare-routine' }, false, web(), custom.href, campaign)!)
  expect(skin.searchParams.get('ct')).toBe(campaign)
  expect(skin.searchParams.get('ppid')).not.toBe(custom.searchParams.get('ppid'))
  expect(new URL(creatorLinkRedirect('ios', { install: 'face-analysis', placement: 'video' }, false, web(), store.replace('c-test', 'c-another'))!).href).toBe(forwarded.href)
})

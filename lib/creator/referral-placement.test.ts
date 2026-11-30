import { expect, test } from 'bun:test'
import { checkPublicBioLink, profileHasCreatorLink } from './referral-placement'

test('bio evidence belongs to the exact connected profile and referral destination', () => {
  const own = 'https://www.mogging.com/r/creator'
  expect(profileHasCreatorLink({ user: { uniqueId: 'creator', bioLink: { link: own } } }, 'tiktok', 'creator', own)).toBe(true)
  expect(profileHasCreatorLink({ user: { username: 'creator', external_url: 'https://mogging.com/r/creator' } }, 'instagram', 'creator', own)).toBe(true)
  for (const url of ['https://notmogging.com/r/creator', 'https://mogging.com/r/someone-else', 'https://mogging.com:8443/r/creator', 'https://user@mogging.com/r/creator']) {
    expect(profileHasCreatorLink({ uniqueId: 'creator', signature: url }, 'tiktok', 'creator', own)).toBe(false)
  }
  expect(profileHasCreatorLink({ uniqueId: 'someone-else', signature: own }, 'tiktok', 'creator', own)).toBe(false)
  expect(profileHasCreatorLink({ uniqueId: 'creator' }, 'tiktok', 'creator', own)).toBe(false)
})

test('verifies a Linktree destination from the connected bio without following unknown links', async () => {
  const originalFetch = globalThis.fetch
  const calls: string[] = []
  let hub = 'https://linktr.ee/creator'
  let destination = 'https://www.mogging.com/r/creator?utm_source=bio'
  globalThis.fetch = (async (input, init) => {
    const url = String(input)
    calls.push(url)
    expect(init?.redirect).toBe('manual')
    const payload = { __DEFAULT_SCOPE__: { 'webapp.user-detail': { statusCode: 0,
      userInfo: { user: { uniqueId: 'creator', bioLink: { link: hub } } } } } }
    return new Response(url === 'https://www.tiktok.com/@creator'
      ? `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">${JSON.stringify(payload)}</script>`
      : `<a href="${destination}">Try Mogging</a>`, { headers: { 'content-type': 'text/html' } })
  }) as typeof fetch
  try {
    const link = 'https://www.mogging.com/r/creator'
    expect(await checkPublicBioLink('tiktok', 'creator', link)).toBe('verified')
    expect(calls).toEqual(['https://www.tiktok.com/@creator', 'https://linktr.ee/creator'])
    destination = 'https://www.mogging.com/r/another-creator'
    expect(await checkPublicBioLink('tiktok', 'creator', link)).toBe('needs_review')
    calls.length = 0
    hub = 'https://linktr.ee.example.com/creator'
    expect(await checkPublicBioLink('tiktok', 'creator', link)).toBe('missing')
    expect(calls).toEqual(['https://www.tiktok.com/@creator'])
  } finally {
    globalThis.fetch = originalFetch
  }
})

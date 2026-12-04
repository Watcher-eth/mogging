import { expect, test } from 'bun:test'
import { WEB_FLOW_VERSION, webFlowContext, webRequestContext } from './web-context'
import { sanitizeProperties } from './contract'

test('in-app browser context survives the event contract without retaining user agents', () => {
  const fields = { ...webRequestContext('Mozilla/5.0 (iPhone) AppleWebKit Safari musical_ly'), ...webFlowContext('/analysis','?start=1&email=private') }
  expect(sanitizeProperties(fields)).toEqual({ device_platform: 'ios', web_surface: 'mobile_web', browser_family: 'tiktok', flow_version: WEB_FLOW_VERSION, entry_mode: 'photo_first' })
  expect(webFlowContext('/analysis','')).toMatchObject({ entry_mode: 'onboarding_first' })
  expect(webFlowContext('/es-419/analysis/', '?start=1')).toMatchObject({ entry_mode: 'photo_first' })
  expect(webFlowContext('/','?start=1')).toEqual({})
})

test('Instagram in-app visits are attributed on both phone platforms', () => {
  expect(sanitizeProperties(webRequestContext('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 363.0.0'))).toEqual({
    device_platform: 'ios', web_surface: 'mobile_web', browser_family: 'instagram',
  })
  expect(sanitizeProperties(webRequestContext('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36 Instagram 363.0.0'))).toEqual({
    device_platform: 'android', web_surface: 'mobile_web', browser_family: 'instagram',
  })
})

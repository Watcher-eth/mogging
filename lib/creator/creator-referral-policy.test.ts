import { expect, test } from 'bun:test'
import { creatorReferralCents, creatorReferralSplit, minimumGrossForNetCents, settledReferralShareCents } from './creator-referral-policy'
import { CREATOR_INVITE_MAX_AGE, creatorInviteTerms, readCreatorInviter, signCreatorInviter } from './creator-referral-cookie'

test('referral commission never rounds above five percent', () => {
  expect([0, 1, 19, 20, 99, 100, 1250, 10000].map(creatorReferralCents)).toEqual([0, 0, 0, 1, 4, 5, 62, 500])
})

test('split payouts reconcile to the gross cent total when settled, including fractional shares', () => {
  for (const gross of [0, 1, 4, 5, 13, 12345, 2000000000]) {
    const { shareCents, netCents } = creatorReferralSplit(gross, 20)
    expect(netCents + shareCents).toBe(gross)
    expect(settledReferralShareCents(gross, netCents, 20)).toBe(shareCents)
    expect(creatorReferralSplit(minimumGrossForNetCents(netCents, 20), 20).netCents).toBe(netCents)
  }
  expect(settledReferralShareCents(10000, 4000, 20)).toBe(1000)
  expect(settledReferralShareCents(10000, 8500, 20)).toBe(2000)
})

test('signed first-touch cookie rejects tampering, invalid inputs, future dates and expired invites', () => {
  const before = process.env.NEXTAUTH_SECRET
  process.env.NEXTAUTH_SECRET = 'isolated-referral-test-secret'
  try {
    const now = 1792972800000
    const code = 'a'.repeat(32)
    const signed = signCreatorInviter(code, now)
    expect(readCreatorInviter(signed, now)).toBe(code)
    const accepted = signCreatorInviter(code, now, 20)
    expect(creatorInviteTerms(readCreatorInviter(accepted, now)!)).toEqual({ code, payoutSharePercent: 20 })
    expect(readCreatorInviter(accepted.replace('~20', '~25'), now)).toBeNull()
    expect(readCreatorInviter(signed.replace(/^a/, 'b'), now)).toBeNull()
    expect(readCreatorInviter(signed, now + CREATOR_INVITE_MAX_AGE * 1000 + 1)).toBeNull()
    expect(readCreatorInviter(signed, now - 1)).toBeNull()
    expect(readCreatorInviter('untrusted', now)).toBeNull()
    expect(readCreatorInviter(undefined, now)).toBeNull()
  } finally {
    if (before === undefined) delete process.env.NEXTAUTH_SECRET
    else process.env.NEXTAUTH_SECRET = before
  }
})

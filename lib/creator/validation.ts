import { followerRangeSchema } from './tiktok-anchor'
import { CREATOR_VIDEO_TYPES, MAX_CREATOR_ANALYTICS_VIDEO_BYTES } from './video-types'
import { z } from 'zod'
import { launchCampaign } from './campaign-launch'
import type { SprintTerms } from './sprints'

export type CreatorPostPlatform = 'tiktok' | 'instagram' | 'youtube'
export const creatorPostPlatformLabels: Record<CreatorPostPlatform, string> = { tiktok: 'TikTok', instagram: 'Instagram Reels', youtube: 'YouTube' }

export function creatorYouTubeVideoId(url: URL): string | null {
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
  const youtube = ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)
  const id = url.hostname === 'youtu.be'
    ? url.pathname.match(/^\/([\w-]+)\/?$/)?.[1]
    : youtube && (url.pathname === '/watch' || url.pathname === '/watch/')
      ? url.searchParams.get('v')
      : youtube && url.pathname.match(/^\/shorts\/([\w-]+)\/?$/)?.[1]
  return typeof id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
}

export function creatorPostPlatform(value: string): CreatorPostPlatform | null {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    if (['www.tiktok.com', 'tiktok.com', 'm.tiktok.com'].includes(url.hostname) && /^\/@[\w.]+\/(video|photo)\/\d+\/?$/.test(url.pathname)) return 'tiktok'
    if (['vm.tiktok.com', 'vt.tiktok.com'].includes(url.hostname) && /^\/[a-zA-Z0-9]+\/?$/.test(url.pathname)) return 'tiktok'
    if (['www.tiktok.com', 'tiktok.com'].includes(url.hostname) && /^\/t\/[a-zA-Z0-9]+\/?$/.test(url.pathname)) return 'tiktok'
    if (['www.instagram.com', 'instagram.com'].includes(url.hostname) && /^\/(?:(?:share|[a-zA-Z0-9._]+)\/)?(reel|reels|p)\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname)) return 'instagram'
    return creatorYouTubeVideoId(url) ? 'youtube' : null
  } catch { return null }
}

export const creatorPostUrlSchema = z.string().trim().max(2048).refine(
  (value) => creatorPostPlatform(value) !== null,
  'Enter a published TikTok, Instagram or YouTube post link beginning with https://'
)

export const creatorProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(80),
    socialHandle: z.string().trim().max(120).optional().nullable(),
    paymentOption: z.enum(['paypal', 'crypto', 'bank_transfer']),
    bankTransferDetails: z.string().trim().max(1500).optional().nullable(),
    paypalEmail: z.string().trim().email().optional().nullable(),
    paypalMeUrl: z.string().trim().max(2048).refine((value) => {
      if (!value) return true
      try {
        const url = new URL(value)
        return url.protocol === 'https:' && !url.username && !url.password && !url.port && ['paypal.me', 'www.paypal.me'].includes(url.hostname) && /^\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname) && !url.search && !url.hash
      } catch { return false }
    }, 'Enter your PayPal.Me profile link beginning with https://paypal.me/').optional().nullable(),
    cryptoNetwork: z.string().trim().max(40).optional().nullable(),
    cryptoWalletAddress: z.string().trim().max(180).optional().nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.paymentOption === 'bank_transfer' && (!value.bankTransferDetails || value.bankTransferDetails.length < 20)) {
      ctx.addIssue({ code: 'custom', path: ['bankTransferDetails'], message: 'Add the account holder, bank, country, account number or IBAN, and SWIFT or routing code' })
    }
    if (value.paymentOption === 'paypal' && !value.paypalEmail) {
      ctx.addIssue({ code: 'custom', path: ['paypalEmail'], message: 'PayPal email is required' })
    }
    if (value.paymentOption === 'crypto' && value.cryptoWalletAddress) {
      const network = value.cryptoNetwork?.toLowerCase()
      const address = value.cryptoWalletAddress
      const valid = network === 'base' || network === 'ethereum'
        ? /^0x[0-9a-fA-F]{40}$/.test(address)
        : network === 'usdc on solana'
          ? /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)
          : /^[a-zA-Z0-9:_-]{14,180}$/.test(address)
      if (!valid) ctx.addIssue({ code: 'custom', path: ['cryptoWalletAddress'], message: 'Enter a valid wallet address for the selected network' })
    }
    if (value.paymentOption === 'crypto' && (!value.cryptoNetwork || !value.cryptoWalletAddress)) {
      ctx.addIssue({ code: 'custom', path: ['cryptoWalletAddress'], message: 'Network and wallet address are required' })
    }
  })

export const MINIMUM_SUBMISSION_VIEWS = 20_000
export function minimumSubmissionViews(terms?: SprintTerms | null) {
  if (terms?.retainer) return 0
  return terms && launchCampaign(terms) ? Math.min(...terms.milestones.map(item => item.views)) : MINIMUM_SUBMISSION_VIEWS
}

const standardCreatorSubmissionSchema = z.object({
  earlySubmission: z.literal(false).optional(),
  registeredPostId: z.string().uuid().optional(),
  caption: z.string().trim().min(1).max(2200).optional(),
  postedAt: z.iso.datetime().refine(value => Date.parse(value) <= Date.now() + 300_000, 'Posting time cannot be in the future').optional(),
  tiktokAnchorLinked: z.boolean().optional(),
  sprintId: z.string().uuid(),
  formatId: z.string().trim().min(1).max(80),
  requirementsConfirmed: z.literal(true),
  socialAccountId: z.string().uuid().optional().nullable(),
  postUrl: creatorPostUrlSchema,
  analyticsVideoUrl: z.string().min(1).max(2048),
  analyticsPhysicalRecordingConfirmed: z.literal(true),
  analyticsStorageKey: z.string().min(1),
  analyticsContentType: z.enum(CREATOR_VIDEO_TYPES),
  analyticsSizeBytes: z.number().int().positive().max(MAX_CREATOR_ANALYTICS_VIDEO_BYTES),
  // The service validates the selected campaign's minimum from saved terms.
  viewCountThreshold: z.number().int().nonnegative().max(2_000_000_000).optional(),
  usAudiencePercent: z.number().min(0).max(100),
})

export const creatorSubmissionSchema = z.union([
  standardCreatorSubmissionSchema,
  standardCreatorSubmissionSchema.omit({
    earlySubmission: true, analyticsVideoUrl: true, analyticsPhysicalRecordingConfirmed: true,
    analyticsStorageKey: true, analyticsContentType: true, analyticsSizeBytes: true,
    viewCountThreshold: true, usAudiencePercent: true,
  }).extend({ earlySubmission: z.literal(true), verifyTikTokViews: z.boolean().optional() }),
])

export const creatorSubmissionAnalyticsSchema = standardCreatorSubmissionSchema.pick({
  analyticsVideoUrl: true, analyticsPhysicalRecordingConfirmed: true,
  analyticsStorageKey: true, analyticsContentType: true, analyticsSizeBytes: true,
  viewCountThreshold: true, usAudiencePercent: true,
}).extend({ analyticsVideoRequestId: z.string().uuid().optional() })
export type CreatorSubmissionAnalyticsInput = z.infer<typeof creatorSubmissionAnalyticsSchema>

export const creatorSocialAccountSchema = z.object({
  followerRange: followerRangeSchema.optional(),
  platform: z.enum(['tiktok', 'instagram']),
  handle: z
    .string()
    .trim()
    .transform((value) => value.replace(/^@/, '').toLowerCase())
    .pipe(z.string().min(1).max(32))
    .refine((value) => /^[a-z0-9._]+$/.test(value), 'Enter a valid username'),
  profileUrl: z.union([z.literal(''), z.string().trim().url().max(2048)]).optional().nullable(),
}).superRefine((value, ctx) => {
  if (value.platform === 'instagram' && value.handle.length > 30) ctx.addIssue({ code: 'custom', path: ['handle'], message: 'Instagram usernames must be 30 characters or fewer' })
  if (!value.profileUrl) return
  let url: URL
  try { url = new URL(value.profileUrl) } catch { return }
  const hosts = value.platform === 'instagram' ? ['instagram.com', 'www.instagram.com'] : ['tiktok.com', 'www.tiktok.com']
  const expectedPath = `/${value.platform === 'tiktok' ? '@' : ''}${value.handle}`
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !hosts.includes(url.hostname) || url.pathname.replace(/\/$/, '').toLowerCase() !== expectedPath) {
    ctx.addIssue({ code: 'custom', path: ['profileUrl'], message: 'Enter the HTTPS profile link matching this platform and username' })
  }
})

export type CreatorProfileInput = z.infer<typeof creatorProfileSchema>
export type CreatorSubmissionInput = z.infer<typeof creatorSubmissionSchema>
export type CreatorSocialAccountInput = z.infer<typeof creatorSocialAccountSchema>

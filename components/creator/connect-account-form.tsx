import { useEffect, useState, type FormEvent } from 'react'
import { Check, Copy, Loader2 } from '@/components/ui/mogging-glyphs'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { SocialPlatformLogo } from '@/components/brand/social-platform-logo'
import { Field, fieldClass } from './creator-shell'
import type { CreatorSocialAccount } from './types'
import { apiGet, apiPost, ApiClientError } from '@/lib/api/client'
import { CreatorReferralCode, CreatorReferralDetails, copyReferral } from './referral-details'
import { motion, useReducedMotion } from 'motion/react'
import { useRouter } from 'next/router'
import { motionEase, motionTiming } from '@/lib/creator/motion-presets'
import { FollowerRangeSelect } from './tiktok-anchor-onboarding'
import type { FollowerRange } from '@/lib/creator/tiktok-anchor'

export function ConnectAccountForm({
  platform,
  onPlatformChange,
  disabled,
  onConnected,
  counts,
}: {
  platform: 'tiktok' | 'instagram'
  onPlatformChange: (platform: 'tiktok' | 'instagram') => void
  disabled: boolean
  onConnected: (account: CreatorSocialAccount) => Promise<void>
  counts: { tiktok: number; instagram: number }
}) {
  const router = useRouter()
  const reduced = useReducedMotion()
  const [busy, setBusy] = useState(false)
  const [videoAnalyticsAvailable, setVideoAnalyticsAvailable] = useState(false)
  useEffect(() => {
    let active = true
    void apiGet<{ available: boolean }>('/api/creator/oauth/tiktok/start').then(result => {
      if (active) setVideoAnalyticsAvailable(result.available)
    }).catch(() => {})
    return () => { active = false }
  }, [])
  async function authorizeVideoAnalytics() {
    setBusy(true)
    try {
      const result = await apiPost<{ url: string }>('/api/creator/oauth/tiktok/start', { destination: router.pathname === '/creator/setup' ? 'setup' : 'accounts' })
      window.location.assign(result.url)
    } catch (error) {
      toast.error(error instanceof ApiClientError ? error.message : 'Could not connect TikTok analytics')
      setBusy(false)
    }
  }
  const [identity, setIdentity] = useState('')
  const [followerRange, setFollowerRange] = useState<FollowerRange | ''>('')
  const [connected, setConnected] = useState<CreatorSocialAccount | null>(null)
  const canAuthorizeTikTok = platform === 'tiktok' && videoAnalyticsAvailable
  const connectionError = tiktokConnectionError(router.query.tiktok)
  const label = platform === 'tiktok' ? 'TikTok' : 'Instagram'
  async function connect(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const { account } = await apiPost<{ account: CreatorSocialAccount }>(
        '/api/creator/accounts',
        { platform, identity, ...(platform === 'tiktok' ? { followerRange } : {}) },
      )
      setConnected(account)
    } catch (error) {
      toast.error(
        error instanceof ApiClientError
          ? error.message
          : 'Could not connect your account',
      )
    } finally {
      setBusy(false)
    }
  }
  if (connected) return <ConnectedAccountBio account={connected} onDone={() => onConnected(connected)} />
  return (
    <form onSubmit={connect} className="creator-dialog-form grid gap-5 p-6 sm:p-7">
      <div role="group" aria-label="Publishing platform" className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
        {(['tiktok', 'instagram'] as const).map((option) => (
          <button
            key={option}
            type="button"
            disabled={busy}
            onClick={() => {
              onPlatformChange(option)
              setIdentity('')
              setFollowerRange('')
            }}
            aria-pressed={platform === option}
            className="relative isolate flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm capitalize text-slate-700"
          >
            {platform === option && <motion.span aria-hidden="true" layoutId="connect-platform" className="absolute inset-0 -z-10 rounded-xl bg-white shadow-sm" transition={{ duration: reduced ? 0 : motionTiming.exit, ease: motionEase }} />}
            <SocialPlatformLogo platform={option} className="size-5" />
            {option}
            <span className="ml-auto text-xs text-zinc-500">
              {counts[option]}/5
            </span>
          </button>
        ))}
      </div>
      {connectionError && <p role="alert" className="text-sm text-red-700">{connectionError}</p>}
      <Field label={platform === 'instagram' ? 'Instagram username' : `${label} handle or URL`}>
        <input
          className={fieldClass}
          value={identity}
          onChange={(event) => setIdentity(event.target.value)}
          placeholder={
            platform === 'tiktok'
              ? '@your-handle or tiktok.com/@handle'
              : '@yourusername'
          }
          required
          disabled={busy || disabled}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </Field>
      {platform === 'tiktok' ? <FollowerRangeSelect id="connect-tiktok-followers" value={followerRange} onChange={setFollowerRange} /> : null}
      <p className="text-xs leading-5 text-zinc-500">
        Connect your publishing profile to receive your referral link and code.
      </p>
      {disabled ? (
        <p className="text-sm text-[#F33232]">
          You’ve reached the account limit for this platform.
        </p>
      ) : null}
      <Button disabled={busy || disabled}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : null}
        {busy ? 'Connecting…' : 'Connect account'}
      </Button>
      {canAuthorizeTikTok ? <Button type="button" variant="outline" disabled={busy || disabled} onClick={() => void authorizeVideoAnalytics()}>Connect with TikTok for automatic tracking</Button> : null}
    </form>
  )
}

export function tiktokConnectionError(result: unknown) {
  if (result === 'public_post_required') return 'TikTok did not return a public video link for this account. Connect by handle below, or publish a public post and try TikTok again.'
  if (result === 'provider_denied') return 'TikTok did not authorize this connection. Try again with the account you publish from.'
  if (result === 'wrong_account') return 'Connect the TikTok account that published this post.'
  if (result === 'video_permission_required') return 'Allow access to your public videos when connecting TikTok.'
  if (result === 'cancelled') return 'TikTok connection was cancelled. You can connect again.'
  if (result === 'error' || result === 'invalid_state') return 'TikTok could not connect. Try again.'
  return null
}

export function ConnectedAccountBio({ account, onDone }: { account: CreatorSocialAccount; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const link = account.trackingLink?.isActive ? account.trackingLink : null
  return <div className="grid gap-5 p-6 sm:p-7">
    <div>
      <span className="mb-3 grid size-10 place-items-center rounded-xl bg-sky-50 text-sky-800"><Check className="size-5" /></span>
      <h3 className="text-lg font-semibold tracking-tight">Your account is connected</h3>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">{link ? 'Copy your Mogging link and paste it into the website field in your profile bio.' : 'Add your publishing handle in Accounts to get a Mogging bio link.'}</p>
    </div>
    {link && <div className="grid gap-2 rounded-2xl bg-[#f2f7fb] p-4">
      <span className="text-xs font-semibold text-slate-700">Your bio link</span>
      <span className="select-all break-all text-sm text-slate-800">{link.publicUrl}</span>
      <Button type="button" variant="outline" className="mt-2 justify-self-start" onClick={() => void copyReferral(link.publicUrl, 'Bio link')}><Copy className="size-4" /> Copy link</Button>
    </div>}
    {link && <div><p className="text-xs text-slate-600">Referral code for captions</p><CreatorReferralCode trackingLink={link} /><CreatorReferralDetails trackingLink={link} showLink={false} /></div>}
    <Button type="button" disabled={busy} onClick={async () => {
      setBusy(true)
      try { await onDone() }
      catch { toast.error('Could not continue. Try again.') }
      finally { setBusy(false) }
    }}>Done</Button>
  </div>
}

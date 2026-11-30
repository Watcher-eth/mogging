import Link from 'next/link'
import { CREATOR_BIO_GUIDANCE, CREATOR_REFERRAL_BIO_URL } from '@/lib/creator/campaign-publishing-policy'
import { Copy } from '@/components/ui/mogging-glyphs'
import { toast } from 'sonner'
import { referralCode } from '@/lib/creator/sprints'
import type { CreatorSocialAccount } from './types'

type ReferralProps = Pick<CreatorSocialAccount, 'trackingLink'>

export async function copyReferral(value: string, label: string) {
  try {
    await navigator.clipboard.writeText(value)
    toast.success(`${label} copied`)
  } catch {
    toast.error(`Select and copy your ${label.toLowerCase()}`)
  }
}

export function CreatorReferralBioLink({ newTab = false }: { newTab?: boolean }) {
  return <Link href={CREATOR_REFERRAL_BIO_URL} target={newTab ? '_blank' : undefined} rel={newTab ? 'noreferrer' : undefined} className="font-semibold underline underline-offset-4">
    Copy your referral bio text
  </Link>
}

export function CreatorReferralBioGuidance({ newTab }: { newTab?: boolean }) {
  return <>{CREATOR_BIO_GUIDANCE} <CreatorReferralBioLink newTab={newTab} /></>
}

export function CreatorReferralCode({ trackingLink }: ReferralProps) {
  const code = trackingLink ? referralCode(trackingLink) : undefined
  if (!code) return null
  return (
    <button
      type="button"
      aria-label={`Copy referral code ${code}`}
      title={code}
      disabled={!trackingLink?.isActive}
      onClick={() => void copyReferral(code, 'Referral code')}
      className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-md font-mono text-sm font-semibold tracking-wide text-zinc-800 hover:text-[#00A8EF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00A8EF] disabled:opacity-40"
    >
      <span className="break-all text-left">{code}</span>
      <Copy aria-hidden="true" className="size-3.5 shrink-0 text-[#00A8EF]" />
    </button>
  )
}

export function CreatorReferralDetails({ trackingLink, showLink = true }: ReferralProps & { showLink?: boolean }) {
  if (!trackingLink) {
    return <p className="text-sm text-zinc-500">Connect a publishing profile with its @handle to get your referral link and code.</p>
  }
  const code = referralCode(trackingLink)
  const items = [
    ...(showLink ? [{ label: 'Referral link', value: trackingLink.publicUrl }] : []),
    { label: 'Copy for your bio', value: code ? `Ascend in 90 days\nUse ${code} for 10% off Mogging.com` : undefined },
  ]

  return (
    <div className="min-w-0 space-y-2 pt-2">
      {items.map(({ label, value }) => (
        <div key={label} className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="mb-1 text-xs text-zinc-500">{label}</p>
            <span className="block select-text whitespace-pre-line break-words [overflow-wrap:anywhere] text-[13px] leading-5 text-zinc-700">{value || 'Unavailable'}</span>
          </div>
          <button
            type="button"
            aria-label={`Copy ${label === 'Copy for your bio' ? 'bio text' : 'referral link'}`}
            title={`Copy ${label === 'Copy for your bio' ? 'bio text' : 'referral link'}`}
            disabled={!trackingLink.isActive || !value}
            className="grid size-11 shrink-0 place-items-center rounded-full text-[#00A8EF] hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00A8EF] disabled:opacity-40"
            onClick={() => { if (value) void copyReferral(value, label === 'Copy for your bio' ? 'Bio text' : label) }}
          >
            <Copy aria-hidden="true" className="size-4" />
          </button>
        </div>
      ))}
    </div>
  )
}

import Link from 'next/link'
import { signOut } from 'next-auth/react'
import { useRef, useState } from 'react'
import { ChevronLeft, Check, ExternalLink, LogOut } from '@/components/ui/mogging-glyphs'
import { creatorCountryCodes, creatorTermsAcknowledgments, creatorTermsVersion } from '@/lib/creator/onboarding'
import { apiPost } from '@/lib/api/client'
import { Button } from '@/components/ui/button'
import { TransitionPanel } from './motion-primitives'

const names = new Intl.DisplayNames(['en'], { type: 'region' })
const countries = creatorCountryCodes.map(code => ({ code, name: names.of(code) || code }))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'))

export function CreatorSignupSteps({ onComplete }: { onComplete: () => Promise<void> }) {
  const [step, setStep] = useState<'country' | 'terms'>('country')
  const [country, setCountry] = useState('')
  const [search, setSearch] = useState('')
  const [accepted, setAccepted] = useState<boolean[]>(() => creatorTermsAcknowledgments.map(() => false))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const stage = useRef<HTMLDivElement>(null)
  const query = search.trim().toLowerCase()
  const matches = countries.filter(({ name, code }) => name.toLowerCase().includes(query) || code.toLowerCase() === query)

  function changeStep(next: typeof step) {
    setError('')
    setStep(next)
    stage.current?.focus()
  }

  async function finish() {
    setSaving(true)
    setError('')
    try {
      await apiPost('/api/creator/onboarding', { countryCode: country, termsVersion: creatorTermsVersion, accepted: true })
      await onComplete()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save setup. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="creator-portal flex min-h-dvh flex-col bg-[#f6f8fa] px-4 py-6 sm:py-12">
    <main className="mx-auto flex w-full max-w-[540px] flex-1 flex-col overflow-hidden rounded-[28px] border border-slate-200/80 bg-white">
      <header className="flex min-h-16 items-center justify-between border-b border-slate-100 px-5 sm:px-8">
        <span className="text-sm font-semibold tracking-tight">Mogging <span className="font-normal text-slate-500">Creators</span></span>
        <div className="flex items-center gap-3">
          <div role="img" className="flex items-center gap-1.5" aria-label={step === 'country' ? 'Step 1 of 2' : 'Step 2 of 2'}>
            <span className="h-1 w-6 rounded-full bg-sky-600" />
            <span className={`h-1 w-6 rounded-full ${step === 'terms' ? 'bg-sky-600' : 'bg-slate-200'}`} />
          </div>
          <Button type="button" size="icon" variant="ghost" onClick={() => void signOut({ callbackUrl: '/creator' })} aria-label="Sign out"><LogOut className="size-4" /></Button>
        </div>
      </header>
      <div ref={stage} tabIndex={-1} className="flex-1 px-5 py-8 outline-none sm:px-8">
        <TransitionPanel activeKey={step}>
          {step === 'country' ? <>
            <h1 className="text-3xl font-semibold tracking-tight">Where are you based?</h1>
            <p className="mt-2 text-sm text-slate-600">Choose the country where you live.</p>
            <input type="search" aria-label="Search for your country" placeholder="Find a country" value={search} onChange={event => setSearch(event.target.value)} className="creator-field mt-6 w-full" />
            <fieldset className="mt-3 grid max-h-[min(45dvh,420px)] gap-1 overflow-y-auto overscroll-contain pr-1">
              <legend className="sr-only">Country of residence</legend>
              {matches.map(({ name, code }) => <label key={code} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm hover:bg-slate-50 has-[:checked]:bg-sky-50">
                <input type="radio" name="creator-country" value={code} checked={code === country} onChange={() => setCountry(code)} className="accent-sky-600" />
                <span className="flex-1">{name}</span><span className="text-xs text-slate-500">{code}</span>
              </label>)}
              {!matches.length && <p className="p-3 text-sm text-slate-500">No countries match your search.</p>}
            </fieldset>
          </> : <>
            <h1 className="text-3xl font-semibold tracking-tight">Creator terms</h1>
            <p className="mt-2 text-sm text-slate-600">Read and accept these acknowledgments to finish setting up your creator profile.</p>
            <fieldset className="mt-6 divide-y divide-slate-100">
              <legend className="sr-only">Creator acknowledgments</legend>
              {creatorTermsAcknowledgments.map((text, index) => <label key={text} className="flex cursor-pointer items-start gap-3 py-4 text-sm leading-relaxed text-slate-700">
                <input type="checkbox" checked={accepted[index]} disabled={saving} className="mt-1 size-4 shrink-0 accent-sky-600" onChange={event => setAccepted(accepted.map((value, item) => index === item ? event.target.checked : value))} />
                {text}
              </label>)}
            </fieldset>
            <div className="mt-4 flex flex-wrap gap-4 text-sm font-medium text-sky-800">
              <Link href="/tos" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1">Terms and Conditions <ExternalLink className="size-3.5" /></Link>
              <Link href="/privacy" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1">Privacy Policy <ExternalLink className="size-3.5" /></Link>
            </div>
          </>}
        </TransitionPanel>
      </div>
      <footer className="sticky bottom-0 flex items-center gap-3 border-t border-slate-100 bg-white px-5 py-4 sm:px-8">
        {step === 'terms' && <Button variant="outline" type="button" disabled={saving} onClick={() => changeStep('country')}><ChevronLeft className="size-4" /> Back</Button>}
        <div className="min-w-0 flex-1">
          {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
          {step === 'country'
            ? <Button type="button" className="w-full" disabled={!country} onClick={() => changeStep('terms')}>Continue</Button>
            : <Button type="button" className="w-full" disabled={saving || !accepted.every(Boolean)} onClick={() => void finish()}><Check className="size-4" />{saving ? 'Saving…' : 'Accept and continue'}</Button>}
        </div>
      </footer>
    </main>
  </div>
}

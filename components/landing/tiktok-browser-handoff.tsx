import Image from 'next/image'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Copy, Ellipsis } from '@/components/ui/mogging-glyphs'

export function TikTokBrowserHandoff({ href, webHref, onCopy }: { href: string; webHref?: string; onCopy?: () => void }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'unavailable'>('idle')

  useEffect(() => {
    const current = new URL(href, window.location.href)
    // TikTok can open the current URL in the system browser.
    try { window.history.replaceState(window.history.state, '', current) } catch {}
  }, [href])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(href, window.location.href).href)
      setStatus('copied')
      onCopy?.()
    } catch {
      setStatus('unavailable')
    }
  }

  const directions = <>Tap the three dots <Ellipsis aria-hidden="true" className="inline size-5 align-text-bottom text-[#181a1d]" /> at the top of TikTok’s browser, then choose <strong className="text-[#181a1d]">Open in browser</strong>.</>
  const copyLabel = status === 'copied' ? 'Link copied' : 'Copy link'
  const copyError = status === 'unavailable' && <p role="status" className="mt-3 text-sm text-[#535861]">Use Copy link in TikTok’s three-dot menu.</p>

  if (webHref) {
    return <section className="mt-6 rounded-3xl border border-zinc-200 bg-white/90 p-5 text-left shadow-[0_8px_30px_rgba(0,0,0,0.04)]" aria-labelledby="tiktok-handoff-title">
      <h2 id="tiktok-handoff-title" className="text-xl font-semibold tracking-tight">Open in your browser</h2>
      <p className="mt-1.5 max-w-[40ch] text-sm leading-6 text-zinc-600">{directions}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" onClick={() => void copyLink()} className="min-h-11 rounded-full bg-zinc-950 px-4 text-white hover:bg-zinc-800"><Copy />{copyLabel}</Button>
        <Button asChild variant="outline" className="min-h-11 rounded-full px-4"><a href={webHref}>Continue on web</a></Button>
      </div>
      {status === 'copied' && <p role="status" className="mt-3 text-sm text-zinc-600">Paste the link into Safari or Chrome.</p>}
      {copyError}
    </section>
  }

  return <main className="mx-auto max-w-[420px] px-6 pb-12 pt-16 text-center text-[#181a1d]" aria-labelledby="tiktok-handoff-title">
    <Image src="/favicon.png" alt="Mogging" width={64} height={64} className="mx-auto rounded-2xl" />
    <h1 id="tiktok-handoff-title" className="mt-7 text-4xl font-medium tracking-tight">Open in your browser</h1>
    <p className="mt-4 text-base leading-7 text-[#535861]">{directions}</p>
    <p className="mt-4 text-sm leading-6 text-[#535861]">If the option is missing, copy the link and paste it into Safari or Chrome.</p>
    <Button type="button" variant="outline" onClick={() => void copyLink()} className="mt-5 min-h-11 rounded-full"><Copy />{copyLabel}</Button>
    {copyError}
  </main>
}

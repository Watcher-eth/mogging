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

  return <main className="mx-auto max-w-[420px] px-6 pb-12 pt-16 text-center text-[#181a1d]" aria-labelledby="tiktok-handoff-title">
    <Image src="/favicon.png" alt="Mogging" width={64} height={64} className="mx-auto rounded-2xl" />
    <h1 id="tiktok-handoff-title" className="mt-7 text-4xl font-medium tracking-tight">Open in your browser</h1>
    <p className="mt-4 text-base leading-7 text-[#535861]">
      Tap the three dots <Ellipsis aria-hidden="true" className="inline size-5 align-text-bottom text-[#181a1d]" /> at the top of TikTok’s browser, then choose <strong className="text-[#181a1d]">Open in browser</strong>.
    </p>
    <p className="mt-4 text-sm leading-6 text-[#535861]">If the option is missing, copy the link and paste it into Safari or Chrome.</p>
    <Button type="button" variant="outline" onClick={() => void copyLink()} className="mt-5 min-h-11 rounded-full"><Copy />{status === 'copied' ? 'Link copied' : 'Copy link'}</Button>
    {status === 'unavailable' && <p role="status" className="mt-3 text-sm text-[#535861]">Use Copy link in TikTok’s three-dot menu.</p>}
    {webHref && <a href={webHref} className="mx-auto mt-3 flex min-h-11 w-fit items-center text-sm font-medium underline underline-offset-4">Continue on web</a>}
  </main>
}

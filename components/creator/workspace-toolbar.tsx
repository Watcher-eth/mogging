import Image from 'next/image'
import Link from 'next/link'
import { useReducedMotion } from 'motion/react'
import { TextMorph } from 'torph/react'
import type { ReactNode } from 'react'
import { ArrowLeft } from '@/components/ui/mogging-glyphs'
import { SidebarTrigger, useSidebar } from '@/components/ui/sidebar'

export function WorkspaceToolbar({ title, href, workspace, navigation, desktopBack, children }: { title: string; href: string; workspace: string; navigation?: ReactNode; desktopBack?: { href: string; label: string }; children: ReactNode }) {
  const { state, isMobile, open, openMobile } = useSidebar()
  const reduced = useReducedMotion()
  return <header className="workspace-toolbar" data-collapsed={state === 'collapsed'} data-with-navigation={!!navigation}>
    <div className="workspace-toolbar-brand">
      <Link href={href} aria-label={`Mogging ${workspace}`} className="workspace-brand-link">
        <Image src="/brand/creator-mark.png" width={24} height={24} alt="" className="workspace-brand-mark" priority />
        <span className="workspace-wordmark">Mogging{workspace === 'Admin' && <span>{workspace}</span>}</span>
      </Link>
      <SidebarTrigger aria-expanded={isMobile ? openMobile : open} className="workspace-sidebar-toggle" />
    </div>
    {desktopBack && <Link href={desktopBack.href} aria-label={desktopBack.label} className="workspace-toolbar-back"><ArrowLeft className="size-5" /></Link>}
    <div className="workspace-toolbar-title">
      {navigation || <><span className="sr-only">{title}</span><span aria-hidden="true">{reduced ? title : <TextMorph duration={220}>{title}</TextMorph>}</span></>}
    </div>
    <div className="workspace-toolbar-actions">{children}</div>
  </header>
}

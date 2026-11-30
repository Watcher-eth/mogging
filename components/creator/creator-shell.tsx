import dynamic from 'next/dynamic'
const CreatorSupportLauncher = dynamic(() => import('./support/support-launcher').then(m => m.CreatorSupportLauncher), { ssr: false })
import { TikTokAnchorSetup } from './tiktok-anchor-onboarding'
import { StudioRequirementsReminder } from './studio-requirements-dialog'
import { CreatorWelcomeDialog, useCreatorWelcome } from './creator-welcome'
import { Sidebar, SidebarContent, SidebarHeader, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarGroupContent, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarInset, useSidebar } from '@/components/ui/sidebar'
import { creatorGuideTopics, creatorGuideTopic, creatorGuideHref } from '@/lib/creator/guide-navigation'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { signOut, useSession } from 'next-auth/react'
import useSWRImmutable from 'swr/immutable'
import { apiPost } from '@/lib/api/client'
import {
  Loader2,
} from '@/components/ui/mogging-glyphs'
import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { MoreHorizontal, LogOut, X } from '@/components/ui/mogging-glyphs'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { CreatorAuthPrompt } from './creator-auth-prompt'
import { CreatorIcon, type CreatorIconName } from './creator-icon'
import { CreatorSetupChecklist } from './setup-checklist'
import floatingStyles from './floating-actions.module.css'
import { DiscordSupport } from './discord-support'
import { WorkspaceToolbar } from './workspace-toolbar'
import { CreatorSignupSteps } from './signup-steps'
import { CreatorNotifications } from './creator-notifications'
import { CreatorProfileMenu } from './creator-profile-menu'

const studioPaths = new Set(['/creator/studio', '/creator/cta-generator', '/creator/video-studio', '/creator/__studio-preview', '/creator/beat-studio'])

type CreatorNavItem = { href: string; label: string; asset: CreatorIconName }

const creatorNav: ReadonlyArray<CreatorNavItem> = [
  { href: '/creator', label: 'Overview', asset: 'overview' },
  { href: '/creator/sprints', label: 'Campaigns', asset: 'campaign' },
  { href: '/creator/submissions', label: 'Submissions', asset: 'submissions' },
  { href: '/creator/messages', label: 'Messages', asset: 'messages' },
  { href: '/creator/accounts', label: 'Accounts', asset: 'accounts' },
  { href: '/creator/money', label: 'Money', asset: 'payouts' },
  { href: '/creator/progress', label: 'Progress', asset: 'conversions' },
  { href: '/creator/studio', label: 'Studio', asset: 'studio' },
]

export function CreatorShell({ children, allowUnauthenticated = false }: { children: ReactNode; allowUnauthenticated?: boolean }) {
  const router = useRouter()
  const [moreOpen, setMoreOpen] = useState(false)
  const { data: session, status } = useSession()
  const registration = useSWRImmutable(
    status === 'authenticated' && session.user?.id ? ['/api/creator', session.user.id] : null,
    ([path]) => apiPost<{ registered: boolean; signupRequired?: boolean }>(path),
    { errorRetryCount: 3 },
  )
  const signupRequired = registration.data?.signupRequired === true
  const welcome = useCreatorWelcome(session?.user?.id, status === 'authenticated' && !!registration.data &&
    !signupRequired && router.pathname !== '/creator/setup')
  if (status === 'loading' || registration.isLoading) {
    return (
      <div className="creator-portal grid min-h-[55vh] place-items-center">
        <div className="flex items-center gap-2.5 text-sm font-medium text-[#73777d]">
          <Loader2 className="size-4 animate-spin" />
          Opening Creator Studio
        </div>
      </div>
    )
  }

  if (status === 'unauthenticated' && allowUnauthenticated) return <>{children}</>

  if (status === 'unauthenticated') {
    return <CreatorAuthPrompt callbackUrl={router.asPath} />
  }

  if (signupRequired) return <CreatorSignupSteps onComplete={async () => {
    await router.replace('/creator/setup?step=connect')
    await registration.mutate({ registered: true, signupRequired: false }, { revalidate: false })
  }} />

  if (router.pathname === '/creator/setup') return <>{children}</>
  const anchorPage = router.pathname === '/creator' || router.pathname === '/creator/progress'
  const content = anchorPage
    ? <TikTokAnchorSetup key={session?.user?.id} autoOpen={welcome.ready && !welcome.open && !moreOpen}>{children}</TikTokAnchorSetup>
    : children

  const messagesPage = router.pathname === '/creator/messages'
  const campaignDetail = router.pathname === '/creator/sprints' && typeof router.query.id === 'string'
  const pageTitle = creatorNav.find(item => item.href === router.pathname)?.label ||
    (studioPaths.has(router.pathname) ? 'Studio' : inWorkspaceTitle(router.pathname))

  return (
    <div data-creator-workspace="" data-messages-workspace={messagesPage || undefined} className="creator-portal workspace-frame flex w-full flex-1 flex-col">
      <WorkspaceToolbar title={pageTitle} href="/creator" workspace="Creators" desktopBack={messagesPage ? { href: '/creator', label: 'Back to creator overview' } : undefined} navigation={campaignDetail ? <CampaignNavigation /> : undefined}>
        {session?.user?.id && <CreatorNotifications key={session.user.id} userId={session.user.id} />}
        <button type="button" onClick={() => setMoreOpen(true)} aria-label="Creator menu" className="grid size-10 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 md:hidden"><MoreHorizontal className="size-5" /></button>
      </WorkspaceToolbar>

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}><DialogContent className="creator-dialog p-5"><DialogHeader className="creator-dialog-header text-left"><DialogTitle className="creator-dialog-title">Creator Studio</DialogTitle><DialogDescription>Account and support.</DialogDescription></DialogHeader><button type="button" onClick={() => { setMoreOpen(false); welcome.onOpenChange(true) }} className="min-h-11 text-left text-sm font-medium text-[#00A8EF]">Creator quick guide</button><div className="flex items-center justify-between border-t pt-3 text-sm"><Link href="/support" onClick={() => setMoreOpen(false)} className="creator-button p-3">Support</Link><button className="flex min-h-11 items-center gap-2 px-3" onClick={() => void signOut({ callbackUrl: '/' })}><LogOut className="size-4" />Sign out</button></div></DialogContent></Dialog>
      <div className="creator-workspace flex min-w-0 flex-1">
        <CreatorNavigation profile={<CreatorProfileMenu name={session?.user?.name} email={session?.user?.email} image={session?.user?.image} openGuide={() => welcome.onOpenChange(true)} />} />
        <SidebarInset data-creator-messages={messagesPage || undefined} data-campaign-detail={campaignDetail || undefined} className="creator-page creator-enter min-w-0 bg-white" key={router.pathname}>{content}</SidebarInset>
      </div>
      <CreatorWelcomeDialog open={welcome.open} onOpenChange={welcome.onOpenChange} />
      {router.pathname === '/creator/video-studio' && welcome.ready && !welcome.open && !moreOpen ? <StudioRequirementsReminder key={session?.user?.id} /> : null}
      {!messagesPage && <div className={floatingStyles.root}>
        {!studioPaths.has(router.pathname) ? <CreatorSetupChecklist /> : null}
        {router.pathname !== '/creator/support' && !router.pathname.includes('__') ? <CreatorSupportLauncher /> : null}
      </div>}
    </div>
  )
}

const campaignSections = [
  { id: 'campaign-overview', label: 'Overview' },
  { id: 'campaign-payouts', label: 'Rates' },
  { id: 'campaign-formats', label: 'Formats & brief' },
] as const

function subscribeToCampaignSection(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

const defaultCampaignSection = () => 'campaign-overview'

function CampaignNavigation() {
  const current = useSyncExternalStore(
    subscribeToCampaignSection,
    () => window.location.hash.slice(1) || defaultCampaignSection(),
    defaultCampaignSection,
  )
  return <nav aria-label="Campaign sections" className="workspace-section-navigation">
    {campaignSections.map(({ id, label }) => <a key={id} href={`#${id}`} aria-current={current === id ? 'location' : undefined}>{label}</a>)}
  </nav>
}

function inWorkspaceTitle(pathname: string) {
  if (pathname === '/creator/guide') return 'Creator guide'
  if (pathname === '/creator/payout-information') return 'Payout information'
  return (pathname.split('/').at(-1) || 'Overview').replace(/^./, first => first.toUpperCase())
}

export { CreatorHeader } from './creator-header'

export const fieldClass = 'creator-field'
export const areaClass = 'creator-field min-h-28 resize-y py-3'

export function Field({ label, hint, children }: { label: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <label className="creator-field-label">
      <span className="flex items-center justify-between gap-4 text-[13px] font-semibold text-[#3a3a3c]">
        <span className="min-w-0 flex-1">{label}</span>
        {hint ? <span className="text-right text-[11px] font-normal leading-4 text-[#858a91]">{hint}</span> : null}
      </span>
      {children}
    </label>
  )
}

function CreatorNavigation({ profile }: { profile: ReactNode }) {
  const router = useRouter()
  const { setOpenMobile } = useSidebar()
  const inGuide = router.pathname === '/creator/guide'
  const topic = creatorGuideTopic(router.query.topic, router.asPath)

  return (
    <Sidebar collapsible="icon" className="creator-navigation">
      <SidebarHeader className="flex-row items-center justify-between border-b border-[#eceef0] p-4 md:hidden"><span className="text-sm font-semibold">Creator Studio</span><button type="button" aria-label="Close navigation" onClick={() => setOpenMobile(false)} className="grid size-10 place-items-center rounded-xl hover:bg-[#f7f8f9]"><X className="size-5" /></button></SidebarHeader>
      <SidebarContent className="pt-4">
        <SidebarGroup>
          <SidebarGroupLabel>Creator Studio</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu aria-label="Creator Studio navigation">
            {creatorNav.map((item) => <SidebarMenuItem key={item.href}><SidebarMenuButton asChild isActive={router.pathname === item.href || item.href === '/creator/studio' && studioPaths.has(router.pathname)} tooltip={item.label} className="creator-nav-link"><Link href={item.href} prefetch={false} aria-label={item.label} aria-current={router.pathname === item.href || item.href === '/creator/studio' && studioPaths.has(router.pathname) ? 'page' : undefined} onClick={() => setOpenMobile(false)}><CreatorIcon name={item.asset} className="size-5" /><span className="inline-flex items-center gap-2">{item.label}{item.href === '/creator/studio' && <span className="shrink-0 rounded-full bg-[#eaf7ff] px-1.5 py-0.5 text-[9px] font-medium leading-none text-[#008bd0]">New</span>}</span></Link></SidebarMenuButton></SidebarMenuItem>)}
          </SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Creator guide</SidebarGroupLabel>
          <SidebarGroupContent><SidebarMenu aria-label="Guide topics">
            {creatorGuideTopics.map((item) => <SidebarMenuItem key={item.id}><SidebarMenuButton asChild isActive={inGuide && topic === item.id} tooltip={item.label} className="creator-guide-nav-link"><Link href={creatorGuideHref(item.id)} prefetch={false} aria-label={item.label} aria-current={inGuide && topic === item.id ? 'page' : undefined} onClick={() => setOpenMobile(false)}><CreatorIcon name={item.icon} className="size-4" /><span>{item.label}</span></Link></SidebarMenuButton></SidebarMenuItem>)}
          </SidebarMenu></SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter><SidebarMenu><SidebarMenuItem><DiscordSupport /></SidebarMenuItem></SidebarMenu>{profile}</SidebarFooter>
    </Sidebar>
  )
}

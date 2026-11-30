import { recentStudioEpisodes } from './studio-preview-media'
import Link from 'next/link'
import { MoggingIcon } from '@/components/ui/mogging-icon'
import { ArrowUpRight, LockKeyhole } from '@/components/ui/mogging-glyphs'
import { SkeletonImage } from '@/components/ui/skeleton-image'
import { toast } from 'sonner'
import useSWRImmutable from 'swr/immutable'
import { activeBeatEditCampaign } from '@/lib/creator/beat-edit-campaign'
import { type CreatorSprint } from '@/lib/creator/sprints'
import { apiGet } from '@/lib/api/client'
import { CreatorShell } from './creator-shell'
import type { CreatorDashboard } from './types'
import styles from './creator-studio.module.css'

type PostAccess = 'loading' | 'locked' | 'allowed'
const tools = [
  { id: 'cta', icon: 'cta-card', name: 'CTA', description: 'Create an end card, overlay, or app preview.', action: 'Create a CTA', href: '/creator/cta-generator' },
  { id: 'post', icon: 'post-compose', name: 'Post', description: 'Pick a style to start with a ready-to-edit video.', action: 'Create a post', href: '/creator/video-studio' },
] as const
type Creation = (typeof tools)[number]['id']

function StudioPreviewStack({ kind }: { kind: Creation }) {
  return <div className={styles.illustration} aria-hidden="true">
    <div className={`${styles.stack} ${styles[kind]}`}>
      {(kind === 'post'
        ? [recentStudioEpisodes.inde.poster, recentStudioEpisodes.gemma.poster, recentStudioEpisodes.nose.poster]
        : ['marlon', 'tom-holland', 'zendaya'].map(person => `/creator/studio-previews/cta-${person}-report.webp`)
      ).map(src => <div key={src} className={`${styles.screen} ${kind === 'cta' ? styles.phone : ''}`}>
        <span className="relative block size-full"><SkeletonImage src={src} unoptimized={kind === 'post'} alt="" sizes="(max-width: 640px) 50px, 94px" /></span>
      </div>)}
    </div>
  </div>
}

export function CreatorStudioChooser({ postAccess }: { postAccess: PostAccess }) {
  return <div className={styles.studio}>
    <header className={styles.header}><h1>What do you want to create?</h1></header>
    <div className={styles.cards}>
      {tools.map(tool => {
        const locked = tool.id === 'post' && postAccess !== 'allowed'
        const content = <>
          <StudioPreviewStack kind={tool.id} />
          <div className={styles.body}><div className={styles.name}><MoggingIcon name={tool.icon} className="size-[19px] shrink-0" /><h2>{tool.name}</h2></div><p>{tool.description}</p></div>
          <div className={styles.action}>{locked ? <><span>{postAccess === 'loading' ? 'Checking access…' : 'Selected creators only'}</span><LockKeyhole size={15} strokeWidth={1.6} /></> : <><span>{tool.action}</span><ArrowUpRight size={17} strokeWidth={1.6} /></>}</div>
        </>
        return locked ? <button key={tool.id} type="button" disabled={postAccess === 'loading'} onClick={() => toast('Coming soon', { id: 'creator-post-coming-soon', description: 'Post is currently available to early access creators.', icon: <LockKeyhole size={18} strokeWidth={1.6} /> })} className={`${styles.card} ${styles.locked}`} aria-label={`${tool.name} — ${postAccess === 'loading' ? 'checking access' : 'locked, available to selected creators'}`}>{content}</button> : <Link key={tool.id} href={tool.href} prefetch={false} className={styles.card}>{content}</Link>
      })}
    </div>
  </div>
}

export default function CreatorStudio() {
  const { data, isLoading } = useSWRImmutable<CreatorDashboard>('/api/creator?view=profile', apiGet)
  const canSeeCampaigns = data?.profile && data.profile.authStatus !== 'suspended'
  const { data: campaigns, isLoading: loadingCampaigns } = useSWRImmutable<{ sprints: CreatorSprint[] }>(canSeeCampaigns ? '/api/creator/sprints' : null, apiGet)
  const hasPostAccess = canSeeCampaigns && (data.profile?.videoStudioAccess || activeBeatEditCampaign(campaigns?.sprints ?? []))
  const postAccess: PostAccess = hasPostAccess ? 'allowed' : isLoading || loadingCampaigns ? 'loading' : 'locked'
  return <CreatorShell><CreatorStudioChooser postAccess={postAccess} /></CreatorShell>
}

import type { GetServerSideProps } from 'next'
import Link from 'next/link'
import { ArrowLeft } from '@/components/ui/mogging-glyphs'
import CreatorVideoStudio from '@/components/creator/creator-video-studio'
import { CreatorShell } from '@/components/creator/creator-shell'
import { MarlonPostFormat, PostFormatChoices } from '@/components/creator/content-style-picker'
import { getAuthSession } from '@/lib/auth/session'
import { activeBeatEditCampaign } from '@/lib/creator/beat-edit-campaign'
import { getCreatorProfile } from '@/lib/creator/service'
import { listCreatorSprints } from '@/lib/creator/sprint-service'

type Props = { canCreateNarratedPosts: boolean; marlonCampaignId: string | null; session?: null }

export default function VideoStudioPage({ canCreateNarratedPosts, marlonCampaignId }: Props) {
  return <CreatorShell>
    {canCreateNarratedPosts ? <CreatorVideoStudio trackExports marlonCampaignId={marlonCampaignId} /> : marlonCampaignId ? (
      <div className="mx-auto max-w-5xl">
        <Link href="/creator/studio" className="mb-4 inline-flex min-h-11 items-center gap-2 text-xs text-zinc-500 hover:text-zinc-950"><ArrowLeft className="size-3.5" />Studio</Link>
        <h1 className="mb-6 text-3xl font-semibold tracking-tight">Creator video studio</h1>
        <PostFormatChoices><MarlonPostFormat campaignId={marlonCampaignId} /></PostFormatChoices>
      </div>
    ) : null}
  </CreatorShell>
}

export const getServerSideProps: GetServerSideProps<Props> = async ({ req, res }) => {
  res.setHeader('Cache-Control', 'private, no-store')
  const userId = (await getAuthSession(req, res))?.user?.id
  if (!userId) return { props: { session: null, canCreateNarratedPosts: false, marlonCampaignId: null } }

  const profile = await getCreatorProfile(userId)
  if (!profile || profile.authStatus === 'suspended') return { notFound: true }

  const campaign = activeBeatEditCampaign(await listCreatorSprints(false, userId))
  if (!profile.videoStudioAccess && !campaign) return { notFound: true }

  return { props: { canCreateNarratedPosts: profile.videoStudioAccess, marlonCampaignId: campaign?.id ?? null } }
}

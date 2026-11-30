import type { GetServerSideProps } from 'next'
import dynamic from 'next/dynamic'
import { CreatorShell } from '@/components/creator/creator-shell'
import { getAuthSession } from '@/lib/auth/session'
import { getCreatorProfile } from '@/lib/creator/service'
import { listCreatorSprints } from '@/lib/creator/sprint-service'
import { requireVideoStudioAccess } from '@/lib/creator/studio-submission'
import { isBeatEditCampaign, usesBeatStudioSubmissionFlow } from '@/lib/creator/beat-edit-campaign'

const BeatStudio = dynamic(() => import('@/components/creator/beat-studio'), { ssr: false })
export default function BeatStudioPage({ campaignId, submitAfterDownload }: { campaignId?: string; submitAfterDownload?: boolean }) {
  return <CreatorShell><BeatStudio campaignId={campaignId} submitAfterDownload={submitAfterDownload} /></CreatorShell>
}

export const getServerSideProps: GetServerSideProps = async ({ req, res, query }) => {
  res.setHeader('Cache-Control', 'private, no-store')
  const session = await getAuthSession(req, res)
  if (!session?.user?.id) return { redirect: { destination: '/creator', permanent: false } }
  if (query.campaign === undefined) {
    try {
      await requireVideoStudioAccess(session.user.id)
    } catch (error) {
      if (error instanceof Error && 'status' in error && error.status === 403) return { notFound: true }
      throw error
    }
    return { props: {} }
  }
  const profile = await getCreatorProfile(session.user.id)
  if (!profile || profile.authStatus === 'suspended') return { notFound: true }
  const campaigns = await listCreatorSprints(false, session.user.id)
  const campaign = campaigns.find(item => item.id === query.campaign)
  if (!campaign || !isBeatEditCampaign(campaign)) return { notFound: true }
  return { props: { campaignId: campaign.id, submitAfterDownload: usesBeatStudioSubmissionFlow(campaign.id) } }
}

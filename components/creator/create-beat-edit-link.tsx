import Link from 'next/link'
import { beatStudioHref, usesBeatStudioSubmissionFlow } from '@/lib/creator/beat-edit-campaign'
import { Button } from '@/components/ui/button'
import type { CreatorSprint } from '@/lib/creator/sprints'
import { CampaignStudioIntro } from './campaign-studio-intro'
import { CreatorIcon } from './creator-icon'

export function CreateBeatEditLink({ sprint }: { sprint: Pick<CreatorSprint, 'id' | 'terms'> }) {
  if (usesBeatStudioSubmissionFlow(sprint.id)) return <div className="mt-4 flex justify-center">
    <CampaignStudioIntro sprint={sprint} kind="marlon">
      <Button type="button" size="lg" className="rounded-full bg-black text-white hover:bg-neutral-800">
        <CreatorIcon name="studio" className="size-5" /> Create with Mogging
      </Button>
    </CampaignStudioIntro>
  </div>

  return <div className="mt-4">
    <Button asChild variant="outline">
      <Link href={beatStudioHref(sprint.id)} prefetch={false}>
        <CreatorIcon name="cta" className="size-5" /> Create with Mogging
      </Link>
    </Button>
  </div>
}

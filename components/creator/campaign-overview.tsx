import Image from 'next/image'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Sparkles, Send } from '@/components/ui/mogging-glyphs'
import { Button } from '@/components/ui/button'
import { campaignStudioKind } from '@/lib/creator/beat-edit-campaign'
import { launchCampaign } from '@/lib/creator/campaign-launch'
import { CampaignStudioIntro } from './campaign-studio-intro'
import { campaignTimeLabel } from '@/lib/creator/campaign-preview'
import { campaignBudgetState } from '@/lib/creator/campaign-budget-state'
import { motionEase, motionTiming } from '@/lib/creator/motion-presets'
import { sprintMoney, sprintPhase, type CreatorSprint } from '@/lib/creator/sprints'
import { SocialPlatformLogo } from '@/components/brand/social-platform-logo'
import { CampaignSubmissionBudget } from './campaign-submission-budget'
import { SprintStatus } from './campaign-summary'
import styles from './campaign-overview.module.css'

const logoHues: Record<string, number> = {
  'feature-comparison': 209,
  'detailed-analysis': 35,
  'general-looksmaxxing': 154,
  facial: 277,
  marlon: 154,
}

function campaignLogoHue(sprint: CreatorSprint) {
  let hash = 2166136261
  for (const character of sprint.id) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  const position = (hash >>> 0) / 4294967296
  const key = campaignStudioKind(sprint) || launchCampaign(sprint.terms)?.key
  const base = key ? logoHues[key] : undefined
  return base === undefined ? position * 360 : base - 7 + position * 14
}

export function CampaignOverview({ sprint, contentAllocatedCents }: { sprint: CreatorSprint; contentAllocatedCents?: number }) {
  const reduced = useReducedMotion()
  const budget = campaignBudgetState(sprint)
  const phase = sprintPhase(sprint)
  const active = phase === 'active'
  const studioKind = active ? campaignStudioKind(sprint) : null
  const canSubmit = active && !budget.locked
  return <motion.header
    id="campaign-overview"
    initial={reduced ? false : { opacity: 0, y: 6 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: reduced ? 0 : motionTiming.enter, ease: motionEase }}
    className={styles.hero}
  >
    <div className={styles.art} style={{ '--campaign-hue': campaignLogoHue(sprint) } as CSSProperties} aria-hidden="true"><Image src="/brand/creator-mark.png" width={64} height={64} alt="" /></div>
    <div className={styles.identity}>
      <div className={styles.status}><SprintStatus sprint={sprint} />{(active || phase === 'scheduled') && <span>{campaignTimeLabel(sprint)}</span>}</div>
      <h1>{sprint.name}</h1>
      <div className={styles.platforms} aria-label="Publishing platforms">
        {sprint.terms.platforms.map(platform => <span key={platform}><SocialPlatformLogo platform={platform} className="size-3.5" />{platform === 'tiktok' ? 'TikTok' : 'Instagram'}</span>)}
      </div>
    </div>
    <div className={styles.details}>
      {(studioKind || canSubmit) && <div className={styles.actions}>
        {studioKind && <CampaignStudioIntro sprint={sprint} kind={studioKind}>
          <Button type="button"><Sparkles aria-hidden="true" /> Create a post</Button>
        </CampaignStudioIntro>}
        {canSubmit && <Button asChild variant={studioKind ? 'outline' : 'default'}>
          <Link href={`/creator/submissions?new=1&sprint=${sprint.id}`}><Send aria-hidden="true" /> Submit a post</Link>
        </Button>}
      </div>}
      <dl className={styles.budget}>
        <dt>Campaign budget allocated</dt>
        <dd>{sprintMoney((contentAllocatedCents ?? budget.allocatedCents) + (sprint.bonusUsedCents ?? 0))} <span>/ {sprintMoney(sprint.budgetCents + (sprint.terms.bonusBudgetCents ?? 0))}</span></dd>
      </dl>
      <CampaignSubmissionBudget sprint={sprint} />
    </div>
  </motion.header>
}

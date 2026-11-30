import type { ScoreComponent } from '@/lib/admin/creator-score-policy'

export type CreatorProgressReport = {
  score: {
    total: number
    assessed: boolean
    deductions: number
    components: Pick<ScoreComponent, 'id' | 'label' | 'points' | 'maximum' | 'status'>[]
  } | null
  preferredPayout: { unlocked: boolean; increasePercent: number; reviewTarget: number }
  dailyConversions: { day: string; conversions: number }[]
  linkClicks: number
  directConversions: number
  referralEarnedCents: number
  analysesDriven: number
}

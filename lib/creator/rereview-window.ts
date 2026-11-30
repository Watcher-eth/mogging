import { and, eq, gte } from 'drizzle-orm'
import type { db } from '@/lib/db'
import * as schema from '@/lib/db/schema'

type RereviewDatabase = { query: Pick<(typeof db)['query'], 'creatorCampaignTransfers' | 'creatorSprints' | 'creatorSubmissionUpdates'> }

const weekMs = 7 * 24 * 60 * 60 * 1000

export async function submissionRereviewRestriction(
  database: RereviewDatabase,
  submissionId: string,
  campaignId: string,
  now: Date,
) {
  // A transfer for an expired campaign may change the rate card and destination.
  // This window follows the campaign that originally accepted the post.
  const transfer = await database.query.creatorCampaignTransfers.findFirst({
    where: eq(schema.creatorCampaignTransfers.submissionId, submissionId),
    columns: { fromSprintId: true },
  })
  const campaign = await database.query.creatorSprints.findFirst({
    where: eq(schema.creatorSprints.id, transfer?.fromSprintId ?? campaignId),
    columns: { budgetPoolId: true, startsAt: true, endsAt: true, endedAt: true, budgetFilledAt: true },
  })
  if (!campaign) return null
  const pool = campaign.budgetPoolId ? await database.query.creatorSprints.findFirst({
    where: eq(schema.creatorSprints.id, campaign.budgetPoolId),
    columns: { budgetFilledAt: true },
  }) : campaign
  const closedAt = Math.min(
    (campaign.endedAt ?? campaign.endsAt).getTime(),
    pool?.budgetFilledAt ? Math.max(campaign.startsAt.getTime(), pool.budgetFilledAt.getTime()) : Infinity,
  )
  if (now.getTime() < closedAt) return null
  if (now.getTime() >= closedAt + weekMs) return 'The seven-day rereview window for this campaign has ended.'

  const request = await database.query.creatorSubmissionUpdates.findFirst({
    where: and(
      eq(schema.creatorSubmissionUpdates.submissionId, submissionId),
      eq(schema.creatorSubmissionUpdates.type, 'rereview_requested'),
      gte(schema.creatorSubmissionUpdates.createdAt, new Date(closedAt)),
    ),
    columns: { id: true },
  })
  return request ? 'This post already used its one rereview after the campaign closed.' : null
}

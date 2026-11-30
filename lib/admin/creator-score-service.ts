import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { readCreatorScores } from '@/lib/creator/score-data'
import { ApiError } from '@/lib/api/http'
import { CREATOR_SCORE_VERSION, type CreatorScore, type CreatorScoreReport, type ScoreHistoryEntry } from './creator-score-policy'

export type ScoreTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

// The transaction-wide lock prevents duplicate baselines and out-of-order snapshots.
export async function reconcileCreatorScoresInTransaction(tx: ScoreTransaction, reason: string, actor: string | null = null): Promise<CreatorScoreReport> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('creator-score-history-v1', 0))`)
  const now = new Date()
  const scores = await readCreatorScores(tx, now)
  const previousRows = await tx.execute(sql`select distinct on (creator_profile_id) creator_profile_id,score,source_hash,delta,created_at from creator_score_history order by creator_profile_id,created_at desc,id desc`)
  const previous = new Map(previousRows.map(row => [row.creator_profile_id as string, row]))
  const inserts: { id: string; creatorId: string; score: CreatorScore; hash: string; delta: number; reason: string; actor: string | null; at: string }[] = []
  const creators = scores.map(score => {
    const old = previous.get(score.creatorId)
    // SQL row order is not guaranteed; stable penalty order is part of the fingerprint.
    score.penalties.sort((a, b) => a.id.localeCompare(b.id))
    const hash = createHash('sha256').update(JSON.stringify(score)).digest('hex')
    const changed = hash !== old?.source_hash
    const delta = old ? score.total - (old.score as CreatorScore).total : 0
    if (changed) inserts.push({ id: crypto.randomUUID(), creatorId: score.creatorId, score, hash, delta, reason: old ? reason : 'Initial score baseline', actor, at: now.toISOString() })
    return { ...score, rank: null as number | null, updatedAt: changed ? now.toISOString() : new Date(old!.created_at as string).toISOString(), delta: changed ? delta : Number(old?.delta || 0) }
  })
  if (inserts.length) await tx.execute(sql`insert into creator_score_history(id,creator_profile_id,score,source_hash,delta,reason,actor,created_at)
    select r.id,r."creatorId",r.score,r.hash,r.delta,r.reason,r.actor,r.at::timestamp from jsonb_to_recordset(${JSON.stringify(inserts)}::jsonb) as r(id text,"creatorId" text,score jsonb,hash text,delta integer,reason text,actor text,at text)`)
  creators.sort((a, b) => Number(b.assessed) - Number(a.assessed) || b.total - a.total || a.name.localeCompare(b.name) || a.creatorId.localeCompare(b.creatorId))
  let rank = 0
  for (const creator of creators) if (creator.assessed) creator.rank = ++rank
  return { creators, generatedAt: now.toISOString(), version: CREATOR_SCORE_VERSION }
}

export async function reconcileCreatorScores(reason = 'Automatic refresh: verified metrics, activity and warnings', actor: string | null = null) {
  return db.transaction(async tx => {
    await tx.execute(sql`set local statement_timeout = '20s'`)
    return reconcileCreatorScoresInTransaction(tx, reason, actor)
  })
}

export async function getCreatorScoreHistory(creatorId: string, before?: string): Promise<{ entries: ScoreHistoryEntry[]; nextCursor: string | null }> {
  const exists = await db.execute(sql`select id from creator_profiles where id=${creatorId}`)
  if (!exists.length) throw new ApiError(404, 'Creator not found')
  const rows = await db.execute(sql`select id,score,delta,reason,actor,created_at from creator_score_history where creator_profile_id=${creatorId}
    ${before ? sql`and (created_at,id) < (select created_at,id from creator_score_history where id=${before} and creator_profile_id=${creatorId})` : sql``}
    order by created_at desc,id desc limit 51`)
  const entries = rows.slice(0, 50).map(row => ({ id: row.id as string, score: row.score as CreatorScore, delta: Number(row.delta), reason: row.reason as string, actor: row.actor as string | null, createdAt: new Date(row.created_at as string).toISOString() }))
  return { entries, nextCursor: rows.length > 50 ? entries[entries.length - 1].id : null }
}

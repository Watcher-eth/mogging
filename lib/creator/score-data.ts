import { sql } from 'drizzle-orm'
import type { db } from '@/lib/db'
import { calculateCreatorScores, type ScoreInput } from '@/lib/admin/creator-score-policy'
import { referralSubmissionCount } from './referral-submission-count'

export async function readCreatorScores(source: Pick<typeof db, 'execute'>, now: Date, creatorId?: string) {
  const [row] = await source.execute(sql`
    with creators as (select id,display_name as name from creator_profiles
      ${creatorId ? sql`where id=${creatorId}` : sql``}), posts as (
      select s.id,s.creator_profile_id as "creatorId",s.sprint_id as "campaignId",s.status,
        s.admin_view_count_threshold as views,s.admin_us_audience_percent as audience,
        coalesce(s.posted_at,(select min(u.created_at) from creator_submission_updates u where u.submission_id=s.id and u.type='submitted'),s.created_at) as "postedAt",
        coalesce(s.sprint_terms,c.terms) as terms,
        case when s.status in ('approved','paid') then coalesce(s.approved_amount_cents,0) else 0 end as "earnedCents",
        coalesce((s.bonus_placement->>'bioLinkVerified')::boolean,false) as "bioVerified",
        s.bonus_placement->>'checkedAt' as "bioCheckedAt",s.social_account_id as "accountId", s.studio_generation_id as "studioGenerationId"
      from creator_submissions s left join creator_sprints c on c.id=s.sprint_id join creators owner on owner.id=s.creator_profile_id where not s.is_draft
    ), warnings as (
      select id,creator_profile_id as "creatorId",category,penalty_points as points,submission_id as "submissionId",(resolved_at is not null) as resolved,created_at as "createdAt" from creator_internal_warnings where creator_profile_id in (select id from creators)
    ), accounts as (select id,creator_profile_id as "creatorId",followers from creator_social_accounts where creator_profile_id in (select id from creators)), payments as (
      select creator_profile_id as "creatorId",submission_id as "submissionId",amount_cents as cents,currency from creator_payments where creator_profile_id in (select id from creators) and status in ('pending','processing','paid')
    ), referrals as (
      select r.inviter_id as "creatorId", ${referralSubmissionCount(sql`r.invitee_id`, sql`r.created_at`)} as "submittedPosts"
      from creator_referrals r join creators owner on owner.id=r.inviter_id
      join creator_profiles invitee on invitee.id=r.invitee_id
      where r.blocked_reason is null and invitee.auth_status <> 'suspended'
    ), campaigns as (select id,name from creator_sprints)
    select json_build_object('creators',(select coalesce(json_agg(r),'[]'::json) from creators r),'posts',(select coalesce(json_agg(r),'[]'::json) from posts r),
      'warnings',(select coalesce(json_agg(r),'[]'::json) from warnings r),'accounts',(select coalesce(json_agg(r),'[]'::json) from accounts r),
      'payments',(select coalesce(json_agg(r),'[]'::json) from payments r),'referrals',(select coalesce(json_agg(r),'[]'::json) from referrals r),'campaigns',(select coalesce(json_agg(r),'[]'::json) from campaigns r)) as input
  `)
  return calculateCreatorScores(row.input as ScoreInput, now)
}

import { sql, type SQLWrapper } from 'drizzle-orm'

export function referralSubmissionCount(inviteeId: SQLWrapper, joinedAt: SQLWrapper) {
  return sql<number>`(select count(*)::int from creator_submissions post
    where post.creator_profile_id = ${inviteeId} and post.created_at >= ${joinedAt}
      and not post.is_draft and post.post_url is not null and post.status <> 'rejected')`
}

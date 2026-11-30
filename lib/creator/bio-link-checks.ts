import { and, desc, eq, sql } from 'drizzle-orm'
import { db, schema } from '@/lib/db'
import { checkPublicBioLink, type BioLinkStatus } from './referral-placement'

export type SubmissionBioLinkCheck = {
  version?: 2
  status: BioLinkStatus
  checkedAt: string
  handle: string
  reason?: 'no_tracking_link'
}

export async function checkSubmissionBioLink(
  account: Pick<typeof schema.creatorSocialAccounts.$inferSelect, 'id' | 'creatorProfileId' | 'platform' | 'handle'>,
): Promise<SubmissionBioLinkCheck | null> {
  if (!account.handle || (account.platform !== 'tiktok' && account.platform !== 'instagram')) return null
  const [link] = await db.select({ publicUrl: schema.creatorTrackingLinks.publicUrl })
    .from(schema.creatorTrackingLinks)
    .innerJoin(schema.creatorSocialAccounts, eq(schema.creatorSocialAccounts.id, schema.creatorTrackingLinks.socialAccountId))
    .where(and(eq(schema.creatorSocialAccounts.creatorProfileId, account.creatorProfileId), eq(schema.creatorSocialAccounts.handle, account.handle), eq(schema.creatorSocialAccounts.platform, account.platform), eq(schema.creatorTrackingLinks.isActive, true)))
    .orderBy(desc(sql`${schema.creatorSocialAccounts.id} = ${account.id}`), desc(schema.creatorTrackingLinks.createdAt))
    .limit(1)
  if (!link) return { version: 2, status: 'needs_review', reason: 'no_tracking_link', checkedAt: new Date().toISOString(), handle: account.handle }
  const status = await checkPublicBioLink(account.platform, account.handle, link.publicUrl)
  return { version: 2, status, checkedAt: new Date().toISOString(), handle: account.handle }
}

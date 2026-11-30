import { hasPreferredPayout, withPreferredPayout } from './preferred-payout'
import { campaignSubmissionPlatforms, GENERATED_FACIAL_CAMPAIGN_ID, withAnchorRequirement } from './facial-campaign-update'
import { creatorRetainerTerms } from './retainer'
import { isDeepStrictEqual } from 'node:util'
import { and, desc, eq, inArray, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db, schema } from '@/lib/db'
import { ApiError } from '@/lib/api/http'
import { compositionSchema, type VideoRecipe } from './video-composition'
import { creatorPostPlatform, creatorPostPlatformLabels, creatorPostUrlSchema } from './validation'
import { launchCampaign } from './campaign-launch'
import { sprintPhase, sprintFormat, type SprintTerms } from './sprints'
import { requireSubmissionBudget } from './campaign-budget-service'
import { canSeeCampaign } from './campaign-access'
import { getCreatorProfile, verifyCreatorPublishedPost } from './service'
import { recordSubmissionUpdate } from './submission-updates'
import { rethrowCreatorPostConflict } from './post-identity'

const exportIdentity = {
  id: z.string().uuid(), personId: z.string().trim().min(1).max(100), storyId: z.string().trim().min(1).max(160),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
}
const marlonExportSchema = z.object({
  kind: z.literal('marlon-edits'),
  style: z.enum(['faster', 'motion', 'cinematic']),
  title: z.string().max(60),
  duration: z.number().min(5).max(20),
  hasSoundtrack: z.boolean(),
  keepCaption: z.boolean(),
  ratio: z.enum(['1:1', '9:16', 'stretched']).optional(),
  cast: z.enum(['solo', 'duo']).optional(),
}).strict()
export type MarlonExport = z.infer<typeof marlonExportSchema>
export const studioGenerationSchema = z.object({
  ...exportIdentity,
  composition: z.union([compositionSchema, marlonExportSchema]),
}).strict()
export const studioPostSchema = z.object({ generationId: z.string().uuid(), postUrl: creatorPostUrlSchema, socialAccountId: z.string().uuid().nullable(), requirementsConfirmed: z.literal(true), tiktokAnchorLinked: z.boolean().optional() }).strict()
  .refine(input => creatorPostPlatform(input.postUrl) === 'youtube' ? input.socialAccountId === null : Boolean(input.socialAccountId), { path: ['socialAccountId'], message: 'Choose a matching posting account for TikTok or Instagram' })
export const studioCampaignAllows = canSeeCampaign
export function studioCampaignKey(recipe: VideoRecipe) { return recipe === 'measurement-explainer' ? 'feature-comparison' : 'detailed-analysis' }
export function studioCampaignMatches(terms: SprintTerms, recipe: VideoRecipe) {
  const key = studioCampaignKey(recipe)
  return launchCampaign(terms)?.key === key && (key !== 'detailed-analysis' || Boolean(terms.mgcSourceCampaignId || terms.submitOnPublish))
}

export async function requireVideoStudioAccess(userId: string) {
  const profile = await getCreatorProfile(userId)
  if (!profile?.videoStudioAccess || profile.authStatus === 'suspended') throw new ApiError(403, 'Creator Video Studio access is required')
  return profile
}

export async function claimStudioRequirementsReminder(userId: string) {
  const profile = await requireVideoStudioAccess(userId)
  const [claimed] = await db.update(schema.creatorProfiles)
    .set({ studioRequirementsSeenAt: sql`now()` })
    .where(and(
      eq(schema.creatorProfiles.id, profile.id),
      eq(schema.creatorProfiles.videoStudioAccess, true),
      ne(schema.creatorProfiles.authStatus, 'suspended'),
      or(isNull(schema.creatorProfiles.studioRequirementsSeenAt), lte(schema.creatorProfiles.studioRequirementsSeenAt, sql`now() - interval '7 days'`)),
    ))
    .returning({ id: schema.creatorProfiles.id })
  return { show: Boolean(claimed) }
}

type StudioGeneration = typeof schema.creatorStudioGenerations.$inferSelect

function isCampaignGeneration(generation: StudioGeneration) {
  return Boolean(generation.sprintId && generation.sprintTerms && generation.formatId &&
    generation.composition && 'recipe' in generation.composition)
}

function campaignExport(generation: StudioGeneration, retainer: Parameters<typeof creatorRetainerTerms>[1]) {
  const { id, composition, sprintId, sprintTerms } = generation
  if (!isCampaignGeneration(generation) || !composition || !sprintTerms) return null
  return {
    id, title: composition.title, youtubeAllowed: sprintId === GENERATED_FACIAL_CAMPAIGN_ID,
    submitOnPublish: Boolean(sprintTerms.submitOnPublish),
    campaignName: sprintTerms.submitOnPublish ? 'Detailed Facial Analysis' : sprintTerms.mgcSourceCampaignId ? 'Mogging Detailed Analysis MGC' : launchCampaign(sprintTerms)?.name ?? 'Campaign',
    minimumViews: Math.min(...creatorRetainerTerms(sprintTerms, retainer).milestones.map(item => item.views)),
  }
}

export async function listStudioGenerations(userId: string) {
  const profile = await requireVideoStudioAccess(userId)
  const table = schema.creatorStudioGenerations
  const generations = await db.query.creatorStudioGenerations.findMany({
    where: and(eq(table.creatorProfileId, profile.id), isNotNull(table.sprintId)),
    orderBy: [desc(table.createdAt)], limit: 20,
  })
  const submissions = await db.select({ generationId: schema.creatorSubmissions.studioGenerationId })
    .from(schema.creatorSubmissions).where(eq(schema.creatorSubmissions.creatorProfileId, profile.id))
  const submitted = new Set(submissions.map(post => post.generationId))
  return generations.flatMap(generation => {
    const receipt = submitted.has(generation.id) ? null : campaignExport(generation, profile.retainerTerms)
    return receipt ? [receipt] : []
  })
}

export async function listStudioHistory(userId: string) {
  const profile = await requireVideoStudioAccess(userId)
  const table = schema.creatorStudioGenerations
  const generations = await db.query.creatorStudioGenerations.findMany({
    where: eq(table.creatorProfileId, profile.id),
    orderBy: [desc(table.createdAt), desc(table.id)],
    limit: 20,
  })
  if (!generations.length) return []
  const posts = schema.creatorSubmissions
  const characterIds = [...new Set(generations.flatMap(({ personId }) =>
    personId.startsWith('private:') ? [personId.slice(8)] : [],
  ))]
  const characters = schema.creatorPrivateCharacters
  const workspaces = schema.creatorPrivateStudioWorkspaces
  const [submissions, privatePeople] = await Promise.all([
    db.select({ generationId: posts.studioGenerationId }).from(posts).where(and(
      eq(posts.creatorProfileId, profile.id),
      inArray(posts.studioGenerationId, generations.map(generation => generation.id)),
    )),
    characterIds.length ? db.select({ id: characters.id, name: characters.name }).from(characters)
      .innerJoin(workspaces, eq(workspaces.id, characters.workspaceId))
      .where(and(eq(workspaces.creatorProfileId, profile.id), inArray(characters.id, characterIds))) : [],
  ])
  const submitted = new Set(submissions.map(post => post.generationId))
  const names = new Map(privatePeople.map(person => [`private:${person.id}`, person.name]))
  return generations.flatMap(generation => {
    const { id, personId, composition } = generation
    if (!composition) return []
    const durationSeconds = 'durationMs' in composition ? composition.durationMs / 1000 : composition.duration
    const sculpture = 'scenes' in composition ? composition.scenes.find(scene => scene.sculpture)?.sculpture : undefined
    return [{
      id, personId, personName: names.get(personId), durationSeconds,
      title: composition.title,
      sculpture: sculpture && { model: sculpture.model, material: sculpture.material },
      submitted: submitted.has(id),
      campaign: submitted.has(id) ? null : campaignExport(generation, profile.retainerTerms),
    }]
  })
}

export type StudioHistoryEntry = Awaited<ReturnType<typeof listStudioHistory>>[number]

export async function registerStudioGeneration(userId: string, value: unknown) {
  const input = studioGenerationSchema.parse(value)
  const profile = await requireVideoStudioAccess(userId)
  const recipe = 'recipe' in input.composition ? input.composition.recipe : null
  const campaigns = recipe ? await db.query.creatorSprints.findMany({ orderBy: [desc(schema.creatorSprints.createdAt)] }) : []
  const campaign = campaigns.find(item => recipe && studioCampaignMatches(item.terms, recipe) &&
    item.terms.formats.some(format => format.active) && studioCampaignAllows(item.audience, profile.id) &&
    sprintPhase({ ...item, startsAt: item.startsAt.toISOString(), endsAt: item.endsAt.toISOString() }) === 'active')
  await db.insert(schema.creatorStudioGenerations).values({
    ...input, creatorProfileId: profile.id, sprintId: campaign?.id,
    sprintTerms: campaign?.terms, formatId: campaign?.terms.formats.find(format => format.active)?.id,
  }).onConflictDoNothing({ target: schema.creatorStudioGenerations.id })
  const saved = await db.query.creatorStudioGenerations.findFirst({ where: eq(schema.creatorStudioGenerations.id, input.id) })
  if (!saved || saved.creatorProfileId !== profile.id || saved.contentHash !== input.contentHash || saved.personId !== input.personId || saved.storyId !== input.storyId || !isDeepStrictEqual(saved.composition, JSON.parse(JSON.stringify(input.composition)))) throw new ApiError(409, 'This export identity has already been used')
  return campaignExport(saved, profile.retainerTerms) ?? { id: saved.id }
}

export async function submitStudioPost(userId: string, value: unknown) {
  const input = studioPostSchema.parse(value)
  const profile = await requireVideoStudioAccess(userId)
  const generation = await db.query.creatorStudioGenerations.findFirst({ where: and(eq(schema.creatorStudioGenerations.id, input.generationId), eq(schema.creatorStudioGenerations.creatorProfileId, profile.id)) })
  if (!generation) throw new ApiError(404, 'Studio export not found')
  const { sprintId, sprintTerms, formatId, composition } = generation
  if (!sprintId || !sprintTerms || !formatId || !composition || !('recipe' in composition)) {
    throw new ApiError(409, 'This export is not associated with a campaign')
  }
  const platform = creatorPostPlatform(input.postUrl)!
  if (!campaignSubmissionPlatforms({ id: sprintId, terms: sprintTerms }).includes(platform)) throw new ApiError(400, 'This platform is not accepted by the assigned campaign')
  const { socialAccount, postLink } = await verifyCreatorPublishedPost(profile.id, input)
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${postLink.key}, 0))`)
    const existing = await tx.query.creatorSubmissions.findFirst({ where: or(eq(schema.creatorSubmissions.postKey, postLink.key), eq(schema.creatorSubmissions.postUrl, input.postUrl)) })
    if (existing) {
      if (existing.creatorProfileId === profile.id && existing.studioGenerationId === generation.id) return existing
      throw new ApiError(409, 'This post has already been submitted')
    }
    const [campaign] = await tx.select().from(schema.creatorSprints).where(eq(schema.creatorSprints.id, sprintId)).for('update')
    if (!campaign || sprintPhase({ ...campaign, startsAt: campaign.startsAt.toISOString(), endsAt: campaign.endsAt.toISOString() }) !== 'active') throw new ApiError(409, 'The assigned campaign is no longer accepting posts')
    if (!studioCampaignAllows(campaign.audience, profile.id)) throw new ApiError(403, 'This campaign is not assigned to your creator account')
    await requireSubmissionBudget(tx, campaign.id, 0)
    const format = sprintFormat(sprintTerms, formatId)
    if (!format) throw new ApiError(409, 'The saved campaign format is unavailable')
    const terms = { ...sprintTerms, platforms: campaignSubmissionPlatforms({ id: campaign.id, terms: sprintTerms }) }
    const submissionTerms = withAnchorRequirement(withPreferredPayout(creatorRetainerTerms(terms, profile.retainerTerms), hasPreferredPayout(profile.id)))
    const [submission] = await tx.insert(schema.creatorSubmissions).values({
      creatorProfileId: profile.id,
      socialAccountId: socialAccount?.id,
      studioGenerationId: generation.id,
      sprintId,
      sprintTerms: submissionTerms,
      formatId,
      title: composition.title,
      platform: creatorPostPlatformLabels[platform],
      tiktokAnchorLinked: platform === 'tiktok' && input.tiktokAnchorLinked === true,
      postUrl: postLink.url,
      postKey: postLink.key,
      requirementsConfirmedAt: new Date(),
      isDraft: false,
      status: 'pending',
    }).returning()
    await recordSubmissionUpdate(tx, submission.id, 'submitted', submissionTerms.retainer ? 'Posted under the per-video retainer. Add analytics to verify the minimum audience; no view minimum applies.' : 'Posted from Creator Video Studio. Analytics can be added at the first campaign milestone.')
    return submission
  }).catch(rethrowCreatorPostConflict)
}

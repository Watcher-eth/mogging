import type { NextApiRequest, NextApiResponse } from 'next'
import { and, desc, eq, lt, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db, schema } from '@/lib/db'
import { ApiError, handleApiError, json, methodNotAllowed } from '@/lib/api/http'
import { getRequestUserId } from '@/lib/auth/mobile-session'
import { readSkinAgeComparison } from '@/lib/analysis-v2/skin-age-cohort'
import { monitorBackend } from '@/lib/reliability/monitor'

export async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  res.setHeader('Cache-Control', 'no-store')
  try {
    const userId = await getRequestUserId(req, res)
    if (!userId) throw new ApiError(401, 'Your session expired. Restore purchases or sign in.')
    const { before } = z.object({ before: z.string().max(180).optional() }).parse(req.query)
    // Older apps render every history item as a scored report. Filter before
    // pagination so their cursors and page sizes still describe their history.
    const legacyReportsOnly = req.query.includeFaceStudies === '1' ? undefined
      : and(
        sql`${schema.analyses.metrics}->>'presentation' IS DISTINCT FROM 'face-study'`,
        sql`${schema.analyses.metrics}->>'presentation' IS DISTINCT FROM 'face-model'`,
      )
    const webReports = req.query.includeWebReports === '1' ? undefined
      : sql`${schema.analyses.metrics}->>'webOnly' IS DISTINCT FROM 'true'`
    const cursor = before ? z.tuple([z.string().datetime(), z.string().min(1).max(100)]).parse(before.split('|')) : null
    const evaluationDetails = req.query.includeEvaluationDetails === '1' && req.query.includeWebReports === '1'
    const rows = await db.select({
      photo: schema.photos, analysis: schema.analyses,
      ...(evaluationDetails && !cursor ? { total: sql<number>`count(*) over ()`.mapWith(Number) } : {}),
    }).from(schema.analyses)
      .innerJoin(schema.photos, eq(schema.photos.id, schema.analyses.photoId))
      .where(and(eq(schema.photos.userId, userId), eq(schema.photos.photoType, 'face'), eq(schema.analyses.status, 'complete'),
        legacyReportsOnly, webReports,
        cursor ? or(lt(schema.analyses.createdAt, new Date(cursor[0])), and(eq(schema.analyses.createdAt, new Date(cursor[0])), lt(schema.analyses.id, cursor[1]))) : undefined))
      .orderBy(desc(schema.analyses.createdAt), desc(schema.analyses.id)).limit(50)
    const queued = req.query.includeWebReports === '1' ? await db.select({ id: schema.analyses.id })
      .from(schema.analyses).innerJoin(schema.photos, eq(schema.photos.id, schema.analyses.photoId))
      .where(and(eq(schema.photos.userId, userId),
        sql`${schema.analyses.metrics}->>'presentation' = 'face-model'`,
        sql`${schema.analyses.metrics} #>> '{webAnalysis,status}' IN ('pending', 'processing')`)).limit(1) : null
    const webReport = rows[0]?.analysis.metrics?.webReportV2 as { skinAgeYears?: unknown } | undefined
    const skinAge = evaluationDetails && !cursor && typeof webReport?.skinAgeYears === 'number'
      ? await readSkinAgeComparison(userId).catch(() => undefined)
      : undefined
    const total = evaluationDetails && !cursor ? rows[0]?.total ?? 0 : undefined
    return json(res, 200, { ...(skinAge ? { skinAge } : {}), ...(total !== undefined ? { total } : {}), ...(queued ? { processing: queued.length > 0 } : {}), reports: rows.map(({ photo, analysis }) => ({
      photo: { id: photo.id, imageUrl: photo.imageUrl, gender: photo.gender,
        ...(evaluationDetails && photo.latitude != null && photo.longitude != null
          && Math.abs(photo.latitude) <= 90 && Math.abs(photo.longitude) <= 180
          ? { location: { latitude: Number(photo.latitude.toFixed(2)), longitude: Number(photo.longitude.toFixed(2)) } } : {}),
      }, analysis,
    })), next: rows.length === 50 ? `${rows[rows.length - 1].analysis.createdAt.toISOString()}|${rows[rows.length - 1].analysis.id}` : null })
  } catch (error) { return handleApiError(error, res) }
}
export default monitorBackend('mobile/reports', handler)

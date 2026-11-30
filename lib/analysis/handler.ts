import { markEvaluationStarted, monitorBackend } from '@/lib/reliability/monitor'
import { createHash, randomUUID } from 'crypto'
import type { NextApiRequest, NextApiResponse } from 'next'
import type { ZodType } from 'zod'
import { eq } from 'drizzle-orm'
import { ApiError, handleApiError, json, methodNotAllowed, parseBody } from '@/lib/api/http'
import { analyzeAndSave, analyzeAndSaveSchema, type AnalyzeAndSaveInput } from './analyze'
import { getOrSetAnonymousActorId } from '@/lib/auth/anonymous'
import { getAnonymousProfile } from '@/lib/auth/anonymousProfile'
import { getRequestUserId } from '@/lib/auth/mobile-session'
import { enforceRateLimit } from '@/lib/api/rateLimit'
import { hairColorSchema, normalizeApparentAge, skinColorSchema } from '@/lib/appearance/types'
import { db, schema } from '@/lib/db'
import { env } from '@/lib/env'
import { reserveEvaluation, finishEvaluation, EvaluationProcessingError } from '@/lib/payments/entitlements'
import { recordServerEvent } from '@/lib/analytics/events'

export function createAnalyzeHandler(run: typeof analyzeAndSave = analyzeAndSave, bodySchema: ZodType<AnalyzeAndSaveInput> = analyzeAndSaveSchema, requestNamespace = '') {
return async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  const requestIdHeader = req.headers['x-mogging-request-id']
  const clientRequestId = (Array.isArray(requestIdHeader) ? requestIdHeader[0] : requestIdHeader) || randomUUID()
  const requestId = requestNamespace + clientRequestId
  const startedAt = Date.now()
  let reservation: Awaited<ReturnType<typeof reserveEvaluation>> | null = null
  let generationReturned = false
  let analyticsAccountId: string | undefined
  const header = (name: string) => typeof req.headers[name] === 'string' ? req.headers[name] as string : ''
  const validId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  const flowId = header('x-mogging-flow-id')
  const evaluationId = header('x-mogging-evaluation-id')
  const trackedWeb = requestNamespace === 'web-v2:' && validId(flowId) && validId(evaluationId)
  async function recordOutcome(eventName: 'evaluation_request_started' | 'evaluation_request_completed' | 'evaluation_request_failed', result?: unknown, reason?: string) {
    if (!trackedWeb) return
    const analysis = result && typeof result === 'object' && 'analysis' in result ? result.analysis as { id?: unknown } : null
    const hash = createHash('sha256').update(`${analyticsAccountId}:${requestId}:${eventName}`).digest('hex')
    await recordServerEvent({ eventName, eventId: `${hash.slice(0,8)}-${hash.slice(8,12)}-5${hash.slice(13,16)}-a${hash.slice(17,20)}-${hash.slice(20,32)}`,
      accountId: analyticsAccountId, sessionId: requestId, source: 'web_analysis', properties: {
        surface: 'web_analysis', flow_id: flowId, attempt_id: evaluationId, evaluation_id: evaluationId, request_id: requestId,
        ...(typeof analysis?.id === 'string' ? { report_id: analysis.id } : {}),
        duration_ms: Date.now() - startedAt, reason_code: reason,
      } })
  }

  try {
    await enforceRateLimit(req, res, { key: 'analyze', limit: 10, windowMs: 60 * 60 * 1000 })
    const userIdPromise = getRequestUserId(req, res)
    const body = parseBody(bodySchema, req.body)
    console.info('analyze:start', {
      requestId,
      contentLength: req.headers['content-length'] ?? null,
      imageDataChars: body.imageData.length,
      photoType: body.photoType,
      gender: body.gender,
      hasLandmarks: Boolean(body.landmarks),
    })
    const userId = await userIdPromise
    analyticsAccountId = userId || undefined
    if (env.AUTH_REQUIRED && !userId) {
      throw new ApiError(401, 'Authentication required')
    }
    const mobileInstallId = readMobileInstallId(req)
    const anonymousActorId = userId ? null : getOrSetAnonymousActorId(req, res)
    if (!userId) {
      throw new ApiError(401, 'Sign in before generating a paid report')
    }
    if (clientRequestId.length > 200) throw new ApiError(400, 'Invalid scan request ID')
    await recordOutcome('evaluation_request_started')

    const [anonymousProfile, userProfile] = await Promise.all([
      anonymousActorId ? getAnonymousProfile(anonymousActorId) : null,
      userId
        ? db.query.users.findFirst({
            where: eq(schema.users.id, userId),
            columns: {
              age: true,
              gender: true,
              skinColor: true,
            },
          })
        : null,
    ])
    const profileGender = userProfile?.gender ?? anonymousProfile?.gender ?? null
    const analysisGender = body.gender === 'other' && profileGender ? profileGender : body.gender
    const anonymousHairColor = hairColorSchema.safeParse(anonymousProfile?.hairColor).data ?? null
    const anonymousSkinColor = skinColorSchema.safeParse(anonymousProfile?.skinColor).data ?? null
    const userSkinColor = skinColorSchema.safeParse(userProfile?.skinColor).data ?? null

    if (userId) {
      try {
        const legacyMobileRetry = requestNamespace === 'mobile-v2:' && header('x-mogging-report-recovery') !== '1'
        reservation = await reserveEvaluation({ userId, mobileInstallId: mobileInstallId ?? undefined }, requestId,
          createHash('sha256').update(JSON.stringify(body)).digest('hex'), legacyMobileRetry)
      } catch (error) {
        if (error instanceof EvaluationProcessingError && header('x-mogging-report-recovery') !== '1') {
          // Existing mobile builds retry a dropped connection immediately. Wait
          // for their original request instead of returning a terminal-looking 409.
          const completed = await waitForExistingEvaluation(error.reservationId, startedAt + 105_000)
          if (completed) {
            const analysis = completed.analysis as { status?: string } | undefined
            await recordOutcome(analysis?.status === 'complete' ? 'evaluation_request_completed' : 'evaluation_request_failed', completed)
            return json(res, 200, completed)
          }
        }
        throw error
      }
      if (reservation.result) {
        const saved = reservation.result.analysis as { status?: string } | undefined
        await recordOutcome(saved?.status === 'complete' ? 'evaluation_request_completed' : 'evaluation_request_failed', reservation.result)
        return json(res, 200, { ...reservation.result, entitlements: reservation.summary })
      }
    }

    console.info('analyze:access-ready', { requestId, elapsedMs: Date.now() - startedAt })
    markEvaluationStarted(res)
    const result = await run({
      ...body,
      gender: analysisGender,
      userId,
      anonymousActorId,
      age: normalizeApparentAge(body.age ?? userProfile?.age ?? anonymousProfile?.age ?? null),
      name: body.name ?? anonymousProfile?.name ?? null,
      caption: body.caption ?? anonymousProfile?.social ?? null,
      hairColor: body.hairColor ?? anonymousHairColor,
      skinColor: body.skinColor ?? userSkinColor ?? anonymousSkinColor,
    }, reservation?.id)
    generationReturned = true
    const successful = result.analysis.status === 'complete'
    const entitlements = reservation ? {
      ...reservation.summary,
      evaluationCredits: Math.min(Number.MAX_SAFE_INTEGER, reservation.summary.evaluationCredits + (successful ? 0 : 1)),
    } : null
    const response = { ...result, entitlements, share: null }
    if (reservation) await finishEvaluation(reservation.id, response, successful)
    await recordOutcome(successful ? 'evaluation_request_completed' : 'evaluation_request_failed', response, successful ? undefined : 'evaluation_failed')

    console.info('analyze:finish', {
      requestId,
      elapsedMs: Date.now() - startedAt,
      deduped: result.deduped,
      analysisStatus: result.analysis.status,
      failureReason: result.analysis.failureReason ?? null,
      pslScore: result.analysis.pslScore ?? null,
      mobileInstallId,
    })

    return json(res, result.deduped ? 200 : 201, response)
  } catch (error) {
    await recordOutcome('evaluation_request_failed', undefined, error instanceof ApiError ? error.code : 'request_failed')
    if (reservation && !generationReturned) {
      await finishEvaluation(reservation.id, { analysis: { status: 'failed', failureReason: 'Unable to generate report. Please retry.' } }, false)
        .catch(refundError => console.error('analyze:credit-return-failed', reservation?.id, refundError))
    }
    console.error('analyze:error', {
      requestId,
      elapsedMs: Date.now() - startedAt,
      message: error instanceof Error ? error.message : String(error),
      name: error instanceof Error ? error.name : null,
    })
    return handleApiError(error, res)
  }
}

}

async function waitForExistingEvaluation(id: string, deadline: number) {
  while (Date.now() < deadline) {
    const row = await db.query.scanReservations.findFirst({
      where: eq(schema.scanReservations.id, id), columns: { status: true, result: true },
    })
    if (!row || row.status !== 'pending') return row?.result ?? null
    await new Promise(resolve => setTimeout(resolve, 750))
  }
  return null
}

function readMobileInstallId(req: NextApiRequest) {
  const header = req.headers['x-mogging-mobile-install-id']
  const value = Array.isArray(header) ? header[0] : header
  if (!value) return null
  const trimmed = value.trim()
  return trimmed.length >= 8 && trimmed.length <= 120 ? trimmed : null
}

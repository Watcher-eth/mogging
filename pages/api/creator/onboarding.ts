import type { NextApiRequest, NextApiResponse } from 'next'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getAuthSession } from '@/lib/auth/session'
import { ApiError, handleApiError, json, methodNotAllowed, parseBody } from '@/lib/api/http'
import { db, schema } from '@/lib/db'
import { creatorCountryCodes, creatorTermsVersion } from '@/lib/creator/onboarding'

const onboardingInput = z.object({
  countryCode: z.string().refine(code => creatorCountryCodes.includes(code), 'Choose a country'),
  termsVersion: z.literal(creatorTermsVersion),
  accepted: z.literal(true),
})

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
    const session = await getAuthSession(req, res)
    if (!session?.user?.id) throw new ApiError(401, 'Authentication required')
    const { countryCode, termsVersion } = parseBody(onboardingInput, req.body)
    const profiles = schema.creatorProfiles
    const [saved] = await db.update(profiles).set({
      countryCode,
      creatorTermsVersion: termsVersion,
      creatorTermsAcceptedAt: new Date(),
      signupRequired: false,
      updatedAt: new Date(),
    }).where(and(eq(profiles.userId, session.user.id), eq(profiles.signupRequired, true))).returning({ id: profiles.id })
    if (!saved) {
      const existing = await db.query.creatorProfiles.findFirst({
        where: eq(profiles.userId, session.user.id),
        columns: { id: true },
      })
      if (!existing) throw new ApiError(404, 'Creator profile not found')
    }
    res.setHeader('Cache-Control', 'private, no-store')
    return json(res, 200, { signupRequired: false })
  } catch (error) {
    return handleApiError(error, res)
  }
}

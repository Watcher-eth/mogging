import { unstable_cache } from 'next/cache'
import type { NextApiRequest, NextApiResponse } from 'next'
import { analyticsFilters, getAnalyticsDashboard } from '@/lib/admin/analytics'
import { getAppStoreSales } from '@/lib/admin/app-store-sales'
import { getRevenueCatMetrics } from '@/lib/admin/revenuecat-metrics'
import { requireCreatorAdmin } from '@/lib/admin/creator-auth'
import { ApiError, handleApiError, json, methodNotAllowed } from '@/lib/api/http'
import { enforceAdminReportLimit } from '@/lib/admin/request-limit'

// Shared across function instances; stale snapshots refresh in the background.
// Authentication still runs on every request before any cached data is read.
const reportCacheKey = ['admin-analytics-workspace-v17', process.env.ANALYTICS_REPORTING_FACTS ?? '0']
const getReport = unstable_cache(getAnalyticsDashboard, reportCacheKey, { revalidate: 60 })
const getLiveReport = unstable_cache(getAnalyticsDashboard, [...reportCacheKey, 'live'], { revalidate: 30 })
const getHistoricalReport = unstable_cache(getAnalyticsDashboard, [...reportCacheKey, 'historical'], { revalidate: 180 })

// Provider credentials can change on redeploy while Next's data cache persists.
const providerCacheScope = process.env.VERCEL_DEPLOYMENT_ID ?? 'local'
const getSparrow = unstable_cache(getAnalyticsDashboard, ['admin-project-sparrow-v1', providerCacheScope], { revalidate: 300 })
const getProviderMetrics = unstable_cache(getRevenueCatMetrics, ['admin-revenuecat-provider-metrics-v1', providerCacheScope], { revalidate: 60 })
const getAppleSales = unstable_cache(getAppStoreSales, ['admin-apple-sales-v1', providerCacheScope], { revalidate: 900 })

export const config = { maxDuration: 55 }

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  try {
    if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
    const { email } = await requireCreatorAdmin(req, res)
    await enforceAdminReportLimit(email, res, 'analytics')
    const filters = analyticsFilters.safeParse(req.query)
    if (!filters.success || filters.data.detail && filters.data.section !== 'Acquisition') {
      throw new ApiError(400, 'Choose a supported analytics report')
    }
    if (filters.data.section === 'Revenue' && req.query.view === 'providers') {
      const [revenueCatMetrics, appStoreSales] = await Promise.all([getProviderMetrics(), getAppleSales()])
      return json(res, 200, { revenueCatMetrics, appStoreSales })
    }
    const days = Number(filters.data.days)
    const loadReport = filters.data.section === 'ProjectSparrow' ? getSparrow : days === 1 ? getLiveReport : days >= 30 ? getHistoricalReport : getReport
    const report = await loadReport(filters.data)
    res.setHeader('Server-Timing', `analytics;dur=${report.queryMs}`)
    return json(res, 200, report)
  } catch (error) { return handleApiError(error, res) }
}

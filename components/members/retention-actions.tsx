import Link from 'next/link'
import useSWR from 'swr'
import { toast } from 'sonner'
import { apiGet, apiPost } from '@/lib/api/client'
import { trackWebEvent } from '@/lib/analytics/client'
import { MoggingIcon } from '@/components/ui/mogging-icon'

type RetentionData = { scanDue: boolean; firstProtocol?: boolean; emailAvailable: boolean; emailEnabled: boolean }

export function RetentionActions({ userId, hasProtocol, scan, showPreferences, firstReport = false }: {
  userId: string; hasProtocol?: boolean; scan?: () => void; showPreferences?: boolean; firstReport?: boolean
}) {
  const { data, mutate } = useSWR<RetentionData>(userId ? [firstReport ? '/api/user/retention?entry=first_report' : '/api/user/retention', userId] : null, ([url]) => apiGet(url))
  if (!data || (!data.scanDue && !data.firstProtocol && !hasProtocol && !showPreferences)) return null

  async function setEmail(enabled: boolean) {
    if (!data) return
    try {
      await mutate(async () => {
        await apiPost('/api/user/retention', { emailEnabled: enabled, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
        return { ...data, emailEnabled: enabled }
      }, { optimisticData: { ...data, emailEnabled: enabled }, revalidate: false })
    } catch {
      toast.error('Could not update reminders. Try again.')
    }
  }
  return <aside id="reminders" aria-label="Your next action" className="mx-auto mb-5 flex w-full max-w-5xl flex-wrap items-center gap-3 px-4 sm:px-6">
    {data.firstProtocol ? <Link href="/app/home?tab=protocol" onClick={() => trackWebEvent('onboarding_interaction', { surface: 'member_retention', action: 'inline_first_protocol' })}
      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sky-50 px-4 text-sm font-medium text-sky-800">
      Choose your first Protocol task
    </Link> : data.scanDue && scan ? <button type="button" onClick={() => {
      trackWebEvent('onboarding_interaction', { surface: 'member_retention', action: 'inline_scan_ready' })
      scan()
    }} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sky-50 px-4 text-sm font-medium text-sky-800">
      <MoggingIcon name="scan-line" /> Your next scan is ready
    </button> : hasProtocol ? <Link href="/app/home?tab=protocol" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-sky-50 px-4 text-sm font-medium text-sky-800">
      Continue today’s Protocol
    </Link> : null}
    {showPreferences && data.emailAvailable ? <label className="ml-auto flex min-h-11 items-center gap-2 text-sm text-zinc-600">
      <input type="checkbox" checked={data.emailEnabled} onChange={event => void setEmail(event.target.checked)} />
      Email reminders
    </label> : null}
  </aside>
}

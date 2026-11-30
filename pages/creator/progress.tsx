import Head from 'next/head'
import { useSession } from 'next-auth/react'
import useSWR from 'swr'
import { CreatorConversionChartPlaceholder } from '@/components/creator/creator-conversion-chart'
import { CreatorShell } from '@/components/creator/creator-shell'
import { CreatorProgress } from '@/components/creator/creator-progress'
import { apiGet } from '@/lib/api/client'
import type { CreatorProgressReport } from '@/lib/creator/progress-report'

function ProgressContent() {
  const { data: session } = useSession()
  const { data, error, isLoading, mutate } = useSWR<CreatorProgressReport>(['/api/creator/progress', session?.user?.id], ([path]) => apiGet(path))
  if (data) return <CreatorProgress report={data} />
  if (isLoading) return <div className="mx-auto max-w-5xl"><h1 className="mb-9 text-3xl font-semibold tracking-tight sm:text-4xl">Progress</h1><CreatorConversionChartPlaceholder loading /></div>
  return error ? <p role="alert" className="text-sm">Could not load progress. <button type="button" onClick={() => void mutate()} className="underline underline-offset-4">Try again</button></p> : null
}

export default function ProgressPage() {
  return <CreatorShell><Head><title>Creator Progress | Mogging</title></Head><ProgressContent /></CreatorShell>
}

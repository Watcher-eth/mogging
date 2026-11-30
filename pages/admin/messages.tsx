import useSWR from 'swr'
import { AdminPasswordGate } from '@/components/admin/admin-password-gate'
import { SubmissionInbox } from '@/components/creator/submission-inbox'
import { apiGet } from '@/lib/api/client'

export { adminPageProps as getServerSideProps } from '@/lib/admin/page'

export default function AdminMessagesPage() {
  const { data, error, mutate } = useSWR<{ unlocked: boolean }>('/api/admin/creator/session', apiGet, { shouldRetryOnError: false })
  if (error) return <p role="alert">Could not check admin access. <button className="underline" onClick={() => void mutate()}>Try again</button></p>
  if (!data) return <p role="status">Checking admin access…</p>
  if (!data.unlocked) return <AdminPasswordGate onUnlocked={() => void mutate({ unlocked: true }, { revalidate: false })} />
  return <SubmissionInbox viewerRole="team" />
}

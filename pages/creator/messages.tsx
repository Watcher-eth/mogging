import { CreatorShell } from '@/components/creator/creator-shell'
import { SubmissionInbox } from '@/components/creator/submission-inbox'

export default function CreatorMessagesPage() {
  return <CreatorShell><SubmissionInbox viewerRole="creator" /></CreatorShell>
}

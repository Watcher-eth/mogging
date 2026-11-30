import { useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import useSWR from 'swr'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { MoggingIcon } from '@/components/ui/mogging-icon'
import { apiGet, apiPost, ApiClientError } from '@/lib/api/client'
import { clearAllAnalysisDrafts } from '@/lib/client/analysisDraft'
import type { MemberSubscription } from '@/lib/payments/member-billing'
import styles from './member-account-menu.module.css'

const path = '/api/user/member-account-actions'
const sampleSubscription: MemberSubscription = { id: 'sub_preview', interval: 'month', endsAt: null, renewalCancelled: false }
const periodLabels: Record<string, string> = { week: 'Weekly', month: 'Monthly', year: 'Yearly', day: 'Daily' }

export function MemberAccountActions({ preview }: { preview: boolean }) {
  const { data: session } = useSession()
  const { data, error, mutate } = useSWR<{ subscriptions: MemberSubscription[] }>(preview ? null : path, apiGet, { shouldRetryOnError: false })
  const [sample, setSample] = useState(sampleSubscription)
  const [confirmation, setConfirmation] = useState<'delete' | MemberSubscription | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')
  const opener = useRef<HTMLButtonElement | null>(null)
  const keep = useRef<HTMLButtonElement | null>(null)
  const subscriptions = preview ? [sample] : data?.subscriptions
  const deleting = confirmation === 'delete'
  const renewalDate = confirmation && !deleting ? formatDate(confirmation.endsAt) : null

  async function confirm() {
    if (!confirmation || busy) return
    setBusy(true)
    setFailure('')
    try {
      if (confirmation === 'delete') {
        if (!preview) {
          await clearAllAnalysisDrafts().catch(() => {
            throw new Error('Couldn’t clear the saved photos in this browser. Try again from a browser with storage enabled.')
          })
          await apiPost(path, { action: 'delete-scan-data', confirmed: true })
          const userId = session?.user?.id
          if (userId) try {
            localStorage.removeItem(`mogging:web-protocol:${userId}`)
            localStorage.removeItem(`mogging:web-protocol:${userId}:minutes`)
          } catch { /* Browser storage is optional. */ }
          window.location.replace('/app/home')
          return
        }
        setNotice('Your scan data has been deleted.')
      } else {
        const { subscription } = preview
          ? { subscription: { ...confirmation, renewalCancelled: true } }
          : await apiPost<{ subscription: MemberSubscription }>(path, {
            action: 'cancel-subscription', confirmed: true, subscriptionId: confirmation.id,
          })
        if (preview) setSample(subscription)
        else await mutate(previous => ({
          subscriptions: (previous?.subscriptions ?? []).map(item => item.id === subscription.id ? subscription : item),
        }), { revalidate: false })
        setNotice('Stripe confirmed your subscription won’t renew.')
      }
      setConfirmation(null)
    } catch (error) {
      setFailure(error instanceof ApiClientError && error.status >= 500
        ? 'Couldn’t finish this request. Please try again.'
        : error instanceof Error ? error.message : 'Please try again.')
    } finally { setBusy(false) }
  }

  function ask(next: 'delete' | MemberSubscription, button: HTMLButtonElement) {
    opener.current = button
    setFailure('')
    setNotice('')
    setConfirmation(next)
  }

  return <>
    <div className={styles.accountSection}>
      <h3>Subscription</h3>
      {error ? <p className={styles.error} role="alert">Couldn’t load billing. <button type="button" onClick={() => void mutate()}>Retry</button></p>
        : !subscriptions ? <p>Checking Stripe…</p>
        : !subscriptions.length ? <p>No active Stripe subscription on this account. App Store plans are managed in Apple Settings.</p>
        : subscriptions.map(subscription => {
          const date = formatDate(subscription.endsAt)
          return <div className={styles.billingItem} key={subscription.id}>
            <p><strong>{periodLabels[subscription.interval ?? ''] || 'Mogging'} subscription</strong>
              {subscription.renewalCancelled ? (date ? ` · Ends ${date}` : ' · Won’t renew') : (date ? ` · Renews ${date}` : '')}</p>
            {!subscription.renewalCancelled && <button type="button" className={styles.secondary}
              onClick={event => ask(subscription, event.currentTarget)}><MoggingIcon name="payment" size={17} />Cancel subscription</button>}
          </div>
        })}
    </div>
    <div className={styles.accountSection}>
      <h3>Scan data</h3>
      <button type="button" className={styles.secondary} data-danger onClick={event => ask('delete', event.currentTarget)}>
        <MoggingIcon name="trash" size={17} />Delete all my data
      </button>
    </div>
    {notice && <p className={styles.description} role="status" tabIndex={-1}>{notice}</p>}
    <Dialog open={confirmation !== null} onOpenChange={open => { if (!open && !busy) setConfirmation(null) }}>
      <DialogContent role="alertdialog" className={styles.dialog} overlayClassName={styles.overlay}
        onOpenAutoFocus={event => { event.preventDefault(); keep.current?.focus() }}
        onCloseAutoFocus={event => {
          event.preventDefault()
          if (opener.current?.isConnected) opener.current.focus()
        }}>
        <div className={styles.panel}>
          <div className={styles.heading}>
            <DialogTitle className={styles.title}>{deleting ? 'Delete all my data?' : 'Cancel your subscription?'}</DialogTitle>
            <DialogDescription className={styles.description}>
              {deleting
                ? 'This permanently deletes your scans, photos, reports, and scan progress. Your account, subscription, and analytics records are kept. This can’t be undone.'
                : `Your subscription won’t renew. You’ll keep access ${renewalDate ? `through ${renewalDate}` : 'until your current billing period ends'}.`}
            </DialogDescription>
          </div>
          {failure && <p className={styles.error} role="alert">{failure}</p>}
          <div className={styles.footer}>
            <button ref={keep} type="button" disabled={busy} className={styles.secondary} onClick={() => setConfirmation(null)}>
              {deleting ? 'Keep my data' : 'Keep my plan'}
            </button>
            <button type="button" disabled={busy} className={styles.danger} onClick={() => void confirm()}>
              {busy ? (deleting ? 'Deleting…' : 'Cancelling…') : (deleting ? 'Delete my data' : 'Cancel subscription')}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </>
}

function formatDate(value: string | null) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value)) : null
}

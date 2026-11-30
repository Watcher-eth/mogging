import Link from 'next/link'
import { useCallback, useEffect, useRef } from 'react'
import { useRouter } from 'next/router'
import useSWRInfinite from 'swr/infinite'
import { ArrowRight, ChevronLeft, Loader2 } from '@/components/ui/mogging-glyphs'
import { apiGet } from '@/lib/api/client'
import { useIsMobile } from '@/hooks/use-mobile'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CreatorIcon } from './creator-icon'
import { SubmissionConversation } from './submission-conversation'
import styles from './submission-inbox.module.css'

type Thread = {
  id: string
  title: string
  creatorName: string
  status: string
  preview: string | null
  lastActivity: string
  unreadMessages: number
}

type Page = { threads: Thread[]; nextOffset: number | null }

export function SubmissionInbox({ viewerRole }: { viewerRole: 'creator' | 'team' }) {
  const router = useRouter()
  const selectedId = typeof router.query.thread === 'string' ? router.query.thread : null
  const mobileCreator = useIsMobile() && viewerRole === 'creator'
  const frame = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLAnchorElement>(null)
  const openedThread = useRef<HTMLAnchorElement | null>(null)
  const hadThread = useRef(false)
  useEffect(() => {
    const element = frame.current
    const viewport = window.visualViewport
    if (!mobileCreator || !element || !viewport) return
    const update = () => {
      if (viewport.scale === 1) element.style.setProperty('--inbox-viewport', `${viewport.height}px`)
    }
    update()
    viewport.addEventListener('resize', update)
    return () => { viewport.removeEventListener('resize', update); element.style.removeProperty('--inbox-viewport') }
  }, [mobileCreator])
  useEffect(() => {
    if (!mobileCreator) return
    if (selectedId) back.current?.focus({ preventScroll: true })
    else if (hadThread.current) openedThread.current?.focus({ preventScroll: true })
    hadThread.current = !!selectedId
  }, [mobileCreator, selectedId])
  const endpoint = viewerRole === 'team' ? '/api/admin/creator/messages' : '/api/creator/messages'
  const { data, error, isLoading, isValidating, size, setSize, mutate } = useSWRInfinite<Page>(
    (index, previous) => index === 0 ? endpoint : previous?.nextOffset ? `${endpoint}?offset=${previous.nextOffset}` : null,
    apiGet,
    { refreshInterval: 15_000 },
  )
  const refreshInbox = useCallback(() => { void mutate() }, [mutate])
  const threads = Array.from(new Map((data ?? []).flatMap(page => page.threads).map(thread => [thread.id, thread])).values())
  const selected = threads.find(thread => thread.id === selectedId)
  const nextOffset = data?.at(-1)?.nextOffset
  const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
  return <div className={cn('mx-auto w-full max-w-[1500px]', viewerRole === 'creator' && styles.creatorInbox)} data-thread-open={!!selectedId}>
    <h1 className="mb-4 text-2xl font-semibold tracking-tight md:sr-only">Messages</h1>
    <div ref={frame} className={cn(styles.frame, 'grid overflow-hidden md:grid-cols-[minmax(13rem,0.31fr)_minmax(0,1fr)]')}>
      <nav aria-label="Submission threads" inert={mobileCreator && !!selectedId} aria-hidden={mobileCreator && !!selectedId || undefined} className={cn(styles.threadList, 'max-h-[34dvh] overflow-y-auto overscroll-contain bg-white px-3 pb-3 pt-2 md:max-h-[calc(100dvh-154px)] md:border-r md:border-slate-200/80')}>
        <h2 className="px-3 py-2.5 text-xs font-semibold text-slate-600">Conversations</h2>
        {isLoading && <div role="status" className="flex items-center gap-2 p-4 text-sm text-slate-600"><Loader2 className="size-4 animate-spin" /> Loading conversations</div>}
        {error && <div role="alert" className="p-3 text-sm text-red-700">Could not load messages. <button className="underline" onClick={() => void mutate()}>Try again</button></div>}
        {!isLoading && !error && !threads.length && <p className="p-4 text-sm text-slate-600">{viewerRole === 'team' ? 'Creator conversations will appear here.' : 'Submit a post to start a review conversation.'}</p>}
        {threads.map(thread => <Link key={thread.id} shallow scroll={false} href={{ pathname: router.pathname, query: { thread: thread.id } }} aria-current={selectedId === thread.id ? 'page' : undefined} onClick={event => { openedThread.current = event.currentTarget }} className={cn(styles.thread, 'my-0.5 block rounded-xl p-3 text-sm')}>
          {viewerRole === 'creator' && <span aria-hidden="true" className={styles.threadIcon}><CreatorIcon name="messages" className="size-5" /></span>}
          <div className="flex items-baseline gap-2">
            <span className="flex-1 truncate font-semibold">{viewerRole === 'team' ? thread.creatorName : thread.title}</span>
            <time dateTime={thread.lastActivity} className="shrink-0 text-xs text-slate-600">{dateFormat.format(new Date(thread.lastActivity))}</time>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span className="flex-1 truncate text-xs text-slate-600">{viewerRole === 'team' ? thread.title : thread.preview || thread.status.replaceAll('_', ' ')}</span>
            {thread.unreadMessages > 0 && <span className="rounded-full bg-[#dceefe] px-2 py-0.5 text-xs font-semibold text-[#225982]" aria-label={`${thread.unreadMessages} unread`}>{thread.unreadMessages}</span>}
          </div>
        </Link>)}
        {nextOffset != null && <Button type="button" variant="ghost" className="mt-2 w-full" disabled={isValidating} onClick={() => void setSize(size + 1)}>Load more</Button>}
      </nav>
      <div className={cn(styles.threadPanel, 'min-w-0 border-t border-slate-200/80 md:border-t-0')} inert={mobileCreator && !selectedId} aria-hidden={mobileCreator && !selectedId || undefined}>
        {selectedId && viewerRole === 'creator' && <Link ref={back} shallow replace scroll={false} href="/creator/messages" className={styles.back}><ChevronLeft className="size-5" /> Inbox</Link>}
        {selectedId ? <SubmissionConversation key={selectedId} submissionId={selectedId} viewerRole={viewerRole} threadTitle={selected?.title} onConversationChange={refreshInbox} className={cn(styles.conversation, 'h-[min(67dvh,650px)] md:h-[calc(100dvh-154px)]')} />
          : <div className={cn(styles.emptyPanel, 'grid min-h-72 place-content-center gap-2 px-5 py-12 text-center md:min-h-[calc(100dvh-154px)]')}>
            <span className="mx-auto mb-2 grid size-12 place-items-center rounded-2xl bg-[#eaf4fc] text-[#2c6592]"><CreatorIcon name="messages" className="size-6" /></span>
            <p className="text-sm font-semibold">{threads.length ? 'Choose a conversation' : 'Submission conversations'}</p>
            {viewerRole === 'creator' && !threads.length && !isLoading && !error && <Link href="/creator/submissions" className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-sky-800">View submissions <ArrowRight className="size-4" /></Link>}
          </div>}
      </div>
    </div>
  </div>
}

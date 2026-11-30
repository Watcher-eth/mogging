import { marlonExampleUrl } from '@/lib/creator/marlon-examples'
import { useEffect, useRef, useState, type ReactElement } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import Link from 'next/link'
import useSWR from 'swr'
import { apiGet } from '@/lib/api/client'
import { ArrowRight, Pause, Play } from '@/components/ui/mogging-glyphs'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { motionEase } from '@/lib/creator/motion-presets'
import { sprintMoney, sprintPhase, sprintViews, type CreatorSprint } from '@/lib/creator/sprints'
import { GENERATED_FACIAL_CAMPAIGN_ID } from '@/lib/creator/facial-campaign-update'
import { beatStudioHref, isBeatEditCampaign, MARLON_BEAT_CAMPAIGN_ID } from '@/lib/creator/beat-edit-campaign'
import { CreatorIcon } from './creator-icon'
import { StudioFeedPreview } from './studio-feed-preview'
import styles from './campaign-studio-intro.module.css'

const previewInterval = 5000
const previews = [
  { label: 'Marlon Edits', src: `${marlonExampleUrl('motion.mp4')}#t=0.4`, poster: marlonExampleUrl('preview.jpg') },
  { label: 'Qoves', src: '/creator/content-styles/qoves-1.mp4', poster: '/creator/content-styles/qoves-1.jpg' },
  { label: 'Cephra', src: '/creator/content-styles/cephra-1.mp4', poster: '/creator/content-styles/cephra-1.jpg' },
  { label: 'Mogging Editorial', src: '/creator/content-styles/mogging-editorial-1.mp4', poster: '/creator/content-styles/mogging-editorial-1.jpg' },
] as const

const campaignCopy = {
  marlon: {
    name: 'General Looksmaxxing',
    title: 'Marlon Edits',
    description: 'Make a beat edit from real Marlon clips.',
    steps: ['Pick a song and editing style.', 'Generate and download your edit.', 'Publish it, then submit at the first view milestone.'],
  },
  facial: {
    name: 'Detailed Face Analysis',
    title: 'Detailed Face Analysis',
    description: 'Turn a face analysis into a narrated video.',
    steps: ['Choose a style and a face.', 'Generate and download your video.', 'Publish it and submit the link right away.'],
  },
} as const

export function CampaignStudioIntro({ sprint, kind, children, autoOpen = false, available = ['marlon', 'facial'] }: {
  sprint?: Pick<CreatorSprint, 'id' | 'terms'>
  kind?: keyof typeof campaignCopy
  children?: ReactElement
  autoOpen?: boolean
  available?: readonly (keyof typeof campaignCopy)[]
}) {
  const [open, setOpen] = useState(autoOpen)
  const [index, setIndex] = useState(0)
  const [interaction, setInteraction] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const reduced = useReducedMotion()
  const { data } = useSWR<{ sprints: CreatorSprint[] }>(open ? '/api/creator/sprints' : null, apiGet)
  const kinds = kind ? [kind] : available
  const options = previews.filter((_, position) => kinds.includes(position === 0 ? 'marlon' : 'facial'))
  const example = options[index] ?? options[0] ?? previews[0]
  const facial = example !== previews[0]
  const copy = campaignCopy[facial ? 'facial' : 'marlon']
  const activeMarlon = data?.sprints.find(item => isBeatEditCampaign(item) && sprintPhase(item) === 'active')
  const campaignId = facial ? GENERATED_FACIAL_CAMPAIGN_ID : (kind === 'marlon' ? sprint?.id : activeMarlon?.id) ?? MARLON_BEAT_CAMPAIGN_ID
  const terms = (kind === (facial ? 'facial' : 'marlon') ? sprint : data?.sprints.find(item => item.id === campaignId))?.terms
  const href = facial ? '/creator/video-studio' : beatStudioHref(campaignId)
  const highest = terms?.milestones.reduce<(typeof terms.milestones)[number] | undefined>(
    (best, milestone) => !best || milestone.amountCents > best.amountCents ? milestone : best, undefined,
  )
  useEffect(() => {
    if (!open || options.length < 2) return
    const timer = window.setTimeout(() => setIndex((index + 1) % options.length), previewInterval)
    return () => window.clearTimeout(timer)
  }, [open, index, interaction, options.length])

  const earning = terms?.retainer
    ? `${sprintMoney(terms?.retainer.amountCents)} per approved video`
    : highest?.amountCents && highest.views > 0
      ? `Up to ${sprintMoney(highest.amountCents)} at ${sprintViews(highest.views)} verified views`
      : null

  return <Dialog open={open} onOpenChange={next => {
    if (next) setIndex(0)
    setOpen(next)
  }}>
    {children && <DialogTrigger asChild>{children}</DialogTrigger>}
    <DialogContent
      className={styles.dialog}
      overlayClassName={styles.overlay}
      onClickCapture={() => setInteraction(value => value + 1)}
      onKeyDownCapture={() => setInteraction(value => value + 1)}
      onOpenAutoFocus={event => { event.preventDefault(); heading.current?.focus({ preventScroll: true }) }}
    >
      <div className={styles.layout}>
        <div className={styles.intro}>
          <div className={styles.kicker}>
            <CreatorIcon name="studio" className="size-[18px]" />
            <span className={styles.desktopKicker}>{facial ? 'Creator Studio' : copy.name}</span>
            <span className={styles.mobileKicker}>Creator Studio</span>
            <span className={styles.newPill}>New</span>
          </div>
          <DialogTitle ref={heading} tabIndex={-1} className={styles.title}>{copy.title}</DialogTitle>
          <DialogDescription className={styles.description}>{copy.description}</DialogDescription>
        </div>
        <div className={styles.demo}>
          <motion.div key={example.src} className={styles.preview} initial={reduced ? false : { opacity: .55 }} animate={{ opacity: 1 }}
            transition={{ duration: reduced ? 0 : .2, ease: motionEase }}>
            <ExampleVideo example={example} active={open} showFeedHeader={facial} />
          </motion.div>
          <span className={styles.previewLabel}>{example.label}</span>
        </div>
        <div className={styles.details}>
          <ol className={styles.steps}>
            {copy.steps.map((step, position) => <li key={step}>
              <span aria-hidden="true">{position + 1}</span>{step}
            </li>)}
          </ol>
          {earning && <div className={styles.earning}>
            <strong>{earning}</strong>
            <p>{terms?.retainer ? 'Subject to campaign eligibility.' : 'Your payout depends on your verified views and Tier 1 audience.'}</p>
          </div>}
        </div>
        <div className={styles.actions}>
          <div className={styles.buttons}>
            <Button asChild size="lg" className="rounded-full bg-black text-white hover:bg-neutral-800">
              <Link href={href} prefetch={false} onClick={() => setOpen(false)}>Open Creator Studio <ArrowRight aria-hidden="true" /></Link>
            </Button>
            <DialogClose asChild><Button variant="ghost" className="rounded-full text-zinc-600">Not now</Button></DialogClose>
          </div>
        </div>
      </div>
    </DialogContent>
  </Dialog>
}

function ExampleVideo({ example, active, showFeedHeader }: {
  example: { label: string; src: string; poster: string }
  active: boolean
  showFeedHeader: boolean
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => { if (!active) video.current?.pause() }, [active])
  const Icon = playing ? Pause : Play
  return <StudioFeedPreview title={example.label} showFeedHeader={showFeedHeader} showPreviewNote={false}>
    <video ref={video} src={example.src} poster={example.poster} preload="none" muted playsInline
      aria-label={`${example.label} example`} className={styles.video}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onError={() => setFailed(true)} />
    {failed ? <div role="status" className={styles.previewError}>Preview unavailable</div> : <button
      type="button"
      className={styles.play}
      data-playing={playing}
      aria-label={playing ? 'Pause preview' : 'Play preview'}
      onClick={() => {
        const player = video.current
        if (!player) return
        if (player.paused) void player.play().catch(() => setFailed(true))
        else player.pause()
      }}
    ><Icon size={19} aria-hidden="true" /></button>}
  </StudioFeedPreview>
}

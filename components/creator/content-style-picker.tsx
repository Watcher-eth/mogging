import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { beatStudioHref } from '@/lib/creator/beat-edit-campaign'
import { marlonExampleUrl } from '@/lib/creator/marlon-examples'
import { AnimatedGroup } from '@/components/core/animated-group'
import { useRef, useState, useSyncExternalStore } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { AnimatePresence, motion } from 'motion/react'
import { MoggingIcon } from '@/components/ui/mogging-icon'
import type { MoggingWebIconName } from '@/lib/design/mogging-web-glyphs'
import { Check, ChevronLeft, ChevronRight, Info, X } from '@/components/ui/mogging-glyphs'
import { creatorContentStyles, type CreatorContentStyleId } from '@/lib/creator/creator-catalog'
import { recentStudioExamples } from './studio-preview-media'
import { ExampleCarousel } from './campaign-examples'
import styles from './content-style-picker.module.css'

const motionQuery = '(prefers-reduced-motion: reduce)'
const reducedMotionSnapshot = () => window.matchMedia(motionQuery).matches
const serverMotionSnapshot = () => false
function subscribeToMotion(change: () => void) {
  const query=window.matchMedia(motionQuery);query.addEventListener('change',change)
  return () => query.removeEventListener('change',change)
}
const ease = [0.22, 1, 0.36, 1] as const
const contentStyleIcons = {
  'mogging-editorial': 'editorial-portrait',
  qoves: 'feature-annotation',
  cephra: 'sculpture-study',
  fern: 'documentary-lens',
} as const satisfies Record<CreatorContentStyleId, MoggingWebIconName>

const exampleLabels = {
  'mogging-editorial': ['Feature breakdown · lighting and measurements', 'App walkthrough · scores and report detail'],
  qoves: ['A controlled comparison · V', 'A hidden-expression reveal · Tom Holland'],
  cephra: ['A sculptural change · continuous anatomy'],
  fern: ['Evidence reel · Clavicular', '3D anatomy and landmark tracing · V'],
}
const asset = (id: CreatorContentStyleId, index: number, extension: string) => `/creator/content-styles/${id}-${index}.${extension}`

export function MarlonPostFormat({ campaignId, active }: { campaignId: string; active?: boolean }) {
  return <div className={styles.card} data-style="marlon" data-active={active}>
    <Link href={beatStudioHref(campaignId)} prefetch={false} className={styles.choice}>
      <span className={styles.image}><Image src={marlonExampleUrl('preview.jpg')} alt="" fill sizes="(max-width: 640px) 80vw, 280px" /></span>
      <span className={styles.label}><MoggingIcon name="submitted-video" className="size-4 shrink-0" />Marlon Edits</span>
      <span className={styles.detail}>Cut real Marlon clips to the beat.</span>
    </Link>
  </div>
}

export function PostFormatChoices({ children }: { children: ReactNode }) {
  return <section className={styles.picker} aria-label="Post formats">
    <h2 className="text-lg font-medium">Choose a post format</h2>
    <div className="w-full max-w-[240px]">{children}</div>
  </section>
}

export function ContentStylePicker({ value, disabled, onChange, previewId, onPreviewChange: setPreviewId, marlonCampaignId }: { value: CreatorContentStyleId|undefined; disabled: boolean; onChange: (id: CreatorContentStyleId) => void; previewId: CreatorContentStyleId|null; onPreviewChange: (id:CreatorContentStyleId|null)=>void; marlonCampaignId?: string | null }) {
  const reduced=useSyncExternalStore(subscribeToMotion,reducedMotionSnapshot,serverMotionSnapshot)
  const viewport=useRef<HTMLDivElement>(null)
  const [active,setActive]=useState(0)
  function updateActive(){
    const element=viewport.current;if(!element)return
    const center=element.getBoundingClientRect().left+element.clientWidth/2
    const cards=Array.from(element.querySelectorAll<HTMLElement>('[data-style]'))
    const distances=cards.map(card=>Math.abs(card.getBoundingClientRect().left+card.offsetWidth/2-center))
    setActive(distances.indexOf(Math.min(...distances)))
  }
  function show(index:number){
    const element=viewport.current,card=element?.querySelectorAll<HTMLElement>('[data-style]')[index]
    if(!element || !card)return
    element.scrollTo({left:element.scrollLeft+card.getBoundingClientRect().left-element.getBoundingClientRect().left-(element.clientWidth-card.offsetWidth)/2,behavior:reduced?'instant':'smooth'})
  }
  const trigger = useRef<HTMLButtonElement | null>(null)
  const preview = creatorContentStyles.find(style => style.id === previewId)
  const examples = preview ? [
    ...recentStudioExamples[preview.id],
    ...exampleLabels[preview.id].map((label, index) => ({
      label, url: asset(preview.id, index + 1, 'mp4'), poster: asset(preview.id, index + 1, 'jpg'), downloadable: true,
    })),
  ] : []
  const transition = { duration: reduced ? 0 : .32, ease }
  return <div className={styles.picker}>
    <div ref={viewport} className={styles.viewport} onScroll={updateActive} role="region" aria-roledescription="carousel" aria-label="Content style"><AnimatedGroup className={styles.cards} preset="swing">
      {creatorContentStyles.map((style,index) => <div key={style.id} className={styles.card} data-selected={style.id === value} data-style={style.id} data-active={index===active}>
        <button type="button" disabled={disabled} className={styles.choice} aria-pressed={style.id === value} onClick={() => onChange(style.id)}>
          <span className={styles.image}><img src={recentStudioExamples[style.id][0]?.poster ?? asset(style.id,1,'jpg')} alt="" /><span className={styles.selected}><Check size={12} /></span></span>
          <span className={styles.label}><MoggingIcon name={contentStyleIcons[style.id]} className="size-4 shrink-0" />{style.name}</span><span className={styles.detail}>{style.description}</span>
        </button>
        <button type="button" className={styles.info} aria-label={`Preview ${style.name} examples`} onClick={event => { trigger.current = event.currentTarget; setPreviewId(style.id) }}><Info size={17} strokeWidth={1.6} /></button>
      </div>)}
      {marlonCampaignId ? <MarlonPostFormat campaignId={marlonCampaignId} active={active === creatorContentStyles.length} /> : null}
    </AnimatedGroup></div>
    <div className={styles.carouselControls}>
      <button type="button" aria-label="Previous content style" disabled={active===0} onClick={()=>show(active-1)}><ChevronLeft size={18}/></button>
      <div className={styles.dots}>{creatorContentStyles.map((style,index)=><button type="button" key={style.id} aria-label={`Show ${style.name}`} aria-current={index===active?'true':undefined} onClick={()=>show(index)}><span/></button>)}
        {marlonCampaignId ? <button type="button" aria-label="Show Marlon Edits" aria-current={active === creatorContentStyles.length ? 'true' : undefined} onClick={() => show(creatorContentStyles.length)}><span /></button> : null}
      </div>
      <button type="button" aria-label="Next content style" disabled={active===creatorContentStyles.length-(marlonCampaignId ? 0 : 1)} onClick={()=>show(active+1)}><ChevronRight size={18}/></button>
    </div>
    <DialogPrimitive.Root open={previewId !== null} onOpenChange={open => { if (!open) setPreviewId(null) }}>
      <AnimatePresence>
        {preview ? <DialogPrimitive.Portal forceMount>
          <DialogPrimitive.Overlay asChild forceMount><motion.div className={styles.backdrop} initial={{opacity:0,backdropFilter:'blur(0px)'}} animate={{opacity:1,backdropFilter:'blur(7px)'}} exit={{opacity:0,backdropFilter:'blur(0px)'}} transition={transition} /></DialogPrimitive.Overlay>
          <DialogPrimitive.Content asChild forceMount onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus() }}>
            <motion.div className={styles.previewDialog} initial={reduced ? false : {opacity:0,transform:'translate3d(-50%,calc(-50% + 18px),0) scale(.97)',filter:'blur(7px)'}} animate={{opacity:1,transform:'translate3d(-50%,-50%,0) scale(1)',filter:'blur(0px)'}} exit={{opacity:0,transform:'translate3d(-50%,calc(-50% + 8px),0) scale(.98)',filter:'blur(4px)'}} transition={{...transition,delay:reduced?0:.05}}>
              <DialogPrimitive.Title className={styles.dialogTitle}>{preview.name}</DialogPrimitive.Title>
              <DialogPrimitive.Description className={styles.dialogDescription}>{preview.description}</DialogPrimitive.Description>
              <DialogPrimitive.Close className={styles.close} aria-label="Close examples"><X size={19} /></DialogPrimitive.Close>
              <ExampleCarousel caption="example" key={preview.id} className={styles.previewCarousel} campaign={{name:preview.name,description:preview.description,examples}} />
              <button type="button" className={styles.use} disabled={disabled} onClick={() => { onChange(preview.id); setPreviewId(null) }}>Use {preview.name}</button>
            </motion.div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal> : null}
      </AnimatePresence>
    </DialogPrimitive.Root>
  </div>
}

import { Anchor, ArrowUpRight, Link2, Send } from '@/components/ui/mogging-glyphs'
import { motion, useInView, useReducedMotion } from 'motion/react'
import { useRef } from 'react'
import { CREATOR_REFERRAL_BIO_URL } from '@/lib/creator/campaign-publishing-policy'
import { TIKTOK_ANCHOR_INVITE } from '@/lib/creator/tiktok-anchor'
import { motionEase, motionTiming } from '@/lib/creator/motion-presets'
import { TextEffect } from './motion-primitives'
import styles from './studio-posting-guide.module.css'

const wordDuration=.24
const wordTime=(text:string)=>text.trim().split(/\s+/).length*motionTiming.stagger
const steps=[
  {icon:Link2,title:'Set up your referral bio',detail:'Below 1,000 followers, paste your referral bio text. At 1,000 or more, add your clickable referral link. Tag @moggingcom in your caption.',link:{label:'Copy your referral bio text',href:CREATOR_REFERRAL_BIO_URL}},
  {icon:Send,title:'Submit right away',detail:'Send your post link after publishing so we can track analytics and improve future videos.'},
  {icon:Anchor,title:'Use the Mogging anchor',detail:'Add the app anchor whenever it’s available for your TikTok account.',link:{label:'Get the anchor',href:TIKTOK_ANCHOR_INVITE}},
]
let clock=.12
const sequence=steps.map(step=>{
  const start=clock,titleAt=start+.14,detailAt=titleAt+wordTime(step.title)+.1
  const end=detailAt+wordTime(step.detail)+wordDuration
  clock=end+.42
  return {...step,start,titleAt,detailAt,end}
})

/** One shared schedule drives the icon, rail and individual words in reading order. */
export function StudioPostingGuide(){
  const ref=useRef<HTMLElement>(null),visible=useInView(ref,{once:true,amount:.3}),reduced=useReducedMotion()
  const shown=visible || reduced
  return <section ref={ref} className={styles.guide} aria-label="Before you post">
    <p className={styles.heading}>Before you post</p>
    <ol className={styles.steps}>
      {sequence.map((step,index)=><li key={step.title} className={styles.step}>
        {index<sequence.length-1?<span className={styles.rail} aria-hidden="true"><motion.span initial={{scaleY:0}} animate={{scaleY:shown?1:0}} transition={{duration:reduced?0:step.end-step.start,delay:reduced?0:step.start,ease:'linear'}}/></span>:null}
        <motion.span aria-hidden="true" className={styles.icon} initial={reduced?false:{opacity:0,transform:'translateY(4px) scale(.92)'}} animate={{opacity:shown?1:0,transform:shown?'translateY(0px) scale(1)':'translateY(4px) scale(.92)'}} transition={{duration:reduced?0:.24,delay:reduced?0:step.start,ease:motionEase}}><step.icon size={16} strokeWidth={1.5}/></motion.span>
        <div className={styles.copy}>
          <h3><span className={styles.number} aria-hidden="true">0{index+1}</span><TextEffect preset="group-reveal" delay={step.titleAt} duration={wordDuration} visible={Boolean(shown)}>{step.title}</TextEffect></h3>
          <p><TextEffect preset="group-reveal" delay={step.detailAt} duration={wordDuration} visible={Boolean(shown)}>{step.detail}</TextEffect></p>
          {step.link?<motion.a href={step.link.href} target="_blank" rel="noreferrer" className={styles.link} initial={reduced?false:{opacity:0,transform:'translateY(3px)'}} animate={{opacity:shown?1:0,transform:shown?'translateY(0px)':'translateY(3px)'}} transition={{duration:reduced?0:.24,delay:reduced?0:step.end,ease:motionEase}}>{step.link.label}<ArrowUpRight size={12}/></motion.a>:null}
        </div>
      </li>)}
    </ol>
  </section>
}

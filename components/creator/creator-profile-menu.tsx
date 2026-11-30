import Link from 'next/link'
import { signOut } from 'next-auth/react'
import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { SkeletonAvatar } from '@/components/ui/skeleton-avatar'
import { LogOut } from '@/components/ui/mogging-glyphs'
import { motionEase } from '@/lib/creator/motion-presets'
import styles from './creator-profile-menu.module.css'

export function CreatorProfileMenu({ name, email, image, openGuide }: { name?: string | null; email?: string | null; image?: string | null; openGuide: () => void }) {
  const [menu, setMenu] = useState<'hover' | 'click' | null>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  const reduced = useReducedMotion()
  const label = name?.trim() || email?.split('@')[0] || 'Creator'

  useEffect(() => {
    if (!menu) return
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !anchor.current?.contains(event.target)) setMenu(null)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [menu])

  return <div ref={anchor} className={styles.anchor}
    onPointerEnter={event => { if (event.pointerType === 'mouse') setMenu(current => current ?? 'hover') }}
    onPointerLeave={event => { if (event.pointerType === 'mouse') setMenu(current => current === 'hover' && !anchor.current?.contains(document.activeElement) ? null : current) }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setMenu(null) }}
    onKeyDown={event => { if (event.key === 'Escape' && menu) { event.stopPropagation(); setMenu(null); trigger.current?.focus() } }}>
    <button ref={trigger} type="button" className={styles.trigger} aria-expanded={!!menu} aria-controls={menu ? id : undefined} aria-label="Creator profile menu" onClick={() => setMenu(current => current === 'click' ? null : 'click')}>
      <SkeletonAvatar src={image} alt="" size={28} className={styles.avatar} fallback={<span aria-hidden="true">{Array.from(label)[0]?.toUpperCase()}</span>} />
      <span className={styles.name}>{label}</span>
    </button>
    <AnimatePresence>
      {menu && <motion.div id={id} className={styles.bridge} initial={reduced ? false : { opacity: 0, x: -5 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduced ? 0 : -3 }} transition={{ duration: reduced ? 0 : .17, ease: motionEase }}>
        <div className={styles.panel}>
          <div className={styles.identity}><strong>{label}</strong>{email && <small>{email}</small>}</div>
          <button type="button" onClick={() => { setMenu(null); openGuide() }}>Creator quick guide</button>
          <Link href="/support" onClick={() => setMenu(null)}>Support</Link>
          <button type="button" onClick={() => void signOut({ callbackUrl: '/' })}>Sign out <LogOut className="size-4" /></button>
        </div>
      </motion.div>}
    </AnimatePresence>
  </div>
}

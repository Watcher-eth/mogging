import type { ReactNode } from 'react'
import { BatteryFull, Bookmark, Heart, Home, MessageCircle, Music2, Plus, Search, Share2, Signal, UserRound, Users, Wifi } from '@/components/ui/mogging-glyphs'
import styles from './video-studio.module.css'

export function StudioFeedPreview({ title, children, showFeedHeader = true, showPreviewNote = true, theme }: { title: string; children: ReactNode; showFeedHeader?: boolean; showPreviewNote?: boolean; theme?: 'dark' }) {
  return <>
    <div className={styles.composerFrame} data-theme={theme} aria-label="TikTok feed preview">
      <div className={styles.previewContent}>{children}</div>
      <div className={styles.feedChrome} aria-hidden="true">
        <div className={styles.feedStatus}><span>9:41</span><span><Signal /><Wifi /><BatteryFull /></span></div>
        {showFeedHeader && <div className={styles.feedHeader}><span>Following</span><i /><strong>For You</strong><Search /></div>}
        <div className={styles.feedActions}><span className={styles.feedAvatar}>M<Plus /></span><Heart fill="currentColor" /><MessageCircle fill="currentColor" /><Bookmark fill="currentColor" /><Share2 fill="currentColor" /><span className={styles.feedRecord}><Music2 /></span></div>
        <div className={styles.feedDescription}><strong>@your.account</strong><p>{title}</p><span><Music2 /> Original sound · Your account</span></div>
        <div className={styles.feedNavigation}><span><Home fill="currentColor" />Home</span><span><Users />Friends</span><span className={styles.feedCreate}><Plus /></span><span><MessageCircle />Inbox</span><span><UserRound />Profile</span></div>
      </div>
    </div>
    {showPreviewNote && <p className={styles.previewNote}>TikTok placement preview · interface is not in the download</p>}
  </>
}

import { Pause, Play, RotateCcw, RotateCw } from '@/components/ui/mogging-glyphs'
import styles from './video-studio.module.css'

const playbackTime = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

export function StudioPlaybackControls({ label, position, duration, disabled, playing, onSeek, onToggle, layout = 'transport' }: {
  layout?: 'transport' | 'inline'
  label: string
  position: number
  duration: number
  disabled: boolean
  playing: boolean
  onSeek: (ms: number) => void
  onToggle: () => void
}) {
  const percent = duration > 0 ? Math.min(100, position / duration * 100) : 0
  const scrubber = <input aria-label={`${label} playhead`} type="range" disabled={disabled} min={0} max={Math.max(0, duration)} step={1000 / 30} value={position}
    onChange={event => onSeek(Number(event.target.value))} className={styles.scrubber}
    style={{ background: `linear-gradient(to right, #525252 ${percent}%, #e5e5e5 ${percent}%) center / 100% 3px no-repeat` }} />
  const play = <button type="button" aria-label={playing ? 'Pause preview' : 'Play preview'} disabled={disabled} onClick={onToggle}>
    {playing ? <Pause size={19} fill="currentColor" aria-hidden="true" /> : <Play size={19} fill="currentColor" aria-hidden="true" />}
  </button>
  if (layout === 'inline') return <div className={`${styles.transport} ${styles.inlineTransport}`} aria-label={`${label} playback controls`}>
    {play}
    <span className={styles.time}>{playbackTime(position)}</span>
    {scrubber}
    <span className={styles.time}>{playbackTime(duration)}</span>
  </div>

  return <div className={styles.playerControls} aria-label={`${label} playback controls`}>
    {scrubber}
    <div className={styles.transport}>
      <span className={styles.time}>{playbackTime(position)}</span>
      <div className={styles.transportButtons}>
        <button type="button" aria-label="Skip back 5 seconds" disabled={disabled} className={styles.skipButton} onClick={() => onSeek(Math.max(0, position - 5000))}><RotateCcw size={23} strokeWidth={1.6} aria-hidden="true" /><span aria-hidden="true">5</span></button>
        {play}
        <button type="button" aria-label="Skip forward 5 seconds" disabled={disabled} className={styles.skipButton} onClick={() => onSeek(Math.min(duration, position + 5000))}><RotateCw size={23} strokeWidth={1.6} aria-hidden="true" /><span aria-hidden="true">5</span></button>
      </div>
      <span className={styles.time}>{playbackTime(duration)}</span>
    </div>
  </div>
}

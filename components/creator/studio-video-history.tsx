import { Film } from '@/components/ui/mogging-glyphs'
import { sculptureModelLabels } from '@/lib/creator/cephra-study'
import { creatorSubjects } from '@/lib/creator/creator-catalog'
import type { StudioHistoryEntry } from '@/lib/creator/studio-submission'
import type { StudioExport } from './studio-post-dialog'
import styles from './video-studio.module.css'

export function StudioVideoHistory({ entries, onSubmit }: {
  entries: StudioHistoryEntry[]
  onSubmit: (generation: StudioExport) => void
}) {
  if (!entries.length) return null

  return <section className={styles.history} aria-labelledby="studio-history-heading">
    <h2 id="studio-history-heading">Previous videos</h2>
    <ul>{entries.map(entry => {
      const { campaign, sculpture } = entry
      const subject = creatorSubjects.find(person => person.id === entry.personId)
      const person = entry.personName || subject?.name || (sculpture ? sculptureModelLabels[sculpture.model] : 'Your subject')
      const poster = sculpture ? `/creator/sculpture/${sculpture.model}-${sculpture.material}.webp`
        : subject ? `/creator/people/${subject.id}.webp` : undefined
      const seconds = Math.round(entry.durationSeconds)
      const length = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
      return <li className={styles.historyRow} key={entry.id}>
        <span className={styles.historyThumbnail} aria-hidden="true">
          {poster ? <img src={poster} alt="" loading="lazy" decoding="async" /> : <Film size={16} />}
        </span>
        <div className={styles.historyCopy}><strong>{entry.title || 'Untitled video'}</strong><span>{person}</span></div>
        <span className={styles.historyLength} aria-label={`${seconds} seconds`}>{length}</span>
        {campaign ? <button type="button" onClick={() => onSubmit(campaign)}>Submit link</button> : null}
        {entry.submitted ? <span className={styles.historyStatus}>Submitted</span> : null}
      </li>
    })}</ul>
  </section>
}

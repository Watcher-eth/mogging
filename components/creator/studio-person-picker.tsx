import { useState } from 'react'
import { Check, ChevronsUpDown } from '@/components/ui/mogging-glyphs'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { creatorSubjects } from '@/lib/creator/creator-catalog'
import styles from './video-studio.module.css'

type Person = (typeof creatorSubjects)[number]

export function StudioPersonPicker({ id, name, title, image, poster, disabled, onSelect }: {
  id: string
  name: string
  title: string
  image?: string
  poster?: string
  disabled: boolean
  onSelect: (person: Person) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const people = creatorSubjects.filter(person => person.name.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <Dialog open={open} onOpenChange={next => { setOpen(next); if (!next) setQuery('') }}>
      <DialogTrigger asChild>
        <button type="button" className={styles.personPicker} disabled={disabled} aria-label={`Change person, currently ${name}`}>
          {image ? <img src={image} alt="" /> : null}
          <span><small>Person</small><strong>{name}</strong></span>
          <ChevronsUpDown size={17} aria-hidden="true" />
        </button>
      </DialogTrigger>
      <DialogContent className={styles.personDialog}>
        <DialogTitle>Choose a person</DialogTitle>
        <div className={styles.personCurrent}>
          {poster ?? image ? <img src={poster ?? image} alt="" /> : null}
          <DialogDescription><span>Current video</span><strong>{title}</strong></DialogDescription>
        </div>
        <input className={styles.personSearch} type="search" aria-label="Search people" placeholder="Search people" value={query} onChange={event => setQuery(event.target.value)} />
        <div className={styles.personOptions} role="group" aria-label="People">
          {people.map(person => (
            <button key={person.id} type="button" aria-pressed={person.id === id} onClick={() => {
              setOpen(false)
              setQuery('')
              if (person.id !== id) onSelect(person)
            }}>
              <img src={person.productionImages[0]?.dataUrl} alt="" loading="lazy" />
              <span>{person.name}</span>
              {person.id === id ? <Check size={16} aria-hidden="true" /> : null}
            </button>
          ))}
          {people.length === 0 ? <p>No people found.</p> : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}

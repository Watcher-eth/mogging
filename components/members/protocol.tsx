import { ProtocolSchedule } from './protocol-schedule'
import { useEffect, useMemo, useRef, useState } from 'react'
import { formatProtocolDate, selectProtocolTasks, type ProtocolPerson, type ProtocolProfile } from '@/lib/creator/protocol-tasks'
import { apiGet, apiPost } from '@/lib/api/client'
import { toast } from 'sonner'
import { trackWebEvent } from '@/lib/analytics/client'

export default function ProtocolPage({ userId, profile, gender, hasEvaluation, preview, desktop = true }: {
  userId: string; profile: ProtocolProfile; gender: ProtocolPerson['gender']; hasEvaluation: boolean; preview?: boolean; desktop?: boolean
}) {
  const storageKey = `mogging:web-protocol:${userId}`
  const [today, setToday] = useState('')
  const [selected, setSelected] = useState('')
  const [minutes, setMinutes] = useState<ProtocolProfile['minutes']>(profile.minutes)
  const [completed, setCompleted] = useState<string[]>([])
  const syncQueue = useRef(Promise.resolve())
  const editVersion = useRef(0)
  useEffect(() => {
    setToday(formatProtocolDate(new Date()))
    setSelected('')
    try {
      const savedMinutes = Number(localStorage.getItem(storageKey + ':minutes'))
      if ([5, 15, 30].includes(savedMinutes)) setMinutes(savedMinutes as ProtocolProfile['minutes'])
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
      setCompleted(Array.isArray(saved) ? saved.filter((item): item is string => typeof item === 'string') : [])
    } catch { setCompleted([]) }
  }, [storageKey])
  useEffect(() => {
    if (preview) return
    let active = true
    const refresh = (importLocal: boolean) => {
      const version = editVersion.current
      syncQueue.current = syncQueue.current.catch(() => {}).then(async () => {
        if (!active) return
        if (importLocal && !localStorage.getItem(storageKey + ':imported')) {
          const cached: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
          const cutoff = new Date(Date.now() - 399 * 86_400_000).toISOString().slice(0, 10)
          const tasks = (Array.isArray(cached) ? cached : []).flatMap(value => {
            if (typeof value !== 'string') return []
            const match = /^(\d{4}-\d{2}-\d{2}):([a-zA-Z0-9._:-]{1,150})$/.exec(value)
            return match && match[1] >= cutoff ? [{ day: match[1], taskKey: match[2] }] : []
          })
          for (let index = 0; index < tasks.length; index += 400) {
            await apiPost('/api/user/protocol-tasks', { action: 'import', tasks: tasks.slice(index, index + 400) })
          }
          localStorage.setItem(storageKey + ':imported', '1')
        }
        const { tasks } = await apiGet<{ tasks: { day: string; taskKey: string; completed: boolean }[] }>('/api/user/protocol-tasks')
        if (!active || editVersion.current !== version) return
        const next = tasks.filter(task => task.completed).map(task => `${task.day}:${task.taskKey}`)
        setCompleted(next)
        localStorage.setItem(storageKey, JSON.stringify(next))
      }).catch(() => {})
    }
    const onFocus = () => refresh(false)
    refresh(true)
    window.addEventListener('focus', onFocus)
    return () => { active = false; window.removeEventListener('focus', onFocus) }
  }, [preview, storageKey])
  useEffect(() => { if (!preview) trackWebEvent('protocol_viewed', { mode: 'self' }) }, [preview])
  const date = selected || today
  const days = useMemo(() => today ? Array.from({ length: 45 }, (_, index) => {
    const day = new Date(`${today}T12:00:00`)
    day.setDate(day.getDate() + index - 7)
    const key = formatProtocolDate(day)
    return { key, day, tasks: hasEvaluation ? selectProtocolTasks({ date: key, focusIds: profile.focusIds, profile: { ...profile, minutes }, gender }) : [] }
  }) : [], [today, profile, minutes, hasEvaluation, gender])
  function toggle(taskKey: string) {
    const id = `${date}:${taskKey}`
    const marked = completed.includes(id)
    const next = marked ? completed.filter(value => value !== id) : [...completed, id]
    setCompleted(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* Keep the current session usable. */ }
    if (!preview) {
      editVersion.current++
      syncQueue.current = syncQueue.current.catch(() => {}).then(async () => {
        await apiPost('/api/user/protocol-tasks', { action: 'set', task: { day: date, taskKey, completed: !marked } })
      }).catch(() => { toast.error('Could not sync this task. You can try again.') })
    }
    if (!marked && !preview) trackWebEvent('protocol_task_completed', { task_id: taskKey, mode: 'self' })
  }

  return <ProtocolSchedule desktop={desktop} days={days} date={date} today={today} completed={completed}
    onDay={setSelected} onToggle={toggle} hasEvaluation={hasEvaluation} minutes={minutes} onMinutes={value => {
      setMinutes(value)
      try { localStorage.setItem(storageKey + ':minutes', String(value)) } catch { /* Session-only setting. */ }
    }} />
}

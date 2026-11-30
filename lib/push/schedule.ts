export type ProtocolDay = { date: string; tasks: { id: string; title: string; completed: boolean }[] }
export const PUSH_HOUR = 18
export const PUSH_WEEKDAYS = { protocol: 1, invite: 6 } as const

export function normalizePushTimezone(value: string): string | null {
  const aliases: Record<string, string> = { 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Europe/Kiev': 'Europe/Kyiv' }
  const timezone = aliases[value] ?? value
  try { new Intl.DateTimeFormat('en', { timeZone: timezone }); return timezone }
  catch { return null }
}

export function pushDeliveryDay(now: Date, timezone: string) {
  const zone = normalizePushTimezone(timezone)
  if (!zone) return null
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map(({ type, value }) => [type, value]))
  // One-hour local delivery window; a frequent cron accommodates half-hour/quarter-hour zones.
  if (Number(parts.hour) !== PUSH_HOUR) return null
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function reminderFor(now: Date, timezone: string, days: ProtocolDay[]) {
  const date = pushDeliveryDay(now, timezone)
  if (!date) return null
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay() || 7
  if (weekday === PUSH_WEEKDAYS.invite) return {
    kind: 'invite' as const, slot: date, title: 'Build better habits together',
    body: 'Invite friends to start their own personal Protocol.', target: 'invite',
  }
  if (weekday !== PUSH_WEEKDAYS.protocol) return null
  const task = days.find(day => day.date === date)?.tasks.find(task => !task.completed)
  if (!task) return null
  return {
    kind: 'protocol' as const, slot: date, title: 'Your next move is waiting',
    body: `Still on today's protocol: ${task.title}. Make it count.`, target: 'protocol',
  }
}

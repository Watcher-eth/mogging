import { pushDeliveryDay } from './schedule'
import { expect, test } from 'bun:test'
import { retentionId, retentionReminder, type RetentionActivity } from './retention'

const day = '2026-11-17'
const now = new Date(day + 'T18:00:00Z')
const activity: RetentionActivity = { userId: 'creator', firstScan: '2026-11-09T17:00:00Z', lastScan: '2026-11-09T17:00:00Z', lastTask: '2026-11-13T12:00:00Z', scanAvailable: true }
const tasks = [{ date: day, tasks: [{ id: 'task', title: 'Task', completed: false }] }]

test('weekly progress check requires a verified credit and prioritizes a scan that is due', () => {
  const reminder = retentionReminder(day, now, activity, tasks)!
  expect(reminder.kind).toBe('weekly_scan')
  expect(reminder.target).toBe('scan_reward')
  expect(retentionReminder(day, now, { ...activity, sentEpisodes: ['weekly_scan:' + Date.parse(activity.lastScan!)] }, tasks)?.kind).toBe('protocol_resume')
  expect(retentionReminder(day, now, { ...activity, sentDays: [day] }, tasks)).toBeNull()
  expect(retentionReminder(day, now, { ...activity, scanAvailable: false }, tasks)?.kind).toBe('protocol_resume')
  expect(retentionId(activity.userId, reminder)).toBe(retentionId(activity.userId, { ...reminder, slot: reminder.slot.replace(day, '2026-11-18') }))
})

test('first-report follow-up helps users choose a task and completed tasks suppress it', () => {
  const first = { ...activity, firstScan: '2026-11-16T10:00:00Z', lastScan: '2026-11-16T10:00:00Z', lastTask: null }
  expect(retentionReminder(day, now, first, tasks)?.kind).toBe('first_report_next_step')
  expect(retentionReminder(day, now, first, [], true)?.kind).toBe('first_report_next_step')
  expect(retentionReminder(day, now, first, [])).toBeNull()
  expect(retentionReminder(day, now, first, [{ ...tasks[0], date: '2026-11-16' }])).toBeNull()
  expect(retentionReminder(day, now, { ...first, lastTask: '2026-11-17T09:00:00Z' }, tasks)).toBeNull()
  expect(retentionReminder(day, now, first, [{ ...tasks[0], tasks: [{ ...tasks[0].tasks[0], completed: true }] }])).toBeNull()
})

test('local reminder windows follow the account timezone', () => {
  expect(pushDeliveryDay(new Date('2026-11-18T02:30:00Z'), 'America/Los_Angeles')).toBe('2026-11-17')
  expect(pushDeliveryDay(now, 'America/Los_Angeles')).toBeNull()
})

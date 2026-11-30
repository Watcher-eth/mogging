import { and, eq, sql } from 'drizzle-orm'
import { db, schema } from '@/lib/db'
import { prepareApplePush, sendApplePush } from './apns'
import { prepareAndroidPush, sendAndroidPush } from './fcm'

type Device = typeof schema.pushDevices.$inferSelect
export type PushMessage = { kind: string; slot: string; title: string; body: string; target: string; ttlSeconds?: number; deliveryId?: string; retentionDay?: string }

export async function claimRetentionDelivery(userId: string, message: PushMessage) {
  const claim = { userId, kind: message.kind, slot: message.slot }
  if (!message.retentionDay) return (await db.insert(schema.pushDeliveries).values(claim).onConflictDoNothing().returning()).length > 0
  const inserted = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${'retention:' + userId}, 0))`)
    const [existing] = await tx.execute(sql`select 1 from push_deliveries
        where user_id=${userId} and kind in ('weekly_scan','protocol_resume','first_report_next_step')
          and (split_part(slot, ':', 1)=${message.retentionDay} or
            (kind=${message.kind} and split_part(slot, ':', 2)=${message.slot.split(':')[1]}))
        limit 1`)
    if (existing) return []
    return tx.insert(schema.pushDeliveries).values(claim).onConflictDoNothing().returning()
  })
  return inserted.length > 0
}

// One delivery owner for reminders and earned rewards. Never log device tokens.
export async function deliverPush(device: Device, message: PushMessage): Promise<'sent' | 'duplicate' | 'failed'> {
  try {
    if (device.environment === 'fcm') await prepareAndroidPush()
    else await prepareApplePush()
  } catch { return 'failed' }
  const claim = { userId: device.userId, kind: message.kind, slot: message.slot }
  if (!await claimRetentionDelivery(device.userId, message)) return 'duplicate'
  try {
    const send = device.environment === 'fcm' ? sendAndroidPush : sendApplePush
    const result = await send({ ...device, ...message, collapseId: `${message.kind}-${message.slot}` })
    if (result.status === 200) return 'sent'
    console.error('Push rejected notification', { provider: device.environment, status: result.status, reason: result.reason })
    if (result.status === 410 || ['BadDeviceToken','DeviceTokenNotForTopic'].includes(result.reason ?? '')) {
      await db.delete(schema.pushDevices).where(and(eq(schema.pushDevices.installId,device.installId),eq(schema.pushDevices.token,device.token)))
    }
    await db.delete(schema.pushDeliveries).where(and(eq(schema.pushDeliveries.userId,claim.userId),eq(schema.pushDeliveries.kind,claim.kind),eq(schema.pushDeliveries.slot,claim.slot)))
  } catch {
    // Keep an ambiguous transport result reserved; retrying could send a duplicate.
    console.error('Push transport failed; delivery is uncertain', { kind: message.kind })
  }
  return 'failed'
}

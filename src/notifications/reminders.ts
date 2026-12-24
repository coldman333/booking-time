import { sql } from '@payloadcms/db-postgres'
import { createLocalReq, type Payload } from 'payload'

import { loadBookingEmail } from '@/booking/hooks/loadBookingEmail'
import type { Booking } from '@/payload-types'
import {
  claimNotifications, database, finishNotification, remindersDisabled, retryNotification, type NotificationChannel, type QueuedNotification,
} from './queue'

const startMarker = 'reminders:started'

/**
 * Queues one reminder per confirmed visit, recipient and channel: a day ahead, or two hours ahead when
 * the booking was made, changed or connected later than that. Closer visits get none. The start time in
 * the key gives a moved visit its own reminder.
 */
export async function queueReminders(payload: Payload, channels: NotificationChannel[]) {
  const db = database(payload)
  if (remindersDisabled()) {
    // The start mark moves along while reminders are off, so switching them on again releases nothing overdue.
    await db.execute(sql`
      INSERT INTO notifications (key, channel, kind, status, attempts, next_attempt_at, updated_at, created_at)
      VALUES (${startMarker}, 'email', 'reminder', 'skipped', 0, now(), now(), now())
      ON CONFLICT (key) DO UPDATE SET created_at = now(), updated_at = now()
    `)
    await db.execute(sql`UPDATE notifications SET status = 'skipped', updated_at = now() WHERE kind = 'reminder' AND status = 'queued'`)
    return
  }
  // Reminders that were due before the first run stay unsent, so a first deployment starts quietly.
  await db.execute(sql`
    INSERT INTO notifications (key, channel, kind, status, attempts, next_attempt_at, updated_at, created_at)
    VALUES (${startMarker}, 'email', 'reminder', 'skipped', 0, now(), now(), now()) ON CONFLICT (key) DO NOTHING
  `)
  const due = (knownAt: ReturnType<typeof sql>) => sql`
    b.status = 'confirmed' AND b.start_time > now()
    AND EXISTS (
      SELECT 1 FROM notifications started, (VALUES (interval '24 hours'), (interval '2 hours')) AS rule(ahead)
      WHERE started.key = ${startMarker} AND b.start_time - ahead BETWEEN started.created_at AND now()
        AND ${knownAt} <= b.start_time - ahead
    )`
  const data = sql`jsonb_build_object('event', 'reminder', 'status', b.status, 'startTime', b.start_time, 'endTime', b.end_time, 'resource', b.resource_id)`
  const key = sql`'reminder:' || b.id || ':' || extract(epoch FROM b.start_time)::bigint`

  if (channels.includes('email')) {
    await db.execute(sql`
      INSERT INTO notifications (key, channel, kind, booking_id, data, status, attempts, next_attempt_at, updated_at, created_at)
      SELECT ${key} || ':email', 'email'::enum_notifications_channel, 'reminder'::enum_notifications_kind, b.id, ${data},
        'queued'::enum_notifications_status, 0, now(), now(), now()
      FROM bookings b JOIN customers c ON c.id = b.customer_id AND c.tenant_id = b.tenant_id AND c.email LIKE '%_@_%'
      WHERE ${due(sql`b.updated_at`)}
      ON CONFLICT (key) DO NOTHING
    `)
  }
  if (channels.includes('telegram')) {
    await db.execute(sql`
      INSERT INTO notifications (key, channel, kind, chat_id, link_id, booking_id, data, status, attempts, next_attempt_at, updated_at, created_at)
      SELECT ${key} || ':telegram:' || l.id, 'telegram'::enum_notifications_channel, 'reminder'::enum_notifications_kind,
        l.chat_id, l.id, b.id, ${data}, 'queued'::enum_notifications_status, 0, now(), now(), now()
      FROM bookings b JOIN telegram_links l ON l.booking_id = b.id AND l.tenant_id = b.tenant_id AND l.kind = 'customer'
      WHERE l.chat_id IS NOT NULL AND ${due(sql`greatest(l.linked_at, b.updated_at)`)}
      ON CONFLICT (key) DO NOTHING
    `)
  }
}

async function reminderEmail(payload: Payload, row: QueuedNotification) {
  if (!row.booking_id || !row.data) return null
  const req = await createLocalReq({}, payload)
  const booking = await payload.findByID({
    collection: 'bookings', id: row.booking_id, depth: 0, disableErrors: true, overrideAccess: true, req,
  }) as Booking | null
  // The visit may have moved, been cancelled or begun since the reminder was queued.
  if (booking?.status !== 'confirmed' || Date.parse(booking.startTime) !== Date.parse(row.data.startTime) ||
    Date.parse(booking.startTime) <= Date.now()) return null
  return loadBookingEmail(req, booking, { reminder: true, language: booking.language ?? 'uk' })
}

/** Sends the email reminders that are due. */
export async function drainEmail(payload: Payload) {
  for (;;) {
    const rows = await claimNotifications(payload, 'email', 10)
    if (!rows.length) return
    for (const row of rows) {
      let message: Awaited<ReturnType<typeof reminderEmail>>
      try {
        message = await reminderEmail(payload, row)
      } catch (err) {
        payload.logger.error({ err, key: row.key }, 'Could not prepare a reminder email')
        if (!await retryNotification(payload, row, 'Could not prepare the email.')) {
          await finishNotification(payload, row.id, 'failed', 'Could not prepare the email.')
        }
        continue
      }
      if (!message) {
        await finishNotification(payload, row.id, 'skipped')
        continue
      }
      try {
        await payload.sendEmail(message)
        await finishNotification(payload, row.id, 'sent')
      } catch (err) {
        const error = err instanceof Error ? err.message : 'Unknown error'
        // Only a clear refusal is repeated; after a timeout the email may already be on its way.
        const refused = /HTTP (429|503)/.test(error)
        if (!refused || !await retryNotification(payload, row, error)) await finishNotification(payload, row.id, 'failed', error)
      }
    }
  }
}

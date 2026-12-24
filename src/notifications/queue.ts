import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import type { BookingStatus } from '@/booking/types'

export type NotificationChannel = 'telegram' | 'email'
export type BookingEvent = 'created' | 'status' | 'moved' | 'reminder'
export type BookingSnapshot = { event: BookingEvent; status: BookingStatus; startTime: string; endTime: string; resource?: number }
export type QueuedNotification = {
  id: number; key: string; kind: 'booking' | 'reminder' | 'broadcast'; attempts: string | number
  chat_id: number | null; link_id: number | null; booking_id: number | null; broadcast_id: number | null
  data: BookingSnapshot | null
}

const maxAttempts = 6

/** Switches visit reminders off for a whole environment, such as staging. */
export function remindersDisabled() {
  return /^(1|true)$/i.test(process.env.BOOKING_REMINDERS_DISABLED?.trim() ?? '')
}

export function database(payload: Payload) {
  return (payload.db as unknown as PostgresAdapter).drizzle
}

/** Takes the next due messages. Several servers can do this together: each message goes to one of them. */
export async function claimNotifications(payload: Payload, channel: NotificationChannel, limit: number) {
  // Bookings go before broadcasts.
  const { rows } = await database(payload).execute<QueuedNotification>(sql`
    UPDATE notifications SET status = 'sending', attempts = attempts + 1, claimed_at = now(), updated_at = now()
    WHERE id IN (
      SELECT id FROM notifications
      WHERE channel = ${channel}::enum_notifications_channel AND status = 'queued' AND next_attempt_at <= now()
        AND (kind <> 'reminder' OR ${!remindersDisabled()})
      ORDER BY (kind = 'broadcast'), id LIMIT ${limit} FOR UPDATE SKIP LOCKED
    )
    RETURNING id, key, kind, attempts, chat_id, link_id, booking_id, broadcast_id, data
  `)
  return rows.sort((a, b) => a.id - b.id)
}

export async function finishNotification(payload: Payload, id: number, status: 'sent' | 'failed' | 'skipped', error?: string) {
  await database(payload).execute(sql`
    UPDATE notifications SET status = ${status}::enum_notifications_status, error = ${error ?? null}, updated_at = now() WHERE id = ${id}
  `)
}

/** Puts back a message that was surely not accepted. Returns false after the last attempt. */
export async function retryNotification(payload: Payload, row: QueuedNotification, error: string, retryAfter?: number) {
  if (Number(row.attempts) >= maxAttempts) return false
  const wait = retryAfter ?? Math.min(5 * 2 ** Number(row.attempts), 300)
  await database(payload).execute(sql`
    UPDATE notifications SET status = 'queued', error = ${error}, updated_at = now(),
      attempts = attempts - ${retryAfter ? 1 : 0}, next_attempt_at = now() + ${wait} * interval '1 second'
    WHERE id = ${row.id}
  `)
  return true
}

/** The server stopped in the middle of these, so nobody knows whether they went out. They are not repeated. */
export async function closeInterrupted(payload: Payload) {
  await database(payload).execute(sql`
    UPDATE notifications SET status = 'failed', error = 'Interrupted while sending.', updated_at = now()
    WHERE status = 'sending' AND claimed_at < now() - interval '3 minutes'
  `)
}

import { sql } from '@payloadcms/db-postgres'
import type { CollectionAfterChangeHook, Payload } from 'payload'

import { getRelationshipID, requireTransaction } from '@/access/tenantAccess'
import type { BookingStatus } from '@/booking/types'
import { isMissedVisit } from '@/booking/utils/isMissedVisit'
import {
  claimNotifications, database, finishNotification, retryNotification, type BookingEvent, type BookingSnapshot, type QueuedNotification,
} from '@/notifications/queue'
import type { Booking } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'
import { callTelegram, isRetryable, isUnreachable, type TelegramResult } from './api'
import { sendBroadcastCopy } from './broadcast'
import { getTelegramBot } from './config'
import { activeStaff } from './links'
import { bookingText } from './messages'

const batchSize = 20
const batchInterval = 1000

/** Queues Telegram messages with the booking itself, so a rolled back change never notifies anyone. */
export const queueBookingTelegram: CollectionAfterChangeHook<Booking> = async ({ doc, previousDoc, operation, req }) => {
  if (!getTelegramBot()) return doc
  const resource = getRelationshipID(doc.resource)
  const event: BookingEvent | undefined = operation === 'create' ? 'created'
    : previousDoc.status !== doc.status ? 'status'
      : +new Date(previousDoc.startTime) !== +new Date(doc.startTime) ||
        +new Date(previousDoc.endTime) !== +new Date(doc.endTime) ||
        getRelationshipID(previousDoc.resource) !== resource ? 'moved' : undefined
  const tenantId = getRelationshipID(doc.tenant)
  if (!event || !tenantId) return doc

  try {
    const snapshot: BookingSnapshot = { event, status: doc.status, startTime: doc.startTime, endTime: doc.endTime, resource }
    const actor = req.user?.collection === 'users' ? req.user.id : null
    const transaction = await requireTransaction(req) as ReturnType<typeof database>
    // The savepoint keeps a failure here from undoing the booking.
    await transaction.transaction(async (savepoint) => {
      await savepoint.execute(sql`
        INSERT INTO notifications (key, channel, kind, chat_id, link_id, booking_id, data, status, attempts, next_attempt_at, updated_at, created_at)
        SELECT 'booking:' || ${String(doc.id)}::text || ':' || ${event}::text || ':' || ${doc.updatedAt}::text || ':telegram:' || l.id,
          'telegram'::enum_notifications_channel, 'booking'::enum_notifications_kind, l.chat_id, l.id, ${doc.id}, ${JSON.stringify(snapshot)}::jsonb,
          'queued'::enum_notifications_status, 0, now(), now(), now()
        FROM telegram_links l
        WHERE l.tenant_id = ${tenantId} AND l.chat_id IS NOT NULL
          AND ((l.kind = 'staff' AND l.user_id IS DISTINCT FROM ${actor}::integer) OR (l.kind = 'customer' AND l.booking_id = ${doc.id} AND ${!isMissedVisit(doc)}))
        ON CONFLICT (key) DO NOTHING
      `)
    })
  } catch (err) {
    req.payload.logger.error({ err, bookingId: doc.id }, 'Telegram: could not queue booking messages')
  }
  return doc
}

/** The text for one connection, or null when that connection may not see this booking (any more). */
async function renderBooking(payload: Payload, linkId: number, bookingId: number, saved?: BookingSnapshot) {
  const { rows: [row] } = await database(payload).execute<{
    kind: 'staff' | 'customer'; language: TenantLanguage; organization: string; time_zone: string | null
    status: BookingStatus; start_time: string; end_time: string; service: string | null; resource: string | null
    customer: string | null; phone: string | null
  }>(sql`
    SELECT l.kind, l.language, t.name AS organization, t.time_zone, b.status, b.start_time, b.end_time,
      b.service_snapshot_name AS service, r.name AS resource, coalesce(cu.name, cu.email) AS customer, cu.phone
    FROM telegram_links l
    JOIN telegram_chats c ON c.id = l.chat_id AND c.blocked_at IS NULL AND c.booking_notifications
    JOIN tenants t ON t.id = l.tenant_id AND t.status = 'active'
    JOIN bookings b ON b.id = ${bookingId} AND b.tenant_id = l.tenant_id
    LEFT JOIN customers cu ON cu.id = b.customer_id AND cu.tenant_id = l.tenant_id
    LEFT JOIN resources r ON r.id = coalesce(${saved?.resource ?? null}::integer, b.resource_id) AND r.tenant_id = l.tenant_id
    LEFT JOIN booking_settings s ON s.tenant_id = l.tenant_id
    WHERE l.id = ${linkId} AND CASE l.kind
      WHEN 'staff' THEN ${activeStaff}
      ELSE l.booking_id = b.id AND coalesce(s.notifications_enabled, true) END
  `)
  if (!row) return null
  // A reminder is only right for the visit as it stands now.
  if (saved?.event === 'reminder' && (row.status !== 'confirmed' || +new Date(row.start_time) !== +new Date(saved.startTime) ||
    +new Date(row.start_time) <= Date.now())) return null
  return bookingText({
    audience: row.kind, language: row.language, event: saved?.event ?? 'status', status: saved?.status ?? row.status,
    organization: row.organization, timeZone: row.time_zone ?? 'Europe/Kyiv',
    start: new Date(saved?.startTime ?? row.start_time), end: new Date(saved?.endTime ?? row.end_time),
    service: row.service, resource: row.resource, customer: row.customer, phone: row.phone,
  })
}

export function bookingSummary(payload: Payload, linkId: number, bookingId: number) {
  return renderBooking(payload, linkId, bookingId)
}

async function send(payload: Payload, row: QueuedNotification): Promise<TelegramResult<unknown> | null> {
  if (!row.chat_id) return null
  if (row.kind === 'broadcast') return row.broadcast_id ? sendBroadcastCopy(payload, row.broadcast_id, row.chat_id) : null
  if (!row.link_id || !row.booking_id || !row.data) return null
  const text = await renderBooking(payload, row.link_id, row.booking_id, row.data)
  if (!text) return null
  const { rows: [chat] } = await database(payload).execute<{ telegram_id: string }>(sql`
    SELECT telegram_id FROM telegram_chats WHERE id = ${row.chat_id}
  `)
  return callTelegram('sendMessage', { chat_id: chat.telegram_id, text, link_preview_options: { is_disabled: true } })
}

export async function markBlocked(payload: Payload, chatId: number) {
  await database(payload).execute(sql`
    UPDATE telegram_chats SET blocked_at = now(), subscribed = false, updated_at = now() WHERE id = ${chatId}
  `)
}

async function deliver(payload: Payload, row: QueuedNotification) {
  let result: TelegramResult<unknown> | null
  try {
    result = await send(payload, row)
  } catch (err) {
    payload.logger.error({ err, key: row.key }, 'Telegram: could not prepare a message')
    result = { ok: false, code: 0, description: 'Could not prepare the message.', outcome: 'refused' }
  }
  if (!result) return void await finishNotification(payload, row.id, 'skipped')
  if (result.ok) return void await finishNotification(payload, row.id, 'sent')
  if (isUnreachable(result)) await markBlocked(payload, row.chat_id!)
  // An unknown outcome is not repeated: the person may already have the message.
  else if (isRetryable(result) && await retryNotification(payload, row, result.description, result.retryAfter)) return result.retryAfter
  await finishNotification(payload, row.id, 'failed', result.description)
}

/** Sends the Telegram messages that are due, within the limit of the Bot API. */
export async function drainTelegram(payload: Payload) {
  for (;;) {
    const started = Date.now()
    const rows = await claimNotifications(payload, 'telegram', batchSize)
    if (!rows.length) return
    const chats = new Map<number | null, QueuedNotification[]>()
    for (const row of rows) chats.set(row.chat_id, [...chats.get(row.chat_id) ?? [], row])
    const pauses = await Promise.all([...chats.values()].map(async (list) => {
      let pause = 0
      for (const row of list) pause = Math.max(pause, await deliver(payload, row) ?? 0)
      return pause
    }))
    const pause = Math.max(...pauses) * 1000
    // A flood limit covers the whole bot, so everything waits, not only the refused message.
    await new Promise((resolve) => setTimeout(resolve, Math.max(pause, batchInterval - (Date.now() - started), 0)))
  }
}

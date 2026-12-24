import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { finishBroadcasts } from '@/telegram/broadcast'
import { drainTelegram } from '@/telegram/outbox'
import { closeInterrupted, database, type NotificationChannel } from './queue'
import { drainEmail } from './reminders'

/** Sends everything that is due. The channels work side by side, so one cannot hold up the other. */
export async function sendNotifications(payload: Payload, channels: NotificationChannel[]) {
  await closeInterrupted(payload)
  const results = await Promise.allSettled([
    channels.includes('telegram') && drainTelegram(payload).then(() => finishBroadcasts(payload)),
    channels.includes('email') && drainEmail(payload),
  ])
  for (const result of results) {
    if (result.status === 'rejected') payload.logger.error({ err: result.reason }, 'A notification channel failed')
  }
}

export async function cleanNotifications(payload: Payload) {
  const db = database(payload)
  await db.execute(sql`DELETE FROM telegram_links WHERE chat_id IS NULL AND (token_expires_at IS NULL OR token_expires_at < now())`)
  await db.execute(sql`DELETE FROM telegram_updates WHERE done AND created_at < now() - interval '7 days'`)
  await db.execute(sql`
    DELETE FROM notifications WHERE key LIKE '%:%:%' AND status IN ('sent', 'failed', 'skipped') AND created_at < now() - interval '90 days'
  `)
}

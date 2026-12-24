import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { database } from '@/notifications/queue'
import { callTelegram, type TelegramResult } from './api'
import { getTelegramBot } from './config'
import { activeStaff } from './links'
import { chatLanguage, chatMessages } from './messages'

export const unsubscribeAction = 'news:off'
const isOwner = sql`EXISTS (SELECT 1 FROM telegram_links l WHERE l.chat_id = c.id AND l.kind = 'staff' AND ${activeStaff})`
// People who only follow their visit to a salon never asked for BookTime news.
const wantsNews = sql`c.subscribed AND c.blocked_at IS NULL AND (c.lead OR ${isOwner})`

const unsubscribeButton = (language: 'uk' | 'en') => ({
  inline_keyboard: [[{ text: `${chatMessages[language].unsubscribe} · /stop`, callback_data: unsubscribeAction }]],
})

async function say(groupId: string, text: string, extra: object = {}) {
  return callTelegram<{ message_id: number }>('sendMessage', { chat_id: groupId, text, ...extra })
}

export async function previewBroadcast(payload: Payload, groupId: string, messageId: number, requestedBy: string) {
  const db = database(payload)
  const copy = await callTelegram('copyMessage', {
    chat_id: groupId, from_chat_id: groupId, message_id: messageId, reply_markup: unsubscribeButton('uk'),
  })
  if (!copy.ok) {
    await say(groupId, `Це повідомлення не можна розіслати: ${copy.description}`)
    return
  }
  const { rows: [count] } = await db.execute<Record<'owners' | 'leads' | 'customers' | 'stopped', string>>(sql`
    SELECT count(*) FILTER (WHERE ${wantsNews} AND ${isOwner}) AS owners,
      count(*) FILTER (WHERE ${wantsNews} AND NOT ${isOwner}) AS leads,
      count(*) FILTER (WHERE NOT c.lead AND NOT ${isOwner}) AS customers,
      count(*) FILTER (WHERE (c.lead OR ${isOwner}) AND (NOT c.subscribed OR c.blocked_at IS NOT NULL)) AS stopped
    FROM telegram_chats c
  `)
  const total = Number(count.owners) + Number(count.leads)
  const summary = [
    `Вище — вигляд розсилки. Отримувачів: ${total}`,
    `• власники й команди салонів: ${count.owners}`,
    `• відвідувачі та заявки: ${count.leads}`,
    `Не отримають: клієнти салонів (${count.customers}), відписані або ті, хто заблокував бота (${count.stopped}).`,
  ].join('\n')
  if (!total) {
    await say(groupId, `${summary}\n\nНемає кому надсилати.`)
    return
  }
  const { rows: [draft] } = await db.execute<{ id: number }>(sql`
    INSERT INTO telegram_broadcasts (status, group_id, message_id, requested_by, updated_at, created_at)
    VALUES ('draft', ${groupId}, ${messageId}, ${requestedBy}, now(), now()) RETURNING id
  `)
  await say(groupId, summary, {
    reply_markup: { inline_keyboard: [[
      { text: `Надіслати (${total})`, callback_data: `bc:ok:${draft.id}` },
      { text: 'Скасувати', callback_data: `bc:no:${draft.id}` },
    ]] },
  })
}

/** Moves a draft on once. A second press finds no draft and changes nothing. */
export async function decideBroadcast(payload: Payload, groupId: string, id: number, confirmed: boolean) {
  if (!confirmed) {
    const { rows } = await database(payload).execute(sql`
      UPDATE telegram_broadcasts SET status = 'cancelled', updated_at = now()
      WHERE id = ${id} AND group_id = ${groupId} AND status = 'draft' RETURNING id
    `)
    return rows.length ? 'Розсилку скасовано.' : null
  }
  return database(payload).transaction(async (tx) => {
    const { rows } = await tx.execute(sql`
      UPDATE telegram_broadcasts SET status = 'sending', updated_at = now()
      WHERE id = ${id} AND group_id = ${groupId} AND status = 'draft' AND created_at > now() - interval '1 day' RETURNING id
    `)
    if (!rows.length) return null
    const { rowCount } = await tx.execute(sql`
      INSERT INTO notifications (key, channel, kind, chat_id, broadcast_id, status, attempts, next_attempt_at, updated_at, created_at)
      SELECT 'broadcast:' || ${String(id)}::text || ':' || c.id, 'telegram'::enum_notifications_channel, 'broadcast'::enum_notifications_kind, c.id, ${id},
        'queued'::enum_notifications_status, 0, now(), now(), now()
      FROM telegram_chats c WHERE ${wantsNews}
      ON CONFLICT (key) DO NOTHING
    `)
    await tx.execute(sql`UPDATE telegram_broadcasts SET recipients = ${rowCount ?? 0} WHERE id = ${id}`)
    return `Розсилку запущено, отримувачів: ${rowCount ?? 0}. Напишу сюди, коли завершиться.`
  })
}

export async function sendBroadcastCopy(payload: Payload, broadcastId: number, chatId: number): Promise<TelegramResult<unknown> | null> {
  const { rows: [target] } = await database(payload).execute<{
    telegram_id: string; language_code: string | null; group_id: string; message_id: string
  }>(sql`
    SELECT c.telegram_id, c.language_code, b.group_id, b.message_id
    FROM telegram_broadcasts b, telegram_chats c
    WHERE b.id = ${broadcastId} AND b.status = 'sending' AND c.id = ${chatId} AND ${wantsNews}
  `)
  if (!target) return null
  return callTelegram('copyMessage', {
    chat_id: target.telegram_id, from_chat_id: target.group_id, message_id: Number(target.message_id),
    reply_markup: unsubscribeButton(chatLanguage(target.language_code)),
  })
}

/** Closes broadcasts with nothing left to send and reports to the support group. */
export async function finishBroadcasts(payload: Payload) {
  const { rows } = await database(payload).execute<{
    group_id: string; recipients: string; sent: string; failed: string; blocked: string; skipped: string
  }>(sql`
    UPDATE telegram_broadcasts b SET status = 'done', finished_at = now(), updated_at = now(), sent = s.sent, failed = s.failed
    FROM (
      SELECT bc.id, count(o.id) FILTER (WHERE o.status = 'sent') AS sent, count(o.id) FILTER (WHERE o.status = 'failed') AS failed,
        count(o.id) FILTER (WHERE o.status = 'failed' AND c.blocked_at IS NOT NULL) AS blocked,
        count(o.id) FILTER (WHERE o.status = 'skipped') AS skipped,
        count(o.id) FILTER (WHERE o.status IN ('queued', 'sending')) AS waiting
      FROM telegram_broadcasts bc LEFT JOIN notifications o ON o.broadcast_id = bc.id LEFT JOIN telegram_chats c ON c.id = o.chat_id
      WHERE bc.status = 'sending' GROUP BY bc.id
    ) s
    WHERE b.id = s.id AND b.status = 'sending' AND s.waiting = 0
    RETURNING b.group_id, b.recipients, s.sent, s.failed, s.blocked, s.skipped
  `)
  for (const result of rows) {
    if (!getTelegramBot()) return
    await say(result.group_id, [
      `Розсилку завершено. Надіслано: ${result.sent} із ${result.recipients}.`,
      `Не доставлено: ${result.failed}, з них заблокували бота: ${result.blocked}.`,
      ...(Number(result.skipped) ? [`Відписалися до надсилання: ${result.skipped}.`] : []),
    ].join('\n'))
  }
}

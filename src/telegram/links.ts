import { createHash, randomBytes } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { database } from '@/notifications/queue'
import type { TenantLanguage } from '@/site/sitePaths'
import { getTelegramBot, telegramStartURL } from './config'

// Start parameters allow 64 characters. The length keeps words such as "solo" apart from tokens.
const tokenPattern = /^t_[A-Za-z0-9_-]{43}$/
export const isLinkToken = (value: string) => tokenPattern.test(value)
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** The person behind link `l` still works for its organization. */
export const activeStaff = sql`EXISTS (
  SELECT 1 FROM users_tenants ut JOIN users_tenants_roles r ON r.parent_id = ut.id
  WHERE ut._parent_id = l.user_id AND ut.tenant_id = l.tenant_id
)`

const staffTokenMinutes = 30
const customerTokenMinutes = 24 * 60

async function issueLink(payload: Payload, kind: 'staff' | 'customer', { tenantId, userId, bookingId, language }: {
  tenantId: number; userId?: number; bookingId?: number; language: TenantLanguage
}) {
  const token = `t_${randomBytes(32).toString('base64url')}`
  const url = telegramStartURL(token)
  if (!url) return null
  const minutes = kind === 'staff' ? staffTokenMinutes : customerTokenMinutes
  await database(payload).execute(sql`
    INSERT INTO telegram_links (kind, tenant_id, user_id, booking_id, language, token_hash, token_expires_at, updated_at, created_at)
    VALUES (${kind}::enum_telegram_links_kind, ${tenantId}, ${userId ?? null}, ${bookingId ?? null},
      ${language}::enum_telegram_links_language, ${hashToken(token)}, now() + ${minutes} * interval '1 minute', now(), now())
  `)
  return url
}

/** A one-time link for the success card. The booking is already saved, so a failure only hides the link. */
export async function customerTelegramURL(payload: Payload, tenantId: number, bookingId: number, language: TenantLanguage) {
  try {
    return await issueLink(payload, 'customer', { tenantId, bookingId, language }) ?? undefined
  } catch (err) {
    payload.logger.error({ err, bookingId }, 'Telegram: could not create a customer link')
    return undefined
  }
}

export async function staffTelegramURL(payload: Payload, tenantId: number, userId: number, language: TenantLanguage) {
  if (!getTelegramBot()) return null
  // Only the newest link works.
  await database(payload).execute(sql`
    DELETE FROM telegram_links WHERE kind = 'staff' AND tenant_id = ${tenantId} AND user_id = ${userId} AND chat_id IS NULL
  `)
  return issueLink(payload, 'staff', { tenantId, userId, language })
}

export async function staffTelegramStatus(payload: Payload, tenantId: number, userId: number) {
  if (!telegramStartURL('')) return { enabled: false, connections: [] }
  const { rows } = await database(payload).execute<{ name: string | null; username: string | null; active: boolean }>(sql`
    SELECT c.first_name AS name, c.username, (c.blocked_at IS NULL AND c.booking_notifications) AS active
    FROM telegram_links l JOIN telegram_chats c ON c.id = l.chat_id
    WHERE l.kind = 'staff' AND l.tenant_id = ${tenantId} AND l.user_id = ${userId}
    ORDER BY l.linked_at
  `)
  return { enabled: true, connections: rows }
}

export async function disconnectStaffTelegram(payload: Payload, tenantId: number, userId: number) {
  await database(payload).execute(sql`
    DELETE FROM telegram_links WHERE kind = 'staff' AND tenant_id = ${tenantId} AND user_id = ${userId}
  `)
}

/** Uses up a one-time link. One statement claims it, so two people cannot use the same one. */
export async function connectTelegram(payload: Payload, token: string, chatId: number) {
  return database(payload).transaction(async (tx) => {
    const { rows: [link] } = await tx.execute<{
      id: number; kind: 'staff' | 'customer'; tenant_id: number; user_id: number | null; booking_id: number | null
      language: TenantLanguage; tenant: string
    }>(sql`
      UPDATE telegram_links l
      SET chat_id = ${chatId}, linked_at = now(), token_hash = NULL, token_expires_at = NULL, updated_at = now()
      FROM tenants t
      WHERE l.token_hash = ${hashToken(token)} AND l.token_expires_at > now() AND l.chat_id IS NULL
        AND t.id = l.tenant_id AND t.status = 'active'
        AND CASE l.kind WHEN 'staff' THEN ${activeStaff} ELSE l.booking_id IS NOT NULL END
      RETURNING l.id, l.kind, l.tenant_id, l.user_id, l.booking_id, l.language, t.name AS tenant
    `)
    if (!link) return null
    await tx.execute(sql`
      DELETE FROM telegram_links
      WHERE chat_id = ${chatId} AND id <> ${link.id} AND tenant_id = ${link.tenant_id}
        AND kind = ${link.kind}::enum_telegram_links_kind
        AND (user_id = ${link.user_id} OR booking_id = ${link.booking_id})
    `)
    // Opening the link asks for these messages, whatever was switched off before.
    await tx.execute(sql`UPDATE telegram_chats SET booking_notifications = true WHERE id = ${chatId}`)
    return link
  })
}

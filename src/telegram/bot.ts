import { sql } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

import { database } from '@/notifications/queue'
import { callTelegram, isUnreachable, type TelegramFailure } from './api'
import { decideBroadcast, previewBroadcast, unsubscribeAction } from './broadcast'
import { getTelegramBot } from './config'
import { activeStaff, connectTelegram, isLinkToken } from './links'
import { chatLanguage, chatMessages } from './messages'
import { bookingSummary, markBlocked } from './outbox'

type Person = { id: number; first_name?: string; last_name?: string; username?: string; language_code?: string }
type Message = {
  message_id: number
  from?: Person
  chat: { id: number; type: string }
  text?: string
  entities?: { type: string }[]
  reply_to_message?: { message_id: number }
}
export type TelegramUpdate = {
  update_id: number
  message?: Message
  callback_query?: { id: string; from: Person; data?: string; message?: Message }
  my_chat_member?: { chat: { id: number; type: string }; new_chat_member?: { status?: string } }
}
type Chat = {
  id: number; telegram_id: string; first_name: string | null; last_name: string | null; username: string | null
  language_code: string | null; source: string | null; created: boolean
}

const maxTextLength = 4096
const maxUpdateAttempts = 5

/** Telegram should send the update again later. */
class TryLater extends Error {}

function readCommand(text?: string) {
  const match = text?.match(/^\/([a-z_]+)(?:@(\w+))?(?:\s+([\s\S]*))?$/i)
  return match ? { name: match[1].toLowerCase(), bot: match[2]?.toLowerCase(), argument: match[3]?.trim() ?? '' } : null
}

const say = (chatId: number | string, text: string, extra: object = {}) =>
  callTelegram<{ message_id: number }>('sendMessage', { chat_id: chatId, text, link_preview_options: { is_disabled: true }, ...extra })

const personName = (person: Pick<Chat, 'first_name' | 'last_name' | 'username'>) =>
  [[person.first_name, person.last_name].filter(Boolean).join(' '), person.username && `@${person.username}`].filter(Boolean).join(' · ')

async function saveChat(payload: Payload, person: Person): Promise<Chat> {
  const { rows: [chat] } = await database(payload).execute<Chat>(sql`
    INSERT INTO telegram_chats (telegram_id, first_name, last_name, username, language_code, last_message_at, updated_at, created_at)
    VALUES (${String(person.id)}, ${person.first_name ?? null}, ${person.last_name ?? null}, ${person.username ?? null},
      ${person.language_code ?? null}, now(), now(), now())
    ON CONFLICT (telegram_id) DO UPDATE SET first_name = excluded.first_name, last_name = excluded.last_name,
      username = excluded.username, language_code = excluded.language_code, last_message_at = now(), blocked_at = NULL, updated_at = now()
    RETURNING id, telegram_id, first_name, last_name, username, language_code, source, (xmax = 0) AS created
  `)
  return chat
}

/** Marks a person who came to BookTime itself. Following a visit to a salon does not make anyone a lead. */
async function markLead(payload: Payload, chatId: number) {
  await database(payload).execute(sql`
    UPDATE telegram_chats c SET lead = true
    WHERE id = ${chatId} AND NOT EXISTS (SELECT 1 FROM telegram_links l WHERE l.chat_id = c.id)
  `)
}

async function describePerson(payload: Payload, chat: Chat) {
  const { rows } = await database(payload).execute<{ kind: 'staff' | 'customer'; tenant: string }>(sql`
    SELECT DISTINCT l.kind, t.name AS tenant FROM telegram_links l JOIN tenants t ON t.id = l.tenant_id
    WHERE l.chat_id = ${chat.id} AND (l.kind = 'customer' OR ${activeStaff}) ORDER BY l.kind, t.name
  `)
  const names = (kind: string) => rows.filter((row) => row.kind === kind).map(({ tenant }) => tenant).join(', ')
  const roles = [names('staff') && `🏢 Акаунт: ${names('staff')}`, names('customer') && `💇 Клієнт салону: ${names('customer')}`].filter(Boolean)
  return [
    ...(roles.length ? roles : ['👤 Відвідувач']),
    `Від: ${personName(chat) || 'без імені'}`,
    ...(chat.source ? [`Джерело: ${chat.source}`] : []),
  ].join('\n')
}

async function rememberSupportMessage(payload: Payload, groupId: string, messageId: number, chatId: number) {
  await database(payload).execute(sql`
    INSERT INTO telegram_support_messages (group_id, message_id, chat_id, updated_at, created_at)
    VALUES (${groupId}, ${messageId}, ${chatId}, now(), now()) ON CONFLICT (group_id, message_id) DO NOTHING
  `)
}

/** Posts to the support group. Returns false when the group cannot take messages at all. */
async function postToSupport(payload: Payload, chat: Chat, send: (groupId: string) => ReturnType<typeof say>) {
  const groupId = getTelegramBot()?.supportChatId
  if (!groupId) {
    payload.logger.warn('Telegram: TELEGRAM_SUPPORT_CHAT_ID is not set, a message was not delivered')
    return null
  }
  const result = await send(groupId)
  if (result.ok) {
    await rememberSupportMessage(payload, groupId, result.result.message_id, chat.id)
    return result.result.message_id
  }
  // Losing a question is worse than showing it twice, so an unclear outcome is repeated too.
  if (result.outcome === 'unknown' || result.code === 0 || result.code === 429 || result.code >= 500) throw new TryLater(result.description)
  payload.logger.error({ code: result.code, description: result.description }, 'Telegram: the support group refused a message')
  return null
}

async function relayToSupport(payload: Payload, chat: Chat, message: Message) {
  const header = await describePerson(payload, chat)
  const text = `${header}\n\n${message.text ?? ''}`
  const plain = message.text !== undefined && text.length <= maxTextLength && !message.entities?.some(({ type }) => type === 'text_link')
  const headerId = await postToSupport(payload, chat, (groupId) => say(groupId, plain ? text : header))
  if (headerId && !plain) {
    const copied = await postToSupport(payload, chat, (groupId) => callTelegram<{ message_id: number }>('copyMessage', {
      chat_id: groupId, from_chat_id: message.chat.id, message_id: message.message_id,
      reply_parameters: { message_id: headerId, allow_sending_without_reply: true },
    }))
    if (!copied) await postToSupport(payload, chat, (groupId) => say(groupId, '(Це повідомлення Telegram не дозволяє скопіювати.)'))
  }
  if (!headerId) await say(message.chat.id, chatMessages[chatLanguage(chat.language_code)].unavailable)
}

async function requestSolo(payload: Payload, chat: Chat) {
  const db = database(payload)
  const { rows } = await db.execute(sql`
    UPDATE telegram_chats SET solo_requested_at = now()
    WHERE id = ${chat.id} AND (solo_requested_at IS NULL OR solo_requested_at < now() - interval '1 day') RETURNING id
  `)
  if (!rows.length) return
  try {
    const header = await describePerson(payload, chat)
    await postToSupport(payload, chat, (groupId) => say(groupId, `⭐ ЗАЯВКА НА SOLO\n${header}\n\nВідповідайте на це повідомлення, щоб написати людині.`))
  } catch (error) {
    await db.execute(sql`UPDATE telegram_chats SET solo_requested_at = NULL WHERE id = ${chat.id}`)
    throw error
  }
}

async function handleStart(payload: Payload, chat: Chat, argument: string) {
  const messages = chatMessages[chatLanguage(chat.language_code)]
  if (argument.startsWith('t_')) {
    const link = isLinkToken(argument) ? await connectTelegram(payload, argument, chat.id) : null
    if (!link) return void await say(chat.telegram_id, messages.invalidLink)
    const copy = chatMessages[link.language]
    if (link.kind === 'staff') return void await say(chat.telegram_id, copy.staffLinked(link.tenant))
    const summary = link.booking_id && await bookingSummary(payload, link.id, link.booking_id)
    return void await say(chat.telegram_id, [summary, copy.customerLinked(link.tenant)].filter(Boolean).join('\n\n'))
  }

  const source = /^[\w-]{1,64}$/.test(argument) ? argument : null
  await database(payload).execute(sql`
    UPDATE telegram_chats SET subscribed = true, source = coalesce(${source}, source) WHERE id = ${chat.id}
  `)
  await markLead(payload, chat.id)
  if (source === 'solo') {
    await requestSolo(payload, { ...chat, source })
    return void await say(chat.telegram_id, messages.solo)
  }
  await say(chat.telegram_id, messages.greeting)
}

async function handlePrivate(payload: Payload, message: Message) {
  if (!message.from) return
  const db = database(payload)
  const chat = await saveChat(payload, message.from)
  const messages = chatMessages[chatLanguage(chat.language_code)]
  const command = readCommand(message.text)
  const set = async (change: ReturnType<typeof sql>, answer: string) => {
    await db.execute(sql`UPDATE telegram_chats SET ${change}, updated_at = now() WHERE id = ${chat.id}`)
    await say(message.chat.id, answer)
  }
  switch (command?.name) {
    case undefined:
      if (chat.created) await markLead(payload, chat.id)
      return relayToSupport(payload, chat, message)
    case 'start': return handleStart(payload, chat, command!.argument)
    case 'stop': return set(sql`subscribed = false`, messages.stopped)
    // Asking for the news by name counts even for a salon's customer.
    case 'subscribe': return set(sql`subscribed = true, lead = true`, messages.subscribed)
    case 'bookings_off': return set(sql`booking_notifications = false`, messages.bookingsOff)
    case 'bookings_on': return set(sql`booking_notifications = true`, messages.bookingsOn)
    case 'id': return void await say(message.chat.id, String(message.chat.id))
    default: await say(message.chat.id, messages.help)
  }
}

function replyFailure(failure: TelegramFailure) {
  if (isUnreachable(failure)) return 'Не доставлено: людина заблокувала бота або видалила акаунт.'
  if (failure.outcome === 'unknown') return 'Telegram не підтвердив доставку. Можливо, людина вже отримала відповідь.'
  return `Не доставлено: ${failure.description}. Спробуйте ще раз.`
}

async function findSupportChat(payload: Payload, groupId: string, messageId: number) {
  const { rows: [chat] } = await database(payload).execute<{ id: number; telegram_id: string }>(sql`
    SELECT c.id, c.telegram_id FROM telegram_support_messages m JOIN telegram_chats c ON c.id = m.chat_id
    WHERE m.group_id = ${groupId} AND m.message_id = ${messageId}
  `)
  return chat
}

async function handleGroup(payload: Payload, message: Message) {
  const bot = getTelegramBot()
  const groupId = String(message.chat.id)
  const command = readCommand(message.text)
  if (command?.bot && bot?.username && command.bot !== bot.username) return
  // Works before the group is configured and shows only its own number.
  if (command?.name === 'id') return void await say(groupId, groupId)
  if (groupId !== bot?.supportChatId) return

  const target = message.reply_to_message
  const answer = { reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true } }
  if (command?.name === 'broadcast') {
    if (!target) return void await say(groupId, 'Щоб зробити розсилку, відповідайте командою /broadcast на повідомлення, яке треба надіслати.', answer)
    if (await findSupportChat(payload, groupId, target.message_id)) {
      return void await say(groupId, 'Це повідомлення від людини, його не можна розсилати. Напишіть своє.', answer)
    }
    return previewBroadcast(payload, groupId, target.message_id, message.from ? personName({
      first_name: message.from.first_name ?? null, last_name: message.from.last_name ?? null, username: message.from.username ?? null,
    }) : '')
  }
  // A mistyped command must not reach a person as an answer.
  if (!target || message.text?.startsWith('/')) return
  const chat = await findSupportChat(payload, groupId, target.message_id)
  if (!chat) return
  const sent = await callTelegram('copyMessage', { chat_id: chat.telegram_id, from_chat_id: groupId, message_id: message.message_id })
  if (sent.ok) return
  if (isUnreachable(sent)) await markBlocked(payload, chat.id)
  await say(groupId, replyFailure(sent), answer)
}

async function handleButton(payload: Payload, query: NonNullable<TelegramUpdate['callback_query']>) {
  const { message, data } = query
  const answer = (text?: string) => callTelegram('answerCallbackQuery', { callback_query_id: query.id, text })
  if (data === unsubscribeAction && message?.chat.type === 'private') {
    const chat = await saveChat(payload, query.from)
    await database(payload).execute(sql`UPDATE telegram_chats SET subscribed = false WHERE id = ${chat.id}`)
    await answer()
    return void await say(query.from.id, chatMessages[chatLanguage(query.from.language_code)].stopped)
  }
  const decision = data?.match(/^bc:(ok|no):(\d{1,9})$/)
  const groupId = message && String(message.chat.id)
  if (!decision || !message || !groupId || groupId !== getTelegramBot()?.supportChatId) return void await answer()
  const status = await decideBroadcast(payload, groupId, Number(decision[2]), decision[1] === 'ok')
  await answer(status ?? 'Цю розсилку вже запущено, скасовано або вона застаріла.')
  if (status) await callTelegram('editMessageText', { chat_id: groupId, message_id: message.message_id, text: status })
}

async function route(payload: Payload, update: TelegramUpdate) {
  if (update.callback_query) return handleButton(payload, update.callback_query)
  const membership = update.my_chat_member
  if (membership?.chat.type === 'private') {
    const blocked = membership.new_chat_member?.status === 'kicked'
    await database(payload).execute(sql`
      UPDATE telegram_chats SET blocked_at = ${blocked ? sql`now()` : sql`NULL`}, subscribed = subscribed AND NOT ${blocked}::boolean, updated_at = now()
      WHERE telegram_id = ${String(membership.chat.id)}
    `)
  }
  const { message } = update
  if (message?.chat.type === 'private') return handlePrivate(payload, message)
  if (message?.chat.type === 'group' || message?.chat.type === 'supergroup') return handleGroup(payload, message)
}

/** Handles an update once. Returns false when Telegram should send it again. */
export async function handleTelegramUpdate(payload: Payload, update: TelegramUpdate): Promise<boolean> {
  const db = database(payload)
  const key = String(update.update_id)
  const { rows: [claim] } = await db.execute<{ attempts: string }>(sql`
    INSERT INTO telegram_updates AS u (update_id, done, attempts, claimed_at, updated_at, created_at) VALUES (${key}, false, 1, now(), now(), now())
    ON CONFLICT (update_id) DO UPDATE SET attempts = u.attempts + 1, claimed_at = now(), updated_at = now()
      WHERE NOT u.done AND (u.claimed_at IS NULL OR u.claimed_at < now() - interval '2 minutes')
    RETURNING attempts
  `)
  if (!claim) {
    const { rows: [known] } = await db.execute<{ done: boolean }>(sql`SELECT done FROM telegram_updates WHERE update_id = ${key}`)
    return Boolean(known?.done)
  }
  try {
    await route(payload, update)
  } catch (err) {
    // Telegram holds back later updates while it repeats one, so a broken update is dropped in the end.
    const giveUp = Number(claim.attempts) >= maxUpdateAttempts
    payload.logger.error({ err, updateId: key, giveUp }, 'Telegram: could not handle an update')
    if (!giveUp) {
      await db.execute(sql`UPDATE telegram_updates SET claimed_at = NULL WHERE update_id = ${key}`)
      return false
    }
  }
  await db.execute(sql`UPDATE telegram_updates SET done = true, updated_at = now() WHERE update_id = ${key}`)
  return true
}

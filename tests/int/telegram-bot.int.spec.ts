// @vitest-environment node
import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { configureTestEnvironment } from '../helpers/testEnvironment'
import { createBookingEndpoint } from '@/booking/endpoints/createBooking'
import { handleWorkspaceRequest } from '@/booking/workspace/server'
import { database } from '@/notifications/queue'
import { sendNotifications } from '@/notifications/deliver'
import type { Tenant, User } from '@/payload-types'
import { handleTelegramUpdate, type TelegramUpdate } from '@/telegram/bot'

type Call = { method: string; params: Record<string, unknown> & { chat_id?: string | number; text?: string } }
type Reply = { status?: number; body?: unknown; error?: unknown }

const group = -100200300
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const calls: Call[] = []
let respond: (call: Call) => Reply | undefined = () => undefined
let updateId = 1
let messageId = 1000
let person = 500_000
let payload: Payload
let a: Tenant
let b: Tenant
let ownerA: User
let ownerB: User
const resources = new Map<number, number>()

function configure() {
  process.env.TELEGRAM_BOT_TOKEN = 'test-token'
  process.env.TELEGRAM_WEBHOOK_SECRET = 'test-webhook-secret'
  process.env.TELEGRAM_SUPPORT_CHAT_ID = String(group)
  process.env.BOOKTIME_TELEGRAM_URL = 'https://t.me/booktime_test_bot'
}

const sentTo = (chat: number) => calls.filter(({ method, params }) =>
  ['sendMessage', 'copyMessage'].includes(method) && String(params.chat_id) === String(chat))
const textsTo = (chat: number) => sentTo(chat).map(({ params }) => params.text ?? '')

const newPerson = (extra: object = {}) => ({ id: ++person, first_name: 'Оля', username: `olia${person}`, language_code: 'uk', ...extra })
type From = ReturnType<typeof newPerson>

const update = (data: Partial<TelegramUpdate>) => handleTelegramUpdate(payload, { update_id: ++updateId, ...data })
const write = (from: From, text?: string) =>
  update({ message: { message_id: ++messageId, from, chat: { id: from.id, type: 'private' }, text } })
const inGroup = (text: string | undefined, replyTo?: number, chat = group) => update({
  message: {
    message_id: ++messageId, from: { id: 1, first_name: 'Support' }, chat: { id: chat, type: 'supergroup' }, text,
    reply_to_message: replyTo ? { message_id: replyTo } : undefined,
  },
})
const press = (data: string, chat: { id: number; type: string } = { id: group, type: 'supergroup' }, from: { id: number } = { id: 1 }) =>
  update({ callback_query: { id: 'q', from, data, message: { message_id: 1, chat } } })

const token = (url: string) => new URL(url).searchParams.get('start')!

async function book(tenant: Tenant, startTime: string, email = `c-${suffix}@example.com`, language = 'uk') {
  const req = await createLocalReq({ req: {
    headers: new Headers({ host: `${tenant.slug}.booking-test.local` }),
    json: async () => ({ resource: resources.get(tenant.id), startTime, language, customer: { email, phone: '+380000000000', name: 'Ірина' } }),
  } }, payload)
  const response = await createBookingEndpoint.handler(req)
  const data = await response.json() as { booking: { id: number; updatedAt: string }; telegramURL?: string }
  expect(response.status).toBe(201)
  return data
}

async function workspace(user: User, tenant: Tenant, body?: Record<string, unknown>) {
  const req = await createLocalReq({ user: { ...user, collection: 'users' } }, payload)
  const response = await handleWorkspaceRequest(req, tenant, 'uk', new Request(
    'http://localhost/api/workspace/x?action=telegram',
    body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
  ))
  expect(response.status).toBe(200)
  return response.json()
}

async function connectStaff(user: User, tenant: Tenant) {
  const { url } = await workspace(user, tenant, { action: 'telegram-connect' })
  const from = newPerson()
  await write(from, `/start ${token(url)}`)
  return from
}

const setStatus = (id: number, status: 'confirmed' | 'cancelled') =>
  payload.update({ collection: 'bookings', id, data: { status } })
const chatRow = async (from: From) => (await payload.find({
  collection: 'telegram-chats', where: { telegramId: { equals: String(from.id) } },
})).docs[0]

// Fixtures are confined to BOOKING_TEST_DATABASE_URL, validated by configureTestEnvironment.
describe('BookTime Telegram bot', () => {
  let lock: { query: (text: string) => Promise<unknown>; release: (destroy?: boolean) => void } | undefined

  beforeAll(async () => {
    configureTestEnvironment()
    process.env.BOOKING_BASE_DOMAIN = 'booking-test.local'
    delete process.env.BREVO_API_KEY
    configure()
    const realFetch = globalThis.fetch
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (!url.startsWith('https://api.telegram.org/')) return realFetch(input, init)
      const call: Call = { method: url.split('/').pop()!, params: JSON.parse(String(init?.body)) }
      calls.push(call)
      const reply = respond(call)
      if (reply?.error) throw reply.error
      return Response.json(reply?.body ?? { ok: true, result: { message_id: ++messageId } }, { status: reply?.status ?? 200 })
    })
    const { default: config } = await import('@/payload.config')
    const instance = await getPayload({ config: await config })
    // An import that loads the config too early would point at the developer's own database.
    expect((instance.db as unknown as PostgresAdapter).poolOptions?.connectionString).toBe(process.env.BOOKING_TEST_DATABASE_URL)
    payload = instance
    // Both suites empty the shared queue tables, and Vitest runs files in parallel.
    const client = await (payload.db as unknown as PostgresAdapter).pool.connect() as unknown as NonNullable<typeof lock>
    lock = client
    await client.query("SELECT pg_advisory_lock(hashtext('notification-specs'))")
    await payload.create({ collection: 'users', data: { email: `boot-${suffix}@example.com`, password: 'test-password', roles: ['super-admin'] } })
    const tenant = async (key: string) => {
      const doc = await payload.create({ collection: 'tenants', data: { name: `Салон ${key}`, slug: `tg-${key}-${suffix}`, status: 'active', tier: 'free', maxResources: 2 } })
      const resource = await payload.create({ collection: 'resources', data: { tenant: doc.id, name: `Майстер ${key}` } })
      const weeklyHours = (['1', '2', '3', '4', '5', '6', '7'] as const).map((day) => ({ day, startTime: '00:00', endTime: '23:30' }))
      await payload.create({ collection: 'schedules', data: { tenant: doc.id, resource: resource.id, slotDuration: 30, weeklyHours } })
      resources.set(doc.id, resource.id)
      const user = await payload.create({ collection: 'users', data: { email: `tg-${key}-${suffix}@example.com`, password: 'test-password', roles: [], tenants: [{ tenant: doc.id, roles: ['tenant-admin'] }] } })
      return { doc, user }
    }
    ({ doc: a, user: ownerA } = await tenant('a'));
    ({ doc: b, user: ownerB } = await tenant('b'))
  }, 120_000)

  beforeEach(async () => {
    configure()
    respond = () => undefined
    await sendNotifications(payload, ['telegram'])
    calls.length = 0
  })

  afterAll(async () => {
    if (!payload) return
    const db = database(payload)
    for (const table of ['notifications', 'telegram_support_messages', 'telegram_links', 'telegram_broadcasts', 'telegram_updates', 'telegram_chats']) {
      await db.execute(sql.raw(`DELETE FROM ${table}`))
    }
    const tenants = [a?.id, b?.id].filter(Boolean)
    for (const collection of ['bookings', 'schedules', 'customers', 'resources', 'booking-settings'] as const) {
      await payload.delete({ collection, where: { tenant: { in: tenants } } })
    }
    await payload.delete({ collection: 'users', where: { email: { contains: suffix } } })
    await payload.delete({ collection: 'tenants', where: { id: { in: tenants } } })
    vi.unstubAllGlobals()
    lock?.release(true)
    await payload.db.destroy?.()
  }, 60_000)

  describe('webhook', () => {
    const post = async (secret: string | undefined, body: unknown) => {
      const { POST } = await import('@/app/(frontend)/api/telegram/webhook/route')
      return POST(new Request('http://localhost/api/telegram/webhook', {
        method: 'POST', body: JSON.stringify(body), headers: secret ? { 'x-telegram-bot-api-secret-token': secret } : {},
      }))
    }
    const idUpdate = () => ({ update_id: ++updateId, message: { message_id: 1, from: newPerson(), chat: { id: 42, type: 'private' }, text: '/id' } })

    it('accepts only the shared secret', async () => {
      expect((await post(undefined, idUpdate())).status).toBe(401)
      expect((await post('wrong', idUpdate())).status).toBe(401)
      expect(calls).toHaveLength(0)
      expect((await post('test-webhook-secret', idUpdate())).status).toBe(200)
      expect(textsTo(42)).toEqual(['42'])
    })

    it('is reachable on the platform host and closed on tenant hosts', async () => {
      const { NextRequest } = await import('next/server')
      const { proxy } = await import('@/proxy')
      const status = async (host: string, method = 'POST') =>
        (await proxy(new NextRequest(`http://${host}/api/telegram/webhook`, { method, headers: { host } }))).status
      expect(await status('127.0.0.1:3100')).toBe(200)
      expect(await status(`${a.slug}.booking-test.local`)).toBe(404)
    })

    it('handles a repeated update once', async () => {
      const repeated = idUpdate()
      await post('test-webhook-secret', repeated)
      expect((await post('test-webhook-secret', repeated)).status).toBe(200)
      expect(textsTo(42)).toHaveLength(1)
    })

    it('asks Telegram to repeat an update while the group is unreachable', async () => {
      const from = newPerson()
      const message = { update_id: ++updateId, message: { message_id: ++messageId, from, chat: { id: from.id, type: 'private' }, text: 'Питання' } }
      respond = () => ({ status: 502, body: { ok: false, description: 'Bad Gateway' } })
      expect((await post('test-webhook-secret', message)).status).toBe(503)
      respond = () => undefined
      calls.length = 0
      expect((await post('test-webhook-secret', message)).status).toBe(200)
      expect(textsTo(group)).toHaveLength(1)
    })
  })

  describe('support', () => {
    it('delivers a visitor message with its source and returns the reply', async () => {
      const from = newPerson()
      await write(from, '/start instagram')
      expect(textsTo(from.id)[0]).toContain('відповість людина')
      expect(sentTo(group)).toHaveLength(0)
      calls.length = 0
      await write(from, 'Скільки коштує?')
      const [text] = textsTo(group)
      expect(text).toContain('Відвідувач')
      expect(text).toContain(`@${from.username}`)
      expect(text).toContain('Джерело: instagram')
      expect(text).toContain('Скільки коштує?')

      const delivered = messageId
      calls.length = 0
      await inGroup('Балачки в групі')
      await inGroup('Відповідь на чуже повідомлення', 999_999)
      expect(calls).toHaveLength(0)
      const reply = messageId + 1
      await inGroup('Від 9,99 на місяць', delivered)
      expect(calls).toMatchObject([{ method: 'copyMessage', params: { chat_id: String(from.id), from_chat_id: String(group), message_id: reply } }])
    })

    it('copies media and lets the group answer the copy', async () => {
      const from = newPerson()
      await write(from)
      expect(sentTo(group).map(({ method }) => method)).toEqual(['sendMessage', 'copyMessage'])
      const copy = messageId
      calls.length = 0
      await inGroup('Гарне фото', copy)
      expect(sentTo(from.id)).toHaveLength(1)
    })

    it('tells the group when the person blocked the bot', async () => {
      const from = newPerson()
      await write(from, 'Привіт')
      const delivered = messageId
      calls.length = 0
      respond = ({ method }) => method === 'copyMessage' ? { status: 403, body: { ok: false, description: 'Forbidden: bot was blocked by the user' } } : undefined
      await inGroup('Вітаю', delivered)
      expect(textsTo(group)[0]).toContain('заблокувала')
      expect(await chatRow(from)).toMatchObject({ subscribed: false, blockedAt: expect.any(String) })
    })

    it('accepts commands only from the support group, except /id', async () => {
      await inGroup('/broadcast', 5, -999)
      expect(calls).toHaveLength(0)
      await inGroup('/id', undefined, -999)
      expect(textsTo(-999)).toEqual(['-999'])
    })

    it('does not send a mistyped command to a person', async () => {
      await write(newPerson(), 'Привіт')
      const delivered = messageId
      calls.length = 0
      await inGroup('/brodcast', delivered)
      expect(calls).toHaveLength(0)
      await inGroup('/broadcast', delivered)
      expect(sentTo(group)[0].params.text).toContain('не можна розсилати')
    })
  })

  describe('Solo requests', () => {
    it('reports a request at once and only once', async () => {
      const from = newPerson()
      await write(from, '/start solo')
      expect(textsTo(from.id)[0]).toContain('назву вашого салону')
      expect(textsTo(group)).toHaveLength(1)
      expect(textsTo(group)[0]).toContain('ЗАЯВКА НА SOLO')
      expect(textsTo(group)[0]).toContain(`@${from.username}`)
      expect(textsTo(group)[0]).toContain('Джерело: solo')
      await write(from, '/start solo')
      expect(textsTo(group)).toHaveLength(1)
      await write(from, 'Салон «Мрія», манікюр')
      expect(textsTo(group)[1]).toContain('Мрія')
      expect(await chatRow(from)).toMatchObject({ source: 'solo', lead: true })
    })

    it('greets in English for other languages', async () => {
      const from = newPerson({ language_code: 'de' })
      await write(from, '/start solo')
      expect(textsTo(from.id)[0]).toContain('name of your salon')
      const russian = newPerson({ language_code: 'ru' })
      await write(russian, '/start solo')
      expect(textsTo(russian.id)[0]).toContain('назву вашого салону')
    })
  })

  describe('booking messages', () => {
    it('keeps owners inside their own organization', async () => {
      const chatA = await connectStaff(ownerA, a)
      const chatB = await connectStaff(ownerB, b)
      expect(textsTo(chatA.id)[0]).toContain('Салон a')
      calls.length = 0
      const { booking } = await book(a, '2030-01-07T10:00:00.000Z')
      await sendNotifications(payload, ['telegram'])
      expect(textsTo(chatA.id)).toHaveLength(1)
      expect(textsTo(chatA.id)[0]).toContain('Новий запис')
      expect(textsTo(chatA.id)[0]).toContain('12:00–12:30')
      expect(textsTo(chatA.id)[0]).toContain('+380000000000')
      expect(sentTo(chatB.id)).toHaveLength(0)

      await payload.update({ collection: 'bookings', id: booking.id, data: { startTime: '2030-01-07T11:00:00.000Z', endTime: '2030-01-07T11:30:00.000Z' } })
      await setStatus(booking.id, 'cancelled')
      await sendNotifications(payload, ['telegram'])
      expect(textsTo(chatA.id).slice(1).map((text) => text.split('\n')[0])).toEqual(['Салон a — Запис змінено', 'Салон a — Запис скасовано'])
      expect(sentTo(chatB.id)).toHaveLength(0)

      // The person who made the change does not need a message about it.
      const { booking: second } = await book(a, '2030-01-07T15:00:00.000Z')
      await sendNotifications(payload, ['telegram'])
      calls.length = 0
      await workspace(ownerA, a, { action: 'status', id: second.id, status: 'confirmed', updatedAt: second.updatedAt })
      await sendNotifications(payload, ['telegram'])
      expect(sentTo(chatA.id)).toHaveLength(0)

      await workspace(ownerA, a, { action: 'telegram-disconnect' })
      await book(a, '2030-01-07T12:00:00.000Z')
      await sendNotifications(payload, ['telegram'])
      expect(sentTo(chatA.id)).toHaveLength(0)
      await workspace(ownerB, b, { action: 'telegram-disconnect' })
    })

    it('stops when a member leaves the organization', async () => {
      const chat = await connectStaff(ownerA, a)
      calls.length = 0
      await payload.update({ collection: 'users', id: ownerA.id, data: { tenants: [] } })
      await book(a, '2030-01-08T10:00:00.000Z')
      await sendNotifications(payload, ['telegram'])
      expect(sentTo(chat.id)).toHaveLength(0)
      ownerA = await payload.update({ collection: 'users', id: ownerA.id, data: { tenants: [{ tenant: a.id, roles: ['tenant-admin'] }] } })
      await workspace(ownerA, a, { action: 'telegram-disconnect' })
    })

    it('shows a customer only the booking they connected', async () => {
      // Both visits use one typed email, which proves nothing about who typed it.
      const first = await book(a, '2030-01-09T10:00:00.000Z')
      const second = await book(a, '2030-01-09T11:00:00.000Z')
      const other = await book(b, '2030-01-09T10:00:00.000Z')
      const from = newPerson()
      await write(from, `/start ${token(first.telegramURL!)}`)
      expect(textsTo(from.id)[0]).toContain('Запис очікує підтвердження')
      calls.length = 0
      for (const { booking } of [first, second, other]) await setStatus(booking.id, 'confirmed')
      await sendNotifications(payload, ['telegram'])
      expect(textsTo(from.id)).toHaveLength(1)
      expect(textsTo(from.id)[0]).toContain('Ваш запис підтверджено')

      calls.length = 0
      await write(from, 'Я запізнюся')
      expect(textsTo(group)[0]).toContain('Клієнт салону: Салон a')
      await write(from, '/bookings_off')
      calls.length = 0
      await setStatus(first.booking.id, 'cancelled')
      await sendNotifications(payload, ['telegram'])
      expect(sentTo(from.id)).toHaveLength(0)
    })

    it('writes in the language of the booking', async () => {
      const { telegramURL } = await book(a, '2030-01-10T10:00:00.000Z', undefined, 'en')
      const from = newPerson()
      await write(from, `/start ${token(telegramURL!)}`)
      expect(textsTo(from.id)[0]).toContain('Your booking is awaiting confirmation')
    })

    it('ignores used, expired and invented tokens', async () => {
      const { telegramURL } = await book(a, '2030-01-11T10:00:00.000Z')
      const start = `/start ${token(telegramURL!)}`
      const links = async (from: From) => (await payload.count({ collection: 'telegram-links', where: { chat: { equals: (await chatRow(from)).id } } })).totalDocs
      const [first, second, third, fourth] = [newPerson(), newPerson(), newPerson(), newPerson()]
      await write(first, start)
      await write(second, start)
      expect([await links(first), await links(second)]).toEqual([1, 0])
      expect(textsTo(second.id)[0]).toContain('вже використане')
      const expired = await book(a, '2030-01-11T11:00:00.000Z')
      await database(payload).execute(sql`UPDATE telegram_links SET token_expires_at = now() - interval '1 minute' WHERE booking_id = ${expired.booking.id}`)
      await write(third, `/start ${token(expired.telegramURL!)}`)
      await write(fourth, `/start t_${'x'.repeat(43)}`)
      expect([await links(third), await links(fourth)]).toEqual([0, 0])
    })

    it('repeats a refused message but never one that may have arrived', async () => {
      const chat = await connectStaff(ownerA, a)
      calls.length = 0
      let refused = true
      respond = ({ params }) => {
        if (String(params.chat_id) !== String(chat.id) || !refused) return
        refused = false
        return { status: 429, body: { ok: false, description: 'Too Many Requests', parameters: { retry_after: 1 } } }
      }
      await book(a, '2030-01-13T10:00:00.000Z')
      await sendNotifications(payload, ['telegram'])
      expect(sentTo(chat.id)).toHaveLength(2)

      calls.length = 0
      respond = () => ({ error: new DOMException('timeout', 'TimeoutError') })
      await book(a, '2030-01-13T11:00:00.000Z')
      await sendNotifications(payload, ['telegram'])
      await database(payload).execute(sql`UPDATE notifications SET next_attempt_at = now() WHERE status = 'queued'`)
      await sendNotifications(payload, ['telegram'])
      expect(sentTo(chat.id)).toHaveLength(1)
      await workspace(ownerA, a, { action: 'telegram-disconnect' })
    }, 20_000)

    it('leaves bookings alone when the queue or the settings are broken', async () => {
      const db = database(payload)
      await db.execute(sql`ALTER TABLE telegram_links RENAME TO telegram_links_away`)
      try {
        const { booking, telegramURL } = await book(a, '2030-01-14T10:00:00.000Z')
        expect(telegramURL).toBeUndefined()
        expect((await setStatus(booking.id, 'confirmed')).status).toBe('confirmed')
      } finally {
        await db.execute(sql`ALTER TABLE telegram_links_away RENAME TO telegram_links`)
      }
      delete process.env.TELEGRAM_BOT_TOKEN
      const { telegramURL } = await book(a, '2030-01-14T11:00:00.000Z')
      expect(telegramURL).toBeUndefined()
      expect(await workspace(ownerA, a)).toEqual({ enabled: false, connections: [] })
      const { POST } = await import('@/app/(frontend)/api/telegram/webhook/route')
      expect((await POST(new Request('http://localhost', { method: 'POST', body: '{}' }))).status).toBe(404)
      configure()
      process.env.BOOKTIME_TELEGRAM_URL = 'javascript:alert(1)'
      expect((await book(a, '2030-01-14T12:00:00.000Z')).telegramURL).toBeUndefined()
      expect(calls).toHaveLength(0)
    })
  })

  describe('broadcasts', () => {
    it('sends once, after confirmation, to owners and leads only', async () => {
      await database(payload).execute(sql`UPDATE telegram_chats SET subscribed = false`)
      const [lead, stopped, blocked, late] = [newPerson(), newPerson(), newPerson(), newPerson()]
      for (const from of [lead, stopped, blocked, late]) await write(from, '/start')
      await write(stopped, '/stop')
      const owner = await connectStaff(ownerA, a)
      const customer = newPerson()
      const { telegramURL } = await book(a, '2030-01-15T10:00:00.000Z')
      await write(customer, `/start ${token(telegramURL!)}`)
      await write(customer, 'Чи є парковка?')
      await sendNotifications(payload, ['telegram'])

      calls.length = 0
      await inGroup('/broadcast', 777)
      expect(sentTo(group).map(({ method }) => method)).toEqual(['copyMessage', 'sendMessage'])
      expect(textsTo(group)[1]).toContain('Отримувачів: 4')
      expect(textsTo(group)[1]).toContain('власники й команди салонів: 1')
      const [[{ callback_data: confirm }]] = (sentTo(group)[1].params.reply_markup as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard
      await sendNotifications(payload, ['telegram'])
      await press(confirm, { id: -999, type: 'supergroup' })
      await sendNotifications(payload, ['telegram'])
      const people = [lead, stopped, blocked, late, owner, customer]
      expect(people.flatMap(({ id }) => sentTo(id))).toHaveLength(0)

      await Promise.all([press(confirm), press(confirm)])
      await press('news:off', { id: late.id, type: 'private' }, late)
      respond = ({ method, params }) => method === 'copyMessage' && String(params.chat_id) === String(blocked.id)
        ? { status: 403, body: { ok: false, description: 'Forbidden: bot was blocked by the user' } } : undefined
      calls.length = 0
      await sendNotifications(payload, ['telegram'])
      await press(confirm)
      await sendNotifications(payload, ['telegram'])
      expect(people.map(({ id }) => sentTo(id).length)).toEqual([1, 0, 1, 0, 1, 0])
      expect(JSON.stringify(sentTo(lead.id)[0].params.reply_markup)).toContain('/stop')
      expect(await chatRow(blocked)).toMatchObject({ subscribed: false })
      expect(textsTo(group)).toHaveLength(1)
      expect(textsTo(group)[0]).toContain('Надіслано: 2 із 4')
      expect(textsTo(group)[0]).toContain('заблокували бота: 1')

      // Support still works after /stop, and /subscribe brings the news back.
      calls.length = 0
      await write(stopped, 'Ще питання')
      expect(sentTo(group)).toHaveLength(1)
      await write(stopped, '/subscribe')
      expect(await chatRow(stopped)).toMatchObject({ subscribed: true })
      await workspace(ownerA, a, { action: 'telegram-disconnect' })
    }, 20_000)
  })

  it('shows subscriber data to platform administrators only', async () => {
    const request = async (user?: User) => createLocalReq(user ? { user: { ...user, collection: 'users' } } : {}, payload)
    const { docs: [platform] } = await payload.find({ collection: 'users', where: { email: { equals: `boot-${suffix}@example.com` } } })
    for (const collection of ['telegram-chats', 'telegram-links', 'telegram-broadcasts', 'notifications', 'telegram-updates', 'telegram-support-messages'] as const) {
      const read = (req: PayloadRequest) => payload.find({ collection, req, overrideAccess: false, limit: 1 })
      await expect(read(await request(ownerA))).rejects.toThrow()
      await expect(read(await request())).rejects.toThrow()
      await expect(read(await request(platform))).resolves.toBeDefined()
      await expect(payload.create({ collection, data: {} as never, req: await request(ownerA), overrideAccess: false })).rejects.toThrow()
    }
  })
})

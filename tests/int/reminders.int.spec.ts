// @vitest-environment node
import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { configureTestEnvironment } from '../helpers/testEnvironment'
import { database, type NotificationChannel } from '@/notifications/queue'
import { queueReminders } from '@/notifications/reminders'
import { sendNotifications } from '@/notifications/deliver'

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const both: NotificationChannel[] = ['telegram', 'email']
const hour = 3_600_000
const telegram: { chat_id: string; text: string }[] = []
let telegramReply: () => Response = () => Response.json({ ok: true, result: { message_id: 1 } })
let payload: Payload
let tenant: number
let resource: number
let customer: number
let slot = 0
const email = vi.fn()

// Fixtures are confined to BOOKING_TEST_DATABASE_URL, validated by configureTestEnvironment.
describe('visit reminders', () => {
  const run = async (channels = both) => {
    await queueReminders(payload, channels)
    await sendNotifications(payload, channels)
  }

  /** A confirmed visit that starts in `hours`, last changed `known` hours ago, optionally connected to Telegram. */
  async function visit({ hours, known = 72, connected = true, language = 'uk', to = customer }: {
    hours: number; known?: number; connected?: boolean; language?: 'uk' | 'en'; to?: number
  }) {
    // Visits get their own days first, so that they never overlap, and then the time under test.
    const start = new Date(Date.UTC(2031, 0, 1 + ++slot, 10))
    const booking = await payload.create({ collection: 'bookings', data: {
      tenant, resource, customer: to, language, startTime: start.toISOString(), endTime: new Date(+start + hour / 2).toISOString(),
      status: 'pending', createdBy: 'customer',
    } })
    const chat = `9${booking.id}`
    if (connected) {
      const saved = await payload.create({ collection: 'telegram-chats', data: { telegramId: chat } })
      await payload.create({ collection: 'telegram-links', data: {
        kind: 'customer', tenant, booking: booking.id, chat: saved.id, language, linkedAt: new Date(Date.now() - known * hour).toISOString(),
      } })
    }
    await setVisit(booking.id, hours, known)
    return { id: booking.id, chat }
  }

  async function setVisit(id: number, hours: number, known: number) {
    await database(payload).execute(sql`
      UPDATE bookings SET status = 'confirmed', updated_at = now() - ${known} * interval '1 hour',
        start_time = now() + ${hours} * interval '1 hour',
        end_time = now() + ${hours + 0.02} * interval '1 hour', occupied_until = now() + ${hours + 0.02} * interval '1 hour'
      WHERE id = ${id}
    `)
  }
  const cancel = (id: number) => database(payload).execute(sql`UPDATE bookings SET status = 'cancelled' WHERE id = ${id}`)
  const startedAgo = (hours: number) => database(payload).execute(sql`
    UPDATE notifications SET created_at = now() - ${hours} * interval '1 hour' WHERE key = 'reminders:started'
  `)

  let lock: { query: (text: string) => Promise<unknown>; release: (destroy?: boolean) => void } | undefined

  beforeAll(async () => {
    configureTestEnvironment()
    delete process.env.BREVO_API_KEY
    delete process.env.BOOKING_REMINDERS_DISABLED
    process.env.TELEGRAM_BOT_TOKEN = 'test-token'
    process.env.TELEGRAM_WEBHOOK_SECRET = 'test-webhook-secret'
    const realFetch = globalThis.fetch
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input).startsWith('https://api.telegram.org/')) return realFetch(input, init)
      telegram.push(JSON.parse(String(init?.body)))
      return telegramReply()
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
    payload.sendEmail = email
    tenant = (await payload.create({ collection: 'tenants', data: { name: 'Студія', slug: `rem-${suffix}`, status: 'active', tier: 'free', maxResources: 1, timeZone: 'America/New_York' } })).id
    resource = (await payload.create({ collection: 'resources', data: { tenant, name: 'Марія' } })).id
    customer = (await payload.create({ collection: 'customers', data: { tenant, email: `rem-${suffix}@example.com`, name: 'Ірина' } })).id
  }, 120_000)

  const clear = async () => {
    const db = database(payload)
    for (const table of ['notifications', 'telegram_links', 'telegram_chats']) await db.execute(sql.raw(`DELETE FROM ${table}`))
    await db.execute(sql`DELETE FROM bookings WHERE tenant_id = ${tenant}`)
  }

  beforeEach(async () => {
    await clear()
    await queueReminders(payload, both)
    await startedAgo(200)
    telegram.length = 0
    email.mockReset().mockResolvedValue({})
    telegramReply = () => Response.json({ ok: true, result: { message_id: 1 } })
  })

  afterAll(async () => {
    if (!payload) return
    await clear()
    for (const collection of ['customers', 'resources', 'booking-settings'] as const) {
      await payload.delete({ collection, where: { tenant: { equals: tenant } } })
    }
    await payload.delete({ collection: 'tenants', id: tenant })
    vi.unstubAllGlobals()
    lock?.release(true)
    await payload.db.destroy?.()
  }, 60_000)

  it('sends each channel once, even when runs overlap', async () => {
    const { chat } = await visit({ hours: 23.9 })
    await Promise.all([run(), run()])
    await run()
    expect(telegram).toHaveLength(1)
    expect(telegram[0]).toMatchObject({ chat_id: chat, text: expect.stringContaining('Нагадуємо про ваш запис') })
    expect(email).toHaveBeenCalledTimes(1)
    expect(email.mock.calls[0][0]).toMatchObject({ to: `rem-${suffix}@example.com`, subject: 'Студія — Нагадуємо про ваш запис' })
  })

  it('waits until a day before the visit', async () => {
    const { id } = await visit({ hours: 24.5 })
    await run()
    expect(telegram).toHaveLength(0)
    expect(email).not.toHaveBeenCalled()
    await setVisit(id, 23.9, 72)
    await run()
    expect([telegram.length, email.mock.calls.length]).toEqual([1, 1])
  })

  it('reminds about short-notice visits two hours ahead, and not at all when they are closer', async () => {
    const { id } = await visit({ hours: 10, known: 1 })
    await run()
    expect(email).not.toHaveBeenCalled()
    await setVisit(id, 1.9, 9)
    await run()
    expect([telegram.length, email.mock.calls.length]).toEqual([1, 1])
    await visit({ hours: 1, known: 0.2 })
    await run()
    expect([telegram.length, email.mock.calls.length]).toEqual([1, 1])
  })

  it('reminds again after a visit moves', async () => {
    const { id } = await visit({ hours: 23.9 })
    await run()
    await setVisit(id, 80, 0)
    await run()
    expect(email).toHaveBeenCalledTimes(1)
    await setVisit(id, 23.5, 56)
    await run()
    expect([telegram.length, email.mock.calls.length]).toEqual([2, 2])
  })

  it('drops a queued reminder when the visit moves or is cancelled', async () => {
    const [moved, cancelled] = [await visit({ hours: 23.9 }), await visit({ hours: 23.8 })]
    await queueReminders(payload, both)
    await setVisit(moved.id, 60, 0)
    await cancel(cancelled.id)
    await run()
    expect(telegram).toHaveLength(0)
    expect(email).not.toHaveBeenCalled()
  })

  it('catches up after a pause but never writes once the visit has started', async () => {
    await visit({ hours: 5 })
    await visit({ hours: -0.01 })
    const late = await visit({ hours: 23.7 })
    await queueReminders(payload, both)
    await setVisit(late.id, -0.1, 72)
    await run()
    expect([telegram.length, email.mock.calls.length]).toEqual([1, 1])
  })

  it('starts quietly when existing visits are already within a day', async () => {
    await visit({ hours: 20 })
    const soon = await visit({ hours: 2.5 })
    await visit({ hours: 1.5 })
    await database(payload).execute(sql`DELETE FROM notifications`)
    await run()
    await run()
    expect(telegram).toHaveLength(0)
    expect(email).not.toHaveBeenCalled()
    // The ordinary two-hour reminder of an existing visit still comes in its time.
    await startedAgo(0.2)
    await setVisit(soon.id, 1.9, 72)
    await run()
    expect([telegram.length, email.mock.calls.length]).toEqual([1, 1])
  })

  it('stays silent while switched off, and releases nothing overdue afterwards', async () => {
    const soon = await visit({ hours: 23.9 })
    await queueReminders(payload, both)
    vi.stubEnv('BOOKING_REMINDERS_DISABLED', '1')
    try {
      // Neither a reminder that is already queued nor a new one goes out.
      await sendNotifications(payload, both)
      await visit({ hours: 23.8 })
      await run()
      await run()
      expect([telegram.length, email.mock.calls.length]).toEqual([0, 0])
    } finally {
      vi.unstubAllEnvs()
    }
    await run()
    await run()
    expect([telegram.length, email.mock.calls.length]).toEqual([0, 0])
    // The next reminder that falls due after switching on goes out as usual.
    await startedAgo(0.2)
    await setVisit(soon.id, 1.9, 72)
    await run()
    expect([telegram.length, email.mock.calls.length]).toEqual([1, 1])
  })

  it('still sends booking messages while reminders are switched off', async () => {
    const { id, chat } = await visit({ hours: 48 })
    vi.stubEnv('BOOKING_REMINDERS_DISABLED', '1')
    try {
      await payload.update({ collection: 'bookings', id, data: { status: 'cancelled' } })
      await run()
    } finally {
      vi.unstubAllEnvs()
    }
    expect(telegram).toHaveLength(1)
    expect(telegram[0]).toMatchObject({ chat_id: chat, text: expect.stringContaining('Ваш запис скасовано') })
  })

  it('keeps the channels independent', async () => {
    await visit({ hours: 23.9 })
    email.mockRejectedValue(new Error('Brevo email request failed.'))
    await run()
    await run()
    expect([telegram.length, email.mock.calls.length]).toEqual([1, 1])

    email.mockReset().mockResolvedValue({})
    telegramReply = () => Response.json({ ok: false, description: 'Forbidden: bot was blocked by the user' }, { status: 403 })
    await visit({ hours: 23.8 })
    await run()
    await run()
    expect([telegram.length, email.mock.calls.length]).toEqual([2, 1])
  })

  it('repeats an email only after a clear refusal', async () => {
    await visit({ hours: 23.9, connected: false })
    email.mockRejectedValueOnce(new Error('Brevo rejected email (HTTP 429).'))
    await run()
    await database(payload).execute(sql`UPDATE notifications SET next_attempt_at = now() WHERE status = 'queued'`)
    await run()
    await run()
    expect(email).toHaveBeenCalledTimes(2)
    expect(telegram).toHaveLength(0)
  })

  it('skips a customer without an email address and respects the salon’s switch', async () => {
    const other = await payload.create({ collection: 'customers', data: { tenant, email: `none-${suffix}@example.com` } })
    await database(payload).execute(sql`UPDATE customers SET email = '' WHERE id = ${other.id}`)
    await visit({ hours: 23.9, to: other.id })
    await run()
    expect([telegram.length, email.mock.calls.length]).toEqual([1, 0])

    await database(payload).execute(sql`UPDATE booking_settings SET notifications_enabled = false WHERE tenant_id = ${tenant}`)
    await visit({ hours: 23.8 })
    await run()
    await database(payload).execute(sql`UPDATE booking_settings SET notifications_enabled = true WHERE tenant_id = ${tenant}`)
    expect([telegram.length, email.mock.calls.length]).toEqual([1, 0])
  })

  it('uses the time zone of the salon and the language of the booking', async () => {
    const { id } = await visit({ hours: 23.9, language: 'en' })
    const { rows: [{ start }] } = await database(payload).execute<{ start: string }>(sql`SELECT start_time AS start FROM bookings WHERE id = ${id}`)
    const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(start))
    await run()
    expect(telegram[0].text).toContain('A reminder of your booking')
    expect(telegram[0].text).toContain(time)
    const { subject, text } = email.mock.calls[0][0]
    expect(subject).toBe('Студія — A reminder of your booking')
    expect(text).toContain(`${time} – `)
    expect(text).toContain('America/New_York')
  })
})

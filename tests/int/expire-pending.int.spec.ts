// @vitest-environment node
import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { createLocalReq, getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { lockTestDatabase } from '../helpers/lockTestDatabase'
import { configureTestEnvironment } from '../helpers/testEnvironment'
import { createBookingEndpoint } from '@/booking/endpoints/createBooking'
import { expirePendingBookings } from '@/booking/jobs/expirePendingBookings'
import { sendNotifications } from '@/notifications/deliver'
import { database } from '@/notifications/queue'

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const slug = `exp-${suffix}`
const customerEmail = `exp-${suffix}@example.com`
const customerChat = '7001'
const staffChat = '7002'
const telegram: { chat_id: string; text: string }[] = []
const email = vi.fn()
let payload: Payload
let tenant: number
let resource: number
let staff: number
const unlock: (() => void)[] = []

// Fixtures are confined to BOOKING_TEST_DATABASE_URL, validated by configureTestEnvironment.
describe('expiring unconfirmed bookings', () => {
  async function request(startTime: string) {
    const req = await createLocalReq({ req: {
      headers: new Headers({ host: `${slug}.booking-test.local` }),
      json: async () => ({ resource, startTime, customer: { email: customerEmail, phone: '+380000000000', name: 'Ірина' } }),
    } }, payload)
    const response = await createBookingEndpoint.handler(req)
    return { status: response.status, id: (await response.json() as { booking?: { id: number } }).booking?.id }
  }

  /** A booking made on the site, with the customer and one team member connected to Telegram. */
  async function book(startTime = '2031-03-01T10:00:00.000Z') {
    const { status, id } = await request(startTime)
    expect(status).toBe(201)
    const link = { tenant, linkedAt: new Date().toISOString(), language: 'uk' as const }
    const chat = async (telegramId: string) => (await payload.create({ collection: 'telegram-chats', data: { telegramId } })).id
    await payload.create({ collection: 'telegram-links', data: { ...link, kind: 'customer', booking: id, chat: await chat(customerChat) } })
    await payload.create({ collection: 'telegram-links', data: { ...link, kind: 'staff', user: staff, chat: await chat(staffChat) } })
    return id!
  }
  const overdue = (id: number) =>
    database(payload).execute(sql`UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = ${id}`)
  const status = async (id: number) => (await payload.findByID({ collection: 'bookings', id, depth: 0 })).status
  const run = async () => {
    const expired = await expirePendingBookings(payload)
    await sendNotifications(payload, ['telegram'])
    return expired
  }
  const messages = (chat: string) => telegram.filter(({ chat_id }) => chat_id === chat).map(({ text }) => text)

  const clear = async () => {
    const db = database(payload)
    for (const table of ['notifications', 'telegram_links', 'telegram_chats']) await db.execute(sql.raw(`DELETE FROM ${table}`))
    await db.execute(sql`DELETE FROM bookings WHERE tenant_id = ${tenant}`)
  }

  beforeAll(async () => {
    configureTestEnvironment()
    process.env.BOOKING_BASE_DOMAIN = 'booking-test.local'
    delete process.env.BREVO_API_KEY
    process.env.TELEGRAM_BOT_TOKEN = 'test-token'
    process.env.TELEGRAM_WEBHOOK_SECRET = 'test-webhook-secret'
    const realFetch = globalThis.fetch
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!String(input).startsWith('https://api.telegram.org/')) return realFetch(input, init)
      telegram.push(JSON.parse(String(init?.body)))
      return Response.json({ ok: true, result: { message_id: 1 } })
    })
    const { default: config } = await import('@/payload.config')
    const instance = await getPayload({ config: await config })
    // An import that loads the config too early would point at the developer's own database.
    expect((instance.db as unknown as PostgresAdapter).poolOptions?.connectionString).toBe(process.env.BOOKING_TEST_DATABASE_URL)
    payload = instance
    unlock.push(await lockTestDatabase(payload, 'notification-specs'), await lockTestDatabase(payload, 'expiry-specs'))
    payload.sendEmail = email
    tenant = (await payload.create({ collection: 'tenants', data: { name: 'Студія', slug, status: 'active', tier: 'free', maxResources: 1 } })).id
    resource = (await payload.create({ collection: 'resources', data: { tenant, name: 'Марія' } })).id
    const weeklyHours = (['1', '2', '3', '4', '5', '6', '7'] as const).map((day) => ({ day, startTime: '00:00', endTime: '23:30' }))
    await payload.create({ collection: 'schedules', data: { tenant, resource, slotDuration: 30, weeklyHours } })
    // The first user of an empty database becomes a platform administrator without salons.
    await payload.create({ collection: 'users', data: { email: `boot-${suffix}@example.com`, password: 'test-password', roles: ['super-admin'] } })
    staff = (await payload.create({ collection: 'users', data: {
      email: `staff-${suffix}@example.com`, password: 'test-password', roles: [], tenants: [{ tenant, roles: ['staff'] }],
    } })).id
  }, 180_000)

  beforeEach(async () => {
    await clear()
    telegram.length = 0
    email.mockReset().mockResolvedValue({})
  })

  afterAll(async () => {
    if (!payload) return
    if (tenant) {
      await clear()
      for (const collection of ['schedules', 'customers', 'resources', 'booking-settings'] as const) {
        await payload.delete({ collection, where: { tenant: { equals: tenant } } })
      }
      await payload.delete({ collection: 'users', where: { email: { in: [`boot-${suffix}@example.com`, `staff-${suffix}@example.com`] } } })
      await payload.delete({ collection: 'tenants', id: tenant })
    }
    vi.unstubAllGlobals()
    for (const release of unlock) release()
    await payload.db.destroy?.()
  }, 60_000)

  it('frees the time of an overdue booking and tells the customer once', async () => {
    const start = '2031-03-01T10:00:00.000Z'
    const id = await book(start)
    expect((await request(start)).status).toBe(409)
    await overdue(id)
    expect(await run()).toBe(1)
    expect(await run()).toBe(0)
    expect(await status(id)).toBe('expired')
    expect(email).toHaveBeenCalledTimes(1)
    expect(email.mock.calls[0][0]).toMatchObject({ to: customerEmail, subject: 'Студія — Час підтвердження запису минув' })
    expect(messages(customerChat)).toEqual([expect.stringContaining('Час підтвердження запису минув')])
    expect(messages(staffChat)).toEqual([expect.stringContaining('Запис не підтверджено вчасно')])
    expect((await request(start)).status).toBe(201)
  })

  it('tells only the team when the visit time has already passed', async () => {
    const id = await book()
    await database(payload).execute(sql`
      UPDATE bookings SET start_time = now() - interval '2 hours', end_time = now() - interval '90 minutes', occupied_until = now() - interval '90 minutes'
      WHERE id = ${id}
    `)
    await overdue(id)
    expect(await run()).toBe(1)
    expect(await status(id)).toBe('expired')
    expect(email).not.toHaveBeenCalled()
    expect(messages(customerChat)).toEqual([])
    expect(messages(staffChat)).toEqual([expect.stringContaining('Запис не підтверджено вчасно')])
  })

  it('leaves bookings that are confirmed or not yet due', async () => {
    const waiting = await book()
    const { id: confirmed } = await request('2031-03-01T12:00:00.000Z')
    await database(payload).execute(sql`UPDATE bookings SET status = 'confirmed' WHERE id = ${confirmed}`)
    await overdue(confirmed!)
    expect(await run()).toBe(0)
    expect([await status(waiting), await status(confirmed!)]).toEqual(['pending', 'confirmed'])
    expect(email).not.toHaveBeenCalled()
  })

  it('leaves a salon that switched expiry off', async () => {
    const id = await book()
    await overdue(id)
    const toggle = (enabled: boolean) => payload.update({
      collection: 'booking-settings', where: { tenant: { equals: tenant } }, data: { pendingExpiration: { enabled } },
    })
    await toggle(false)
    try {
      expect(await run()).toBe(0)
      expect(await status(id)).toBe('pending')
    } finally {
      await toggle(true)
    }
    expect(await run()).toBe(1)
  })

  it('stops at the limit and does not expire a booking twice in overlapping runs', async () => {
    const ids = [await book()]
    for (const hour of [11, 12]) ids.push((await request(`2031-03-01T${hour}:00:00.000Z`)).id!)
    for (const id of ids) await overdue(id)
    expect(await expirePendingBookings(payload, 1)).toBe(1)
    const counts = await Promise.all([expirePendingBookings(payload), expirePendingBookings(payload)])
    expect(counts[0] + counts[1]).toBe(2)
    expect(email).toHaveBeenCalledTimes(3)
  })
})

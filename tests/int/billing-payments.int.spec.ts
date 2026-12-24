// @vitest-environment node
import { createSign, generateKeyPairSync } from 'node:crypto'
import { NextRequest } from 'next/server'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { addPeriods, countPeriods } from '@/billing/period'
import { configureTestEnvironment } from '../helpers/testEnvironment'

const rate = { currency: 'USD' as const, rate: 42.5, date: '2030-01-01T09:00:00.000Z' }
const { getHryvniaRate } = vi.hoisted(() => ({ getHryvniaRate: vi.fn() }))
vi.mock('@/billing/hryvniaRate', () => ({ getHryvniaRate }))

const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
const otherKeys = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
const pem = keys.publicKey.export({ type: 'spki', format: 'pem' }).toString()
const day = 86_400_000

type Invoice = { invoiceId: string; amount: number; ccy: number; reference: string; status: string; modifiedDate: string }
const invoices = new Map<string, Invoice>()
const created: Record<string, unknown>[] = []
let createFails = false

// Stands in for api.monobank.ua. Any other address is a mistake in the test.
const monobank = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(String(input))
  if (url.origin !== 'https://api.monobank.ua') throw new Error(`Unexpected request to ${url.origin}`)
  expect(new Headers(init?.headers).get('x-token')).toBe('test-token')
  if (url.pathname === '/api/merchant/pubkey') return Response.json({ key: Buffer.from(pem).toString('base64') })
  if (url.pathname === '/api/merchant/invoice/create') {
    if (createFails) return new Response(null, { status: 500 })
    const body = JSON.parse(String(init?.body))
    created.push(body)
    const invoiceId = `inv-${suffix}-${created.length}`
    invoices.set(invoiceId, {
      invoiceId, amount: body.amount, ccy: body.ccy, reference: body.merchantPaymInfo.reference,
      status: 'created', modifiedDate: new Date().toISOString(),
    })
    return Response.json({ invoiceId, pageUrl: `https://pay.example/${invoiceId}` })
  }
  if (url.pathname === '/api/merchant/invoice/status') return Response.json(invoices.get(url.searchParams.get('invoiceId')!))
  return new Response(null, { status: 404 })
})

describe('billing payments', () => {
  let payload: Payload
  let plan: number
  const prices = { month: 0, year: 0 }
  const tenants: { id: number; slug: string }[] = []
  let bootstrap: number
  const users: Record<'adminA' | 'adminB' | 'staffA', { id: number; cookie: string }> = {} as never
  let modules: {
    payments: typeof import('@/billing/payments')
    webhook: typeof import('@/app/(frontend)/api/billing/monobank/route')
    billing: typeof import('@/app/(frontend)/api/workspace/[slug]/billing/route')
  }

  const pay = async (user: keyof typeof users | null, slug: string, interval: unknown, extra: object = {}, origin = 'http://127.0.0.1:3100') => {
    const response = await modules.billing.POST(new NextRequest(`http://127.0.0.1:3100/api/workspace/${slug}/billing?lang=en`, {
      method: 'POST', body: JSON.stringify({ interval, ...extra }),
      headers: { host: '127.0.0.1:3100', origin, ...(user && { cookie: users[user].cookie }) },
    }), { params: Promise.resolve({ slug }) })
    return { status: response.status, body: await response.json() as { url?: string; error?: string } }
  }
  const webhook = async (state: object, key = keys.privateKey) => {
    const body = JSON.stringify(state)
    const signature = createSign('SHA256').update(body).sign(key, 'base64')
    return (await modules.webhook.POST(new Request('http://127.0.0.1:3100/api/billing/monobank', {
      method: 'POST', body, headers: { 'x-sign': signature },
    }))).status
  }
  const paymentFor = async (invoiceId: string) => (await payload.find({
    collection: 'billing-payments', where: { invoiceId: { equals: invoiceId } }, depth: 0,
  })).docs[0]
  const subscriptions = async (tenant: number) => (await payload.find({
    collection: 'tenant-subscriptions', where: { tenant: { equals: tenant } }, depth: 0, sort: 'id',
  })).docs
  const invoiceFrom = (url?: string) => invoices.get(url!.split('/').pop()!)!
  const event = (invoice: Invoice, status: string, offset = 1000, change: object = {}) => ({
    ...invoice, status, finalAmount: invoice.amount,
    modifiedDate: new Date(Date.parse(invoice.modifiedDate) + offset).toISOString(), ...change,
  })
  const makeTenant = async (name: string, subscription?: object) => {
    const tenant = await payload.create({
      collection: 'tenants', data: { name, slug: `${name}-${suffix}`, status: 'active', maxResources: 1 },
    })
    tenants.push(tenant)
    if (subscription) await payload.create({
      collection: 'tenant-subscriptions', data: { tenant: tenant.id, price: prices.month, status: 'pending', ...subscription },
    })
    return tenant
  }

  beforeAll(async () => {
    configureTestEnvironment()
    vi.stubGlobal('fetch', monobank)
    getHryvniaRate.mockResolvedValue(rate)
    const { default: config } = await import('@/payload.config')
    payload = await getPayload({ config })
    modules = {
      payments: await import('@/billing/payments'),
      webhook: await import('@/app/(frontend)/api/billing/monobank/route'),
      billing: await import('@/app/(frontend)/api/workspace/[slug]/billing/route'),
    }
    plan = (await payload.create({ collection: 'billing-plans', data: { code: `pay-${suffix}`, name: 'Solo', active: true, maxResources: 1 } })).id
    for (const [interval, amount] of [['month', 999], ['year', 10790]] as const) {
      prices[interval] = (await payload.create({
        collection: 'billing-prices', data: { plan, name: interval, interval, amount, currency: 'USD', status: 'published' },
      })).id
    }
    await payload.update({ collection: 'billing-plans', id: plan, data: { monthlyPrice: prices.month, annualPrice: prices.year } })
    const a = await makeTenant('pay-a', {})
    const b = await makeTenant('pay-b', {})

    // The first user of an empty database always becomes the platform administrator.
    bootstrap = (await payload.create({
      collection: 'users', data: { email: `bootstrap-${suffix}@example.com`, password: 'test-password', roles: ['super-admin'] },
    })).id
    const { createGoogleSession, issueWorkspaceCookie, workspaceCookieName } = await import('@/booking/workspace/session')
    for (const [name, tenant, role] of [['adminA', a.id, 'tenant-admin'], ['adminB', b.id, 'tenant-admin'], ['staffA', a.id, 'staff']] as const) {
      const email = `${name.toLowerCase()}-${suffix}@example.com`
      const user = await payload.create({
        collection: 'users', data: { email, password: 'test-password', roles: [], tenants: [{ tenant, roles: [role] }] },
      })
      const session = await createGoogleSession(payload, user.id, email)
      users[name] = {
        id: user.id,
        cookie: `${workspaceCookieName('session')}=${await issueWorkspaceCookie(payload, user.id, session.sessionId, session.expires)}`,
      }
    }
  }, 60_000)

  beforeEach(() => {
    process.env.MONOBANK_ACQUIRING_TOKEN = 'test-token'
    createFails = false
    getHryvniaRate.mockResolvedValue(rate)
  })

  afterAll(async () => {
    vi.unstubAllGlobals()
    delete process.env.MONOBANK_ACQUIRING_TOKEN
    if (!payload) return
    const ids = tenants.map(({ id }) => id)
    for (const collection of ['billing-payments', 'tenant-subscriptions', 'booking-settings'] as const) {
      await payload.delete({ collection, where: { tenant: { in: ids } } })
    }
    await payload.delete({ collection: 'users', where: { id: { in: [bootstrap, ...Object.values(users).map(({ id }) => id)].filter(Boolean) } } })
    await payload.delete({ collection: 'tenants', where: { id: { in: ids } } })
    if (plan) {
      await payload.delete({ collection: 'billing-prices', where: { plan: { equals: plan } } })
      await payload.delete({ collection: 'billing-plans', id: plan })
    }
    await payload.db.destroy?.()
  }, 60_000)

  it('lets only the administrator of the organization start and see payments', async () => {
    const [a, b] = tenants
    expect((await pay(null, a.slug, 'month')).status).toBe(401)
    expect((await pay('staffA', a.slug, 'month')).status).toBe(403)
    expect((await pay('adminB', a.slug, 'month')).status).toBe(404)
    expect((await pay('adminA', b.slug, 'month')).status).toBe(404)
    expect((await pay('adminA', a.slug, 'month', {}, 'https://evil.example')).status).toBe(403)
    expect((await pay('adminA', a.slug, 'week')).status).toBe(400)
    expect(created).toHaveLength(0)

    // The browser cannot choose the amount, the price or the organization.
    const { status, body } = await pay('adminA', a.slug, 'month', { amount: 1, price: prices.year, tenant: b.id })
    expect(status).toBe(200)
    const invoice = invoiceFrom(body.url)
    expect(created[0]).toMatchObject({
      amount: 42500, ccy: 980, paymentType: 'debit', redirectUrl: `http://127.0.0.1:3100/workspace/settings?lang=en&tenant=${a.slug}`,
    })
    expect(created[0]).not.toHaveProperty('webHookUrl')
    const payment = await paymentFor(invoice.invoiceId)
    expect(payment).toMatchObject({
      tenant: a.id, price: prices.month, interval: 'month', amount: 999, currency: 'USD', rate: 42.5, rateDate: rate.date,
      hryvniaAmount: 42500, status: 'created',
    })
    expect((await pay('adminA', a.slug, 'month')).body.url).toBe(body.url)
    expect(created).toHaveLength(1)

    const { createLocalReq } = await import('payload')
    for (const [name, visible] of [['adminA', 1], ['staffA', 0], ['adminB', 0]] as const) {
      const user = await payload.findByID({ collection: 'users', id: users[name].id, depth: 0 })
      const req = await createLocalReq({ user: { ...user, collection: 'users' } }, payload)
      const access = { collection: 'billing-payments', req, overrideAccess: false } as const
      const found = await payload.find({ ...access, where: { id: { equals: payment.id } } }).catch(() => ({ totalDocs: 0 }))
      expect(found.totalDocs).toBe(visible)
      await expect(payload.update({ ...access, id: payment.id, data: { status: 'success' } })).rejects.toThrow()
    }
  })

  it('rejects a forged webhook and applies a confirmed payment once', async () => {
    const [a] = tenants
    const invoice = invoiceFrom((await pay('adminA', a.slug, 'month')).body.url)
    const success = event(invoice, 'success', 5000)
    expect(await webhook(success, otherKeys.privateKey)).toBe(403)
    expect((await modules.webhook.POST(new Request('http://127.0.0.1:3100/api/billing/monobank', { method: 'POST', body: '{}' }))).status).toBe(403)
    expect((await subscriptions(a.id))[0].status).toBe('pending')

    // Success arrives first, together with its repeats; the earlier state comes last.
    expect(await Promise.all([webhook(success), webhook(success), webhook(success)])).toEqual([200, 200, 200])
    expect(await webhook(event(invoice, 'processing', 2000))).toBe(200)
    const [subscription, ...others] = await subscriptions(a.id)
    expect(others).toHaveLength(0)
    expect(subscription).toMatchObject({ status: 'active', paymentReference: `monobank ${invoice.invoiceId}` })
    expect(subscription.paidThrough).toBe(addPeriods(new Date(subscription.startsAt!), 'month').toISOString())
    expect(await paymentFor(invoice.invoiceId)).toMatchObject({
      status: 'success', needsReview: false, periodStart: subscription.startsAt, periodEnd: subscription.paidThrough,
    })
  })

  it('extends an early renewal from the paid date and switches to a yearly price', async () => {
    const [a] = tenants
    const [before] = await subscriptions(a.id)
    const monthly = invoiceFrom((await pay('adminA', a.slug, 'month')).body.url)
    expect(await webhook(event(monthly, 'success'))).toBe(200)
    const [renewed] = await subscriptions(a.id)
    expect(renewed.paidThrough).toBe(addPeriods(new Date(before.paidThrough!), 'month').toISOString())

    const yearly = invoiceFrom((await pay('adminA', a.slug, 'year')).body.url)
    // The yearly price is converted once: 107.90 USD at 42.50 is 4585.75, rounded to a whole hryvnia.
    expect(yearly.amount).toBe(458600)
    expect(await webhook(event(yearly, 'success'))).toBe(200)
    const all = await subscriptions(a.id)
    expect(all.map(({ status }) => status)).toEqual(['ended', 'active'])
    expect(all[1]).toMatchObject({ price: prices.year, startsAt: renewed.paidThrough })
    expect(all[1].paidThrough).toBe(addPeriods(new Date(renewed.paidThrough!), 'year').toISOString())
  })

  it('counts an overdue renewal from today', async () => {
    const startsAt = new Date(Date.now() - 90 * day).toISOString()
    const tenant = await makeTenant('pay-overdue', {
      status: 'active', startsAt, paidThrough: new Date(Date.now() - 30 * day).toISOString(),
      paymentConfirmedAt: startsAt, paymentReference: 'manual',
    })
    expect((await modules.payments.getBilling(payload, tenant.id, 'uk')).status).toBe('overdue')
    const url = await modules.payments.startPayment(payload, tenant, 'month', 'uk', 'http://127.0.0.1:3100/')
    const before = Date.now()
    await webhook(event(invoiceFrom(url), 'success'))
    const [subscription] = await subscriptions(tenant.id)
    expect(Date.parse(subscription.paidThrough!)).toBeGreaterThanOrEqual(+addPeriods(new Date(before), 'month'))
    expect(subscription.startsAt).toBe(startsAt)
  })

  it('flags a wrong amount, currency or reference without extending the subscription', async () => {
    const tenant = await makeTenant('pay-wrong', {})
    for (const change of [{ amount: 100, finalAmount: 100 }, { ccy: 840 }, { reference: 'someone-else' }]) {
      const url = await modules.payments.startPayment(payload, tenant, 'month', 'uk', 'http://127.0.0.1:3100/')
      const invoice = invoiceFrom(url)
      expect(await webhook(event(invoice, 'success', 1000, change))).toBe(200)
      expect(await paymentFor(invoice.invoiceId)).toMatchObject({ status: 'success', needsReview: true, appliedAt: null })
      expect((await subscriptions(tenant.id))[0]).toMatchObject({ status: 'pending' })
      // The duplicate protection looks back half a minute.
      await payload.update({
        collection: 'billing-payments', where: { invoiceId: { equals: invoice.invoiceId } },
        data: { createdAt: new Date(Date.now() - 60_000).toISOString() },
      })
    }
  })

  it('records and flags a reversed payment', async () => {
    const tenant = await makeTenant('pay-reversed', {})
    const url = await modules.payments.startPayment(payload, tenant, 'month', 'uk', 'http://127.0.0.1:3100/')
    const invoice = invoiceFrom(url)
    await webhook(event(invoice, 'success', 1000))
    const [paid] = await subscriptions(tenant.id)
    await webhook(event(invoice, 'reversed', 9000))
    await webhook(event(invoice, 'success', 1000))
    expect(await paymentFor(invoice.invoiceId)).toMatchObject({ status: 'reversed', needsReview: true })
    expect((await subscriptions(tenant.id))[0].paidThrough).toBe(paid.paidThrough)
  })

  it('does not return a tenant to a plan that the platform has replaced', async () => {
    const tenant = await makeTenant('pay-replaced', {})
    const url = await modules.payments.startPayment(payload, tenant, 'month', 'uk', 'http://127.0.0.1:3100/')
    await payload.create({ collection: 'tenant-subscriptions', data: { tenant: tenant.id, price: prices.year, status: 'pending' } })
    const invoice = invoiceFrom(url)
    expect(await webhook(event(invoice, 'success'))).toBe(200)
    expect(await paymentFor(invoice.invoiceId)).toMatchObject({ status: 'success', needsReview: true, appliedAt: null })
    expect((await subscriptions(tenant.id)).map(({ status }) => status)).toEqual(['pending', 'pending'])
  })

  it('checks the invoice when the person returns and no webhook has arrived', async () => {
    const tenant = await makeTenant('pay-return', {})
    const url = await modules.payments.startPayment(payload, tenant, 'month', 'uk', 'http://127.0.0.1:3100/')
    const invoice = invoiceFrom(url)
    invoices.set(invoice.invoiceId, event(invoice, 'success') as Invoice)
    await modules.payments.syncOpenPayments(payload, tenant.id)
    await modules.payments.syncOpenPayments(payload, tenant.id)
    expect(await modules.payments.getBilling(payload, tenant.id, 'uk')).toMatchObject({ status: 'active' })
    expect((await modules.payments.getRecentPayments(payload, tenant.id))[0]).toMatchObject({ status: 'success' })
  })

  it('creates one invoice for simultaneous clicks', async () => {
    const tenant = await makeTenant('pay-double', {})
    const before = created.length
    const start = () => modules.payments.startPayment(payload, tenant, 'month', 'uk', 'http://127.0.0.1:3100/')
    const results = await Promise.allSettled([start(), start(), start()])
    expect(created.length - before).toBe(1)
    expect(results.some(({ status }) => status === 'fulfilled')).toBe(true)
  })

  it('applies the discount of a prepared subscription', async () => {
    const tenant = await makeTenant('pay-discount', { discountPercent: 10, discountPeriods: 1 })
    const quote = async () => (await modules.payments.getBilling(payload, tenant.id, 'uk')).quotes.find(({ interval }) => interval === 'month')
    getHryvniaRate.mockClear()
    expect(await quote()).toMatchObject({ amount: 899, hryvniaAmount: 38200 })
    expect(getHryvniaRate).toHaveBeenCalledTimes(1)
    const url = await modules.payments.startPayment(payload, tenant, 'month', 'uk', 'http://127.0.0.1:3100/')
    await webhook(event(invoiceFrom(url), 'success'))
    expect(await quote()).toMatchObject({ amount: 999, hryvniaAmount: 42500 })
  })

  it('takes no payment without a token, a rate or a plan', async () => {
    const [, b] = tenants
    const before = created.length
    delete process.env.MONOBANK_ACQUIRING_TOKEN
    expect(await pay('adminB', b.slug, 'month')).toMatchObject({ status: 503, body: { error: 'unavailable' } })
    expect(await webhook({})).toBe(404)
    await expect(modules.payments.syncOpenPayments(payload, b.id)).resolves.toBeUndefined()
    expect((await modules.payments.getBilling(payload, b.id, 'uk')).quotes).toHaveLength(2)

    process.env.MONOBANK_ACQUIRING_TOKEN = 'test-token'
    getHryvniaRate.mockResolvedValue(null)
    expect(await pay('adminB', b.slug, 'month')).toMatchObject({ status: 503, body: { error: 'no-rate' } })
    expect((await modules.payments.getBilling(payload, b.id, 'uk')).quotes[0]).toMatchObject({ amount: 999, hryvniaAmount: null })

    getHryvniaRate.mockResolvedValue(rate)
    createFails = true
    expect(await pay('adminB', b.slug, 'month')).toMatchObject({ status: 502, body: { error: 'provider' } })
    createFails = false
    expect((await pay('adminB', b.slug, 'month')).status).toBe(200)

    const empty = await makeTenant('pay-empty')
    expect(await modules.payments.getBilling(payload, empty.id, 'uk')).toMatchObject({ status: 'none', quotes: [] })
    await expect(modules.payments.startPayment(payload, empty, 'month', 'uk', 'http://127.0.0.1:3100/')).rejects.toThrow('no-price')
    expect(created.length - before).toBe(1)
  })
})

it('adds calendar months and years', () => {
  const add = (date: string, interval: 'month' | 'year') => addPeriods(new Date(date), interval).toISOString()
  expect(add('2027-01-31T10:00:00.000Z', 'month')).toBe('2027-02-28T10:00:00.000Z')
  expect(add('2027-12-15T10:00:00.000Z', 'month')).toBe('2028-01-15T10:00:00.000Z')
  expect(add('2028-02-29T10:00:00.000Z', 'year')).toBe('2029-02-28T10:00:00.000Z')
  expect(countPeriods(new Date('2027-01-31T10:00:00Z'), new Date('2027-03-28T10:00:00Z'), 'month')).toBe(2)
  expect(countPeriods(new Date('2027-01-31T10:00:00Z'), new Date('2027-01-31T10:00:00Z'), 'month')).toBe(0)
})

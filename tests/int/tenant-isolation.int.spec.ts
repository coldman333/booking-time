// @vitest-environment node
import { createLocalReq, getPayload, type DataFromCollectionSlug, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'

import { lockTestDatabase } from '../helpers/lockTestDatabase'
import { configureTestEnvironment } from '../helpers/testEnvironment'
import { resourcesEndpoint } from '@/booking/endpoints/resources'
import { availableSlotsEndpoint } from '@/booking/endpoints/availableSlots'
import { getPublicCatalog } from '@/booking/catalog'
import { createBookingEndpoint } from '@/booking/endpoints/createBooking'
import { verifyAccessEndpoint } from '@/booking/endpoints/verifyAccess'
import { myBookingsEndpoint } from '@/booking/endpoints/myBookings'
import { hashAccessCode } from '@/booking/utils/tokens'
import { expirePendingBookingsTask } from '@/booking/jobs/expirePendingBookings'
import BookingListWidget from '@/booking/admin/widgets/BookingList'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ServiceCatalogBlock } from '@/payload-types'

let payload: Payload
let tenantA: number
let tenantB: number
let resourceA: number
let resourceB: number
let customerA: number
let customerB: number
let bookingA: number
let bookingB: number
let adminA: PayloadRequest
let adminB: PayloadRequest
let staffA: PayloadRequest
let mixed: PayloadRequest
let superAdmin: PayloadRequest
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const email = `shared-${suffix}@example.com`

// All fixtures live in BOOKING_TEST_DATABASE_URL, never in DATABASE_URL from .env.
describe('tenant isolation', () => {
  beforeAll(async () => {
    configureTestEnvironment()
    process.env.BOOKING_BASE_DOMAIN = 'booking-test.local'
    const { default: config } = await import('@/payload.config')
    payload = await getPayload({ config: await config })

    const a = await payload.create({ collection: 'tenants', data: { name: 'Tenant A', slug: `a-${suffix}`, status: 'active', tier: 'free', maxResources: 2 } })
    const b = await payload.create({ collection: 'tenants', data: { name: 'Tenant B', slug: `b-${suffix}`, status: 'active', tier: 'free', maxResources: 2 } })
    tenantA = a.id
    tenantB = b.id
    const platform = await payload.create({ collection: 'users', data: { email: `super-${suffix}@example.com`, password: 'test-password', roles: ['super-admin'] } })
    const userA = await payload.create({ collection: 'users', data: { email: `admin-a-${suffix}@example.com`, password: 'test-password', roles: [], tenants: [{ tenant: tenantA, roles: ['tenant-admin'] }] } })
    const userB = await payload.create({ collection: 'users', data: { email: `admin-b-${suffix}@example.com`, password: 'test-password', roles: [], tenants: [{ tenant: tenantB, roles: ['tenant-admin'] }] } })
    const staff = await payload.create({ collection: 'users', data: { email: `staff-a-${suffix}@example.com`, password: 'test-password', roles: [], tenants: [{ tenant: tenantA, roles: ['staff'] }] } })
    const mixedUser = await payload.create({ collection: 'users', data: { email: `mixed-${suffix}@example.com`, password: 'test-password', roles: [], tenants: [{ tenant: tenantA, roles: ['tenant-admin'] }, { tenant: tenantB, roles: ['staff'] }] } })
    const request = (user: typeof userA, tenant: number) => createLocalReq({ user: { ...user, collection: 'users' }, req: { headers: new Headers({ cookie: `payload-tenant=${tenant}` }) } }, payload)
    adminA = await request(userA, tenantA)
    adminB = await request(userB, tenantB)
    staffA = await request(staff, tenantA)
    mixed = await request(mixedUser, tenantB)
    superAdmin = await request(platform, tenantA)

    resourceA = (await payload.create({ collection: 'resources', data: { tenant: tenantA, name: 'Zone A' } })).id
    resourceB = (await payload.create({ collection: 'resources', data: { tenant: tenantB, name: 'Zone B' } })).id
    customerA = (await payload.create({ collection: 'customers', data: { tenant: tenantA, email, name: 'Customer A' } })).id
    customerB = (await payload.create({ collection: 'customers', data: { tenant: tenantB, email, name: 'Customer B' } })).id
    const weeklyHours = ['1', '2', '3', '4', '5', '6', '7'].map((day) => ({ day: day as '1' | '2' | '3' | '4' | '5' | '6' | '7', startTime: '00:00', endTime: '23:30' }))
    await payload.create({ collection: 'schedules', data: { tenant: tenantA, resource: resourceA, slotDuration: 30, weeklyHours } })
    await payload.create({ collection: 'schedules', data: { tenant: tenantB, resource: resourceB, slotDuration: 30, weeklyHours } })
    const startTime = '2030-01-01T10:00:00.000Z'
    const endTime = '2030-01-01T10:30:00.000Z'
    bookingA = (await payload.create({ collection: 'bookings', data: { tenant: tenantA, resource: resourceA, customer: customerA, startTime, endTime, status: 'confirmed', createdBy: 'admin' } })).id
    bookingB = (await payload.create({ collection: 'bookings', data: { tenant: tenantB, resource: resourceB, customer: customerB, startTime, endTime, status: 'confirmed', createdBy: 'admin' } })).id
  }, 60_000)

  afterAll(async () => {
    if (!payload) return
    for (const collection of ['pages', 'bookings', 'services', 'schedules', 'customers', 'resources', 'booking-settings', 'access-codes'] as const) {
      await payload.delete({ collection, where: { tenant: { in: [tenantA, tenantB].filter(Boolean) } } })
    }
    await payload.delete({ collection: 'users', where: { email: { in: [`admin-a-${suffix}@example.com`, `admin-b-${suffix}@example.com`, `staff-a-${suffix}@example.com`, `mixed-${suffix}@example.com`, `super-${suffix}@example.com`] } } })
    await payload.delete({ collection: 'tenants', where: { id: { in: [tenantA, tenantB].filter(Boolean) } } })
    await payload.db.destroy?.()
  }, 60_000)

  it('allows Payload Admin access only to organization administrators and platform administrators', async () => {
    const canAccessAdmin = payload.collections.users.config.access.admin!
    expect(await canAccessAdmin({ req: staffA })).toBe(false)
    for (const req of [adminA, adminB, mixed, superAdmin]) {
      expect(await canAccessAdmin({ req })).toBe(true)
    }
  })

  it('keeps identical customer emails and booking times independent', async () => {
    expect(customerA).not.toBe(customerB)
    expect(bookingA).not.toBe(bookingB)
    for (const [req, own, other] of [[adminA, bookingA, bookingB], [adminB, bookingB, bookingA]] as const) {
      const result = await payload.find({ collection: 'bookings', req, overrideAccess: false, depth: 0 })
      const ids = result.docs.map((doc) => doc.id)
      expect(ids).toContain(own)
      expect(ids).not.toContain(other)
      await expect(payload.findByID({ collection: 'bookings', id: other, req, overrideAccess: false })).rejects.toThrow()
      await expect(payload.update({ collection: 'bookings', id: other, data: { status: 'cancelled' }, req, overrideAccess: false })).rejects.toThrow()
    }
    const all = await payload.find({ collection: 'bookings', req: superAdmin, overrideAccess: false, depth: 0 })
    expect(all.docs.map((doc) => doc.id)).toEqual(expect.arrayContaining([bookingA, bookingB]))
  })

  it('reserves shared Payload document locks for platform editors', async () => {
    const lock = await payload.create({
      collection: 'payload-locked-documents',
      data: { globalSlug: 'header', user: { relationTo: 'users', value: superAdmin.user!.id } },
      req: superAdmin,
      overrideAccess: false,
    })

    try {
      for (const req of [adminA, staffA]) {
        await expect(payload.find({
          collection: 'payload-locked-documents', req, overrideAccess: false,
        })).resolves.toMatchObject({ docs: [] })
      }
    } finally {
      await payload.delete({ collection: 'payload-locked-documents', id: lock.id })
    }
  })

  it('isolates resource, schedule and customer queries in both directions', async () => {
    for (const [req, ownTenant, otherTenant] of [[adminA, tenantA, tenantB], [adminB, tenantB, tenantA]] as const) {
      for (const collection of ['resources', 'schedules', 'customers'] as const) {
        const result = await payload.find({ collection, req, overrideAccess: false, depth: 0 })
        expect(result.docs.some((doc) => doc.tenant === ownTenant)).toBe(true)
        expect(result.docs.some((doc) => doc.tenant === otherTenant)).toBe(false)
      }
    }
  })

  it('rejects cross-tenant relationships even for trusted server operations', async () => {
    await expect(payload.create({ collection: 'schedules', data: { tenant: tenantA, resource: resourceB, slotDuration: 30 } })).rejects.toThrow()
    await expect(payload.create({ collection: 'bookings', data: { tenant: tenantA, resource: resourceA, customer: customerB, startTime: '2030-01-02T10:00:00.000Z', endTime: '2030-01-02T10:30:00.000Z', status: 'confirmed', createdBy: 'admin' } })).rejects.toThrow()
    await expect(payload.update({ collection: 'resources', id: resourceA, data: { tenant: tenantB } })).rejects.toThrow()
  })

  it('prevents staff from managing resources and tenant administrators from changing platform limits', async () => {
    await expect(payload.create({ collection: 'resources', data: { tenant: tenantA, name: 'Forbidden' }, req: staffA, overrideAccess: false })).rejects.toThrow()
    await expect(payload.update({ collection: 'tenants', id: tenantA, data: { maxResources: 99 }, req: adminA, overrideAccess: false })).rejects.toThrow()
    await expect(payload.update({ collection: 'users', id: adminA.user!.id, data: { roles: ['super-admin'] }, req: adminA, overrideAccess: false })).resolves.toMatchObject({ roles: [] })
    await expect(payload.update({ collection: 'resources', id: resourceB, data: { name: 'Forbidden' }, req: mixed, overrideAccess: false })).rejects.toThrow()
    await expect(payload.update({ collection: 'resources', id: resourceA, data: { name: 'Allowed' }, req: mixed, overrideAccess: false })).resolves.toMatchObject({ name: 'Allowed' })
    await payload.update({ collection: 'resources', id: resourceA, data: { name: 'Zone A' } })
  })

  it('serializes concurrent resource activation at the tenant limit', async () => {
    const results = await Promise.allSettled([
      payload.create({ collection: 'resources', data: { tenant: tenantA, name: 'Concurrent A1' } }),
      payload.create({ collection: 'resources', data: { tenant: tenantA, name: 'Concurrent A2' } }),
    ])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1)
    await payload.delete({ collection: 'resources', where: { tenant: { equals: tenantA }, name: { in: ['Concurrent A1', 'Concurrent A2'] } } })
  })

  it('enforces independent active resource limits including reactivation', async () => {
    const secondA = await payload.create({ collection: 'resources', data: { tenant: tenantA, name: 'Second A' } })
    const inactiveA = await payload.create({ collection: 'resources', data: { tenant: tenantA, name: 'Inactive A', active: false } })
    await expect(payload.create({ collection: 'resources', data: { tenant: tenantA, name: 'Third A' } })).rejects.toThrow()
    await expect(payload.update({ collection: 'resources', id: inactiveA.id, data: { active: true } })).rejects.toThrow()
    const secondB = await payload.create({ collection: 'resources', data: { tenant: tenantB, name: 'Second B' }, depth: 0 })
    expect(secondB.tenant).toBe(tenantB)
    await payload.delete({ collection: 'resources', id: secondA.id })
    await payload.delete({ collection: 'resources', id: inactiveA.id })
    await payload.delete({ collection: 'resources', id: secondB.id })
  })

  it('scopes public resource lists and rejects another tenant resource', async () => {
    const publicRequest = (slug: string, body?: unknown) => createLocalReq({
      req: {
        headers: new Headers({ host: `${slug}.booking-test.local` }),
        json: async () => body,
      },
    }, payload)
    const a = await publicRequest(`a-${suffix}`)
    const b = await publicRequest(`b-${suffix}`)
    const responseA = await resourcesEndpoint.handler(a)
    const responseB = await resourcesEndpoint.handler(b)
    expect(await responseA.json()).toEqual({ docs: [{ id: resourceA, name: 'Zone A', description: null }] })
    expect(await responseB.json()).toEqual({ docs: [{ id: resourceB, name: 'Zone B', description: null }] })
    const foreignBooking = await createBookingEndpoint.handler(await publicRequest(`a-${suffix}`, {
      resource: resourceB,
      startTime: '2030-01-02T10:00:00.000Z',
      customer: { email, phone: '+380000000000' },
    }))
    expect(foreignBooking.status).toBe(404)
    expect((await resourcesEndpoint.handler(await publicRequest('unknown'))).status).toBe(404)
  })

  it('routes verified custom domains to the same tenant as its subdomain', async () => {
    const domain = `shop-${suffix}.example.com`
    const replacement = `new-${suffix}.example.com`
    const updateDomain = (data: { customDomain?: string | null; customDomainStatus?: 'verified' }) =>
      payload.update({ collection: 'tenants', id: tenantA, data })
    const requestResources = async (host: string) => resourcesEndpoint.handler(await createLocalReq({
      req: { headers: new Headers({ host, cookie: `payload-tenant=${tenantB}` }) },
    }, payload))

    try {
      await expect(updateDomain({ customDomain: ` ${domain.toUpperCase()}. `, customDomainStatus: 'verified' }))
        .resolves.toMatchObject({ customDomain: domain, customDomainStatus: 'pending' })
      expect((await requestResources(domain)).status).toBe(404)
      await expect(payload.update({
        collection: 'tenants', id: tenantB, data: { customDomain: domain.toUpperCase() },
      })).rejects.toThrow()
      await expect(updateDomain({ customDomain: `b-${suffix}.booking-test.local` })).rejects.toThrow()
      await expect(updateDomain({ customDomain: `https://${domain}` })).rejects.toThrow()

      await updateDomain({ customDomainStatus: 'verified' })
      for (const host of [`${domain.toUpperCase()}.:443`, `a-${suffix}.booking-test.local`]) {
        const response = await requestResources(host)
        expect(response.status).toBe(200)
        expect(await response.json()).toEqual({ docs: [{ id: resourceA, name: 'Zone A', description: null }] })
      }
      const other = await requestResources(`b-${suffix}.booking-test.local`)
      expect(await other.json()).toEqual({ docs: [{ id: resourceB, name: 'Zone B', description: null }] })

      const code = '234567'
      const originalHost = `a-${suffix}.booking-test.local`
      await payload.create({ collection: 'access-codes', data: {
        tenant: tenantA, email, codeHash: await hashAccessCode(code),
        expiresAt: new Date(Date.now() + 60_000).toISOString(), used: false,
      } })
      const session = await verifyAccessEndpoint.handler(await createLocalReq({ req: {
        headers: new Headers({ host: originalHost }),
        json: async () => ({ email, code }),
      } }, payload))
      expect(session.status).toBe(200)
      const { refreshToken } = await session.json() as { refreshToken: string }
      const getBookings = async (host: string) => myBookingsEndpoint.handler(await createLocalReq({
        req: { headers: new Headers({ host, authorization: `Bearer ${refreshToken}` }) },
      }, payload))
      const expectOwnBooking = async (host: string) => {
        const response = await getBookings(host)
        expect(response.status).toBe(200)
        const { bookings } = await response.json() as { bookings: { id: number }[] }
        expect(bookings.map(({ id }) => id)).toEqual([bookingA])
      }
      await expectOwnBooking(originalHost)
      process.env.BOOKING_BASE_DOMAIN = 'new-booking-test.local'
      try {
        await expectOwnBooking(`a-${suffix}.new-booking-test.local`)
        await expectOwnBooking(domain)
        expect((await getBookings(originalHost)).status).toBe(404)
        expect((await getBookings(`b-${suffix}.new-booking-test.local`)).status).toBe(401)
      } finally {
        process.env.BOOKING_BASE_DOMAIN = 'booking-test.local'
      }

      await payload.update({ collection: 'tenants', id: tenantA, data: { status: 'suspended' } })
      expect((await requestResources(domain)).status).toBe(404)
      await payload.update({ collection: 'tenants', id: tenantA, data: { status: 'active' } })
      await expect(updateDomain({ customDomain: replacement, customDomainStatus: 'verified' }))
        .resolves.toMatchObject({ customDomain: replacement, customDomainStatus: 'pending' })
      expect((await requestResources(domain)).status).toBe(404)
      expect((await requestResources(replacement)).status).toBe(404)
    } finally {
      await payload.update({ collection: 'tenants', id: tenantA, data: { customDomain: null, status: 'active' } })
    }
  })

  it('binds access codes and sessions to the tenant even for the same email', async () => {
    const code = '123456'
    await payload.create({ collection: 'access-codes', data: {
      tenant: tenantA, email, codeHash: await hashAccessCode(code),
      expiresAt: new Date(Date.now() + 60_000).toISOString(), used: false,
    } })
    const request = (slug: string, token?: string) => createLocalReq({ req: {
      headers: new Headers({ host: `${slug}.booking-test.local`, ...(token ? { authorization: `Bearer ${token}` } : {}) }),
      json: async () => ({ email, code }),
    } }, payload)
    expect((await verifyAccessEndpoint.handler(await request(`b-${suffix}`))).status).toBe(401)
    const verified = await verifyAccessEndpoint.handler(await request(`a-${suffix}`))
    expect(verified.status).toBe(200)
    const { refreshToken } = await verified.json() as { refreshToken: string }
    expect((await verifyAccessEndpoint.handler(await request(`a-${suffix}`))).status).toBe(401)
    expect((await myBookingsEndpoint.handler(await request(`b-${suffix}`, refreshToken))).status).toBe(401)
    const own = await myBookingsEndpoint.handler(await request(`a-${suffix}`, refreshToken))
    expect(own.status).toBe(200)
    const result = await own.json() as { bookings: { id: number }[] }
    expect(result.bookings.map(({ id }) => id)).toContain(bookingA)
    expect(result.bookings.map(({ id }) => id)).not.toContain(bookingB)
  })

  it('creates independent pending public bookings and ignores supplied status', async () => {
    for (const [slug, tenant, resource, customer] of [
      [`a-${suffix}`, tenantA, resourceA, customerA],
      [`b-${suffix}`, tenantB, resourceB, customerB],
    ] as const) {
      const req = await createLocalReq({ req: {
        headers: new Headers({ host: `${slug}.booking-test.local` }),
        json: async () => ({ resource, startTime: '2030-01-05T10:00:00.000Z', customer: { email, phone: '+380000000000' }, status: 'confirmed', createdBy: 'admin' }),
      } }, payload)
      const response = await createBookingEndpoint.handler(req)
      expect(response.status).toBe(201)
      const { booking } = await response.json() as { booking: { tenant: number; customer: number; status: string; createdBy: string } }
      expect(booking).toMatchObject({ tenant, customer, status: 'pending', createdBy: 'customer' })
    }
  })

  it('books translated catalog entries with tenant-local slots and historical snapshots', async () => {
    const createEntry = (req: PayloadRequest, data: Omit<DataFromCollectionSlug<'services'>, 'id' | 'createdAt' | 'updatedAt'>) =>
      payload.create({ collection: 'services', data, req, overrideAccess: false, locale: 'uk', depth: 0 })
    const a = await createEntry(adminA, { tenant: tenantA, name: 'Група А', level: 'group', resources: [resourceA], active: true })
    const b = await createEntry(adminB, { tenant: tenantB, name: 'Група Б', level: 'group', resources: [resourceB], active: true })
    await expect(createEntry(adminA, { tenant: tenantA, name: 'Foreign zone', level: 'group', resources: [resourceB] })).rejects.toThrow()
    await expect(createEntry(adminA, { tenant: tenantA, name: 'Foreign parent', level: 'service', parent: b.id })).rejects.toThrow()
    await expect(createEntry(staffA, { tenant: tenantA, name: 'Staff group', level: 'group' })).rejects.toThrow()
    const entryA = await createEntry(adminA, {
      tenant: tenantA, name: 'Послуга А', description: 'Опис', level: 'service', parent: a.id,
      durationMinutes: 60, bufferMinutes: 15, price: 90000, bookable: true, active: true,
    })
    const entryB = await createEntry(adminB, {
      tenant: tenantB, name: 'Послуга Б', level: 'service', parent: b.id,
      durationMinutes: 30, price: 45000, bookable: true, active: true,
    })
    const subservice = await createEntry(adminA, {
      tenant: tenantA, name: 'Варіант А', level: 'subservice', parent: entryA.id,
      durationMinutes: 30, price: 40000, bookable: true, active: true,
    })
    await payload.update({
      collection: 'services', id: entryA.id, locale: 'en', req: adminA, overrideAccess: false,
      data: { name: 'Service A', description: 'Description' },
    })
    const unlisted = await createEntry(adminA, {
      tenant: tenantA, name: 'Unlisted', parent: a.id, level: 'service',
      durationMinutes: 30, bookable: true, active: true,
    })
    await expect(createEntry(adminA, {
      tenant: tenantA, name: 'Not whole slots', parent: a.id, level: 'service',
      durationMinutes: 45, bookable: true, active: true,
    })).rejects.toThrow(/durationMinutes|Duration|Тривалість/)
    const blockA: ServiceCatalogBlock = {
      blockType: 'serviceCatalog',
      groups: [
        { name: 'Extras' },
        { name: 'Workshop', service: a.id, services: [
          { service: entryA.id, price: 850, subservices: [{ service: subservice.id }] },
        ] },
      ],
    }
    const blockB: ServiceCatalogBlock = {
      blockType: 'serviceCatalog',
      groups: [{ name: 'Workshop B', services: [{ service: entryB.id, price: 450 }] }],
    }
    const pageA = await payload.create({
      collection: 'pages', locale: 'uk', req: adminA, overrideAccess: false, draft: false,
      data: { tenant: tenantA, title: 'Каталог А', slug: 'catalog', hero: { type: 'none' }, layout: [blockA], _status: 'published' },
    })
    await payload.update({
      collection: 'pages', id: pageA.id, locale: 'en', req: adminA, overrideAccess: false, draft: false,
      data: { title: 'Catalog A', layout: [blockA], _status: 'published' },
    })
    await payload.create({
      collection: 'pages', locale: 'uk', req: adminB, overrideAccess: false, draft: false,
      data: { tenant: tenantB, title: 'Catalog B', slug: 'catalog', hero: { type: 'none' }, layout: [blockB], _status: 'published' },
    })
    await expect(payload.update({
      collection: 'pages', id: pageA.id, locale: 'en', req: adminA, overrideAccess: false,
      data: { layout: [blockB] },
    })).rejects.toThrow()
    await payload.update({
      collection: 'pages', id: pageA.id, locale: 'en', req: adminA, overrideAccess: false, draft: true,
      data: { layout: [{ ...blockA, groups: [{ name: 'Draft', services: [{ service: entryA.id, price: 1 }] }] }], _status: 'draft' },
    })
    const catalog = await getPublicCatalog(payload, tenantA, 'en', blockA)
    expect(catalog.map(({ name }) => name)).toEqual(['Extras', 'Workshop', 'Service A', 'Варіант А'])
    expect(catalog).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: entryA.id, name: 'Service A', resources: [{ id: resourceA, name: 'Zone A', description: null }] }),
      expect.objectContaining({ id: subservice.id, parent: entryA.id, bookable: true }),
    ]))
    expect(catalog.map(({ id }) => id)).not.toContain(entryB.id)
    await expect(payload.findByID({ collection: 'services', id: entryB.id, req: adminA, overrideAccess: false })).rejects.toThrow()

    const request = (slug: string, url: string, body?: unknown) => createLocalReq({
      req: { headers: new Headers({ host: `${slug}.booking-test.local` }), url, json: async () => body },
    }, payload)
    const slugA = `a-${suffix}`
    const slugB = `b-${suffix}`
    const slots = async (slug: string, resource: number, service: number, language: string, date: string) =>
      availableSlotsEndpoint.handler(await request(slug, `http://localhost/api/booking/available-slots?resource=${resource}&service=${service}&language=${language}&date=${date}`))
    const book = async (slug: string, resource: number, service: number, startTime: string, language = 'en', catalog?: string) =>
      createBookingEndpoint.handler(await request(slug, 'http://localhost/api/booking', {
        resource, service, startTime, language, catalog, endTime: '2030-01-10T19:01:00Z',
        serviceSnapshot: { price: 1 }, customer: { email, phone: '+380000000000' },
      }))
    const day = '2030-01-10'
    const start = `${day}T19:00:00.000Z`
    const next = `${day}T19:30:00.000Z`
    const english = await (await slots(slugA, resourceA, entryA.id, 'en', day)).json()
    expect(english).toEqual(await (await slots(slugA, resourceA, entryA.id, 'uk', day)).json())
    expect(english.slots).toContainEqual({ start, end: `${day}T20:00:00.000Z` })
    // 23:00 tenant-local would finish after the 23:30 closing time.
    expect(english.slots.map((slot: { start: string }) => slot.start)).not.toContain(`${day}T21:00:00.000Z`)
    expect((await slots(slugA, resourceA, entryB.id, 'uk', day)).status).toBe(404)
    expect((await slots(slugA, resourceA, unlisted.id, 'uk', day)).status).toBe(404)
    expect((await book(slugA, resourceB, entryA.id, start)).status).toBe(404)

    const first = await book(slugA, resourceA, entryA.id, start)
    expect(first.status).toBe(201)
    const { booking } = await first.json()
    expect(booking).toMatchObject({
      endTime: `${day}T20:00:00.000Z`, occupiedUntil: `${day}T20:15:00.000Z`,
      serviceSnapshot: { serviceId: entryA.id, name: 'Service A', price: 85000, currency: 'UAH', durationMinutes: 60, bufferMinutes: 15 },
    })
    expect((await book(slugA, resourceA, subservice.id, next)).status).toBe(409)
    expect((await book(slugB, resourceB, entryB.id, start, 'uk')).status).toBe(201)

    const results = await Promise.all([
      book(slugA, resourceA, entryA.id, '2030-01-11T19:00:00Z'),
      book(slugA, resourceA, entryA.id, '2030-01-11T19:30:00Z'),
    ])
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409])
    await expect(payload.create({
      collection: 'bookings',
      data: { tenant: tenantA, resource: resourceA, customer: customerA, startTime: next,
        endTime: `${day}T20:00:00.000Z`, status: 'pending', createdBy: 'customer' },
    })).rejects.toThrow()
    await payload.update({ collection: 'services', id: entryA.id, locale: 'en', data: { name: 'Renamed', price: 10000, durationMinutes: 30 } })
    const sendEmail = vi.spyOn(payload, 'sendEmail').mockResolvedValue(undefined)
    try {
      await payload.update({
        collection: 'bookings', id: booking.id, data: { status: 'cancelled', serviceSnapshot: { price: 1, bufferMinutes: 0 } },
      })
      expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({
        to: email,
        subject: expect.stringContaining('Ваш запис скасовано'),
        text: expect.stringContaining('Послуга: Service A'),
      }))
    } finally {
      sendEmail.mockRestore()
    }
    const historical = await payload.findByID({ collection: 'bookings', id: booking.id, depth: 0 })
    expect(historical.serviceSnapshot).toEqual(booking.serviceSnapshot)
    const withoutPrice = await book(slugA, resourceA, subservice.id, start)
    expect(withoutPrice.status).toBe(201)
    expect((await withoutPrice.json()).booking.serviceSnapshot).toMatchObject({ serviceId: subservice.id, price: null })

    const { docs: [schedule] } = await payload.find({ collection: 'schedules', where: { resource: { equals: resourceA } } })
    await payload.update({ collection: 'schedules', id: schedule.id, data: {
      exceptions: [{ type: 'blocked', date: '2030-01-12T00:00:00.000Z' }],
    } })
    expect(await (await slots(slugA, resourceA, entryA.id, 'uk', '2030-01-12')).json()).toEqual({ slots: [], units: [] })
    const nearest = await (await slots(slugA, resourceA, entryA.id, 'uk', '2030-01-12&nearest=1')).json()
    expect(nearest.date).toBe('2030-01-13')
    expect(nearest.slots).toEqual((await (await slots(slugA, resourceA, entryA.id, 'uk', '2030-01-13')).json()).slots)

    // The schedule gap spaces service times, not only the generic ones.
    await payload.update({ collection: 'schedules', id: schedule.id, data: { bufferBetweenSlots: 10 } })
    const spaced = (await (await slots(slugA, resourceA, entryA.id, 'uk', '2030-01-14')).json()).slots as { start: string }[]
    expect(Date.parse(spaced[1].start) - Date.parse(spaced[0].start)).toBe(40 * 60_000)
    await payload.update({ collection: 'schedules', id: schedule.id, data: { bufferBetweenSlots: 0 } })

    // Without a service a visitor may take up to three slots in a row.
    const plain = (body: object) => request(slugA, 'http://localhost/api/booking', {
      resource: resourceA, startTime: '2030-01-15T10:00:00.000Z', language: 'uk',
      customer: { email, phone: '+380000000000' }, ...body,
    }).then((req) => createBookingEndpoint.handler(req))
    expect((await plain({ endTime: '2030-01-15T12:00:00.000Z' })).status).toBe(409)
    expect((await plain({ endTime: '2030-01-15T10:45:00.000Z' })).status).toBe(409)
    const threeSlots = await plain({ endTime: '2030-01-15T11:30:00.000Z' })
    expect(threeSlots.status).toBe(201)
    expect((await threeSlots.json()).booking).toMatchObject({ endTime: '2030-01-15T11:30:00.000Z', status: 'pending' })
    const before = await availableSlotsEndpoint.handler(await request(slugA,
      `http://localhost/api/booking/available-slots?resource=${resourceA}&date=2030-01-15`))
    const early = (await before.json()).slots.find((slot: { start: string }) => slot.start === '2030-01-15T09:30:00.000Z')
    expect(early.ends).toEqual(['2030-01-15T10:00:00.000Z'])

    const withoutPhone = await createBookingEndpoint.handler(await request(slugA, 'http://localhost/api/booking', {
      resource: resourceA, service: entryA.id, startTime: '2030-01-13T19:00:00.000Z', language: 'en', customer: { email },
    }))
    expect(withoutPhone.status).toBe(400)

    const otherPage = await payload.create({
      collection: 'pages', locale: 'en', req: adminA, overrideAccess: false, draft: false,
      data: {
        tenant: tenantA, title: 'Workshop menu', slug: 'workshop-menu', hero: { type: 'none' }, _status: 'published',
        layout: [{ blockType: 'serviceCatalog', groups: [
          { name: 'Workshop', services: [{ service: unlisted.id }, { service: entryA.id, price: 275 }] },
          { name: 'Extras' },
        ] }],
      },
    })
    const otherBlock = otherPage.layout[0] as ServiceCatalogBlock
    expect(otherBlock.groups?.map(({ name }) => name)).toEqual(['Workshop', 'Extras'])
    expect(otherBlock.groups?.[0].services?.map(({ price }) => price)).toEqual([null, 275])
    expect(otherBlock.id).toBeTruthy()
    const otherStart = '2030-01-13T19:00:00.000Z'
    expect((await book(slugA, resourceA, entryA.id, otherStart)).status).toBe(404)
    const otherBooking = await book(slugA, resourceA, entryA.id, otherStart, 'en', otherBlock.id ?? undefined)
    expect(otherBooking.status).toBe(201)
    expect((await otherBooking.json()).booking.serviceSnapshot).toMatchObject({ serviceId: entryA.id, price: 27500 })
  }, 60_000)

  it('applies each tenant expiry setting without expiring future bookings', async () => {
    const settingsA = await payload.find({ collection: 'booking-settings', where: { tenant: { equals: tenantA } }, depth: 0 })
    const settingsForB = await payload.find({ collection: 'booking-settings', where: { tenant: { equals: tenantB } }, depth: 0 })
    expect(settingsA.docs).toHaveLength(1)
    expect(settingsForB.docs).toHaveLength(1)
    await expect(payload.create({ collection: 'booking-settings', data: { tenant: tenantA } })).rejects.toThrow()
    await payload.update({ collection: 'booking-settings', id: settingsA.docs[0].id, data: { pendingExpiration: { enabled: true } } })
    const settingsB = await payload.update({ collection: 'booking-settings', id: settingsForB.docs[0].id, data: { pendingExpiration: { enabled: false } } })
    const expiredAt = new Date(Date.now() - 60_000).toISOString()
    const future = new Date(Date.now() + 60_000).toISOString()
    const makePending = (tenant: number, resource: number, customer: number, day: string, expiresAt: string) =>
      payload.create({ collection: 'bookings', data: {
        tenant, resource, customer, startTime: `${day}T10:00:00.000Z`, endTime: `${day}T10:30:00.000Z`,
        status: 'pending', createdBy: 'customer', expiresAt,
      } })
    const dueA = await makePending(tenantA, resourceA, customerA, '2030-01-03', expiredAt)
    const dueB = await makePending(tenantB, resourceB, customerB, '2030-01-03', expiredAt)
    const laterB = await makePending(tenantB, resourceB, customerB, '2030-01-04', future)
    const handler = expirePendingBookingsTask.handler
    if (typeof handler !== 'function') throw new Error('Expected an inline expiry handler')
    // The job covers every tenant, so it would also expire the bookings of the expiry suite.
    const unlock = await lockTestDatabase(payload, 'expiry-specs')
    onTestFinished(unlock)
    await handler({ req: await createLocalReq({}, payload) } as Parameters<typeof handler>[0])
    expect((await payload.findByID({ collection: 'bookings', id: dueA.id })).status).toBe('expired')
    expect((await payload.findByID({ collection: 'bookings', id: dueB.id })).status).toBe('pending')
    expect((await payload.findByID({ collection: 'bookings', id: laterB.id })).status).toBe('pending')
    await payload.update({ collection: 'booking-settings', id: settingsB.id, data: { pendingExpiration: { enabled: true } } })
    await handler({ req: await createLocalReq({}, payload) } as Parameters<typeof handler>[0])
    expect((await payload.findByID({ collection: 'bookings', id: dueB.id })).status).toBe('expired')
  }, 60_000)

  it('renders only the selected tenant bookings in the dashboard widget', async () => {
    adminA.headers.set('host', '127.0.0.1:3100')
    adminB.headers.set('host', '127.0.0.1:3100')
    const a = renderToStaticMarkup(await BookingListWidget({ req: adminA } as Parameters<typeof BookingListWidget>[0]))
    const b = renderToStaticMarkup(await BookingListWidget({ req: adminB } as Parameters<typeof BookingListWidget>[0]))
    expect(a).toContain('Customer A')
    expect(a).not.toContain('Customer B')
    expect(b).toContain('Customer B')
    expect(b).not.toContain('Customer A')
  })
})

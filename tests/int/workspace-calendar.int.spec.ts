// @vitest-environment node
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { configureTestEnvironment } from '../helpers/testEnvironment'
import { createBookingEndpoint } from '@/booking/endpoints/createBooking'
import { handleWorkspaceRequest } from '@/booking/workspace/server'
import type { Tenant, User } from '@/payload-types'

let payload: Payload
let a: Tenant
let b: Tenant
let user: User
let resourceA: number
let resourceB: number
let customerA: number
let customerB: number
let bookingA: number
let bookingB: number
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

// Fixtures are confined to BOOKING_TEST_DATABASE_URL, validated by configureTestEnvironment.
describe('staff workspace tenant isolation', () => {
  beforeAll(async () => {
    configureTestEnvironment()
    process.env.BOOKING_BASE_DOMAIN = 'booking-test.local'
    const { default: config } = await import('@/payload.config')
    payload = await getPayload({ config: await config })
    a = await payload.create({ collection: 'tenants', data: { name: 'Workspace A', slug: `wa-${suffix}`, status: 'active', tier: 'free', maxResources: 2 } })
    b = await payload.create({ collection: 'tenants', data: { name: 'Workspace B', slug: `wb-${suffix}`, status: 'active', tier: 'free', maxResources: 2 } })
    // The first user in an empty database becomes a super-admin without memberships.
    await payload.create({ collection: 'users', data: { email: `bootstrap-${suffix}@example.com`, password: 'test-password', roles: ['super-admin'] } })
    user = await payload.create({ collection: 'users', data: { email: `workspace-${suffix}@example.com`, password: 'test-password', roles: [], tenants: [{ tenant: a.id, roles: ['staff'] }, { tenant: b.id, roles: ['staff'] }] } })
    resourceA = (await payload.create({ collection: 'resources', data: { tenant: a.id, name: 'Workspace resource A' } })).id
    resourceB = (await payload.create({ collection: 'resources', data: { tenant: b.id, name: 'Workspace resource B' } })).id
    customerA = (await payload.create({ collection: 'customers', data: { tenant: a.id, name: 'Workspace customer A', email: `same-${suffix}@example.com` } })).id
    customerB = (await payload.create({ collection: 'customers', data: { tenant: b.id, name: 'Workspace customer B', email: `same-${suffix}@example.com` } })).id
    const weeklyHours = ['1', '2', '3', '4', '5', '6', '7'].map((day) => ({ day: day as '1' | '2' | '3' | '4' | '5' | '6' | '7', startTime: '00:00', endTime: '23:30' }))
    for (const [tenant, resource] of [[a.id, resourceA], [b.id, resourceB]]) await payload.create({ collection: 'schedules', data: { tenant, resource, slotDuration: 30, weeklyHours } })
    const booking = async (tenant: number, resource: number, customer: number) => payload.create({ collection: 'bookings', data: { tenant, resource, customer, startTime: '2030-01-01T10:00:00.000Z', endTime: '2030-01-01T10:30:00.000Z', status: 'confirmed', createdBy: 'admin' } })
    bookingA = (await booking(a.id, resourceA, customerA)).id
    bookingB = (await booking(b.id, resourceB, customerB)).id
  }, 60_000)

  afterAll(async () => {
    if (!payload) return
    for (const collection of ['bookings', 'services', 'schedules', 'customers', 'resources', 'booking-settings', 'access-codes'] as const) {
      await payload.delete({ collection, where: { tenant: { in: [a?.id, b?.id].filter(Boolean) } } })
    }
    await payload.delete({ collection: 'users', where: { email: { in: [`workspace-${suffix}@example.com`, `bootstrap-${suffix}@example.com`] } } })
    await payload.delete({ collection: 'tenants', where: { id: { in: [a?.id, b?.id].filter(Boolean) } } })
    await payload.db.destroy?.()
  }, 60_000)

  async function call(tenant: Tenant, query: string, body?: Record<string, unknown>, authenticated = true) {
    // Deliberately select B in Payload's cookie while requesting A: membership in B
    // must not grant access to B records in A's workspace.
    const req = await createLocalReq({ user: authenticated ? { ...user, collection: 'users' } : undefined, req: { headers: new Headers({ cookie: `payload-tenant=${b.id}` }) } }, payload)
    const request = new Request(`http://localhost/api/workspace/${tenant.slug}?${query}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined)
    return handleWorkspaceRequest(req as PayloadRequest, tenant, 'uk', request)
  }

  it('issues and revokes a Google-backed workspace session for an invited user', async () => {
    const { authenticateWorkspace, createGoogleSession, issueWorkspaceCookie, revokeWorkspaceSession } = await import('@/booking/workspace/session')
    await expect(createGoogleSession(payload, user.id, 'changed@example.com')).rejects.toThrow()
    const session = await createGoogleSession(payload, user.id, user.email)
    const token = await issueWorkspaceCookie(payload, user.id, session.sessionId, session.expires)
    const headers = new Headers({ host: '127.0.0.1:3100' })
    const authenticated = await authenticateWorkspace(headers, token)
    expect(authenticated?.userId).toBe(user.id)
    expect(await authenticateWorkspace(new Headers({ host: 'foreign.example.com' }), token)).toBeNull()
    await revokeWorkspaceSession(authenticated!.req, user.id, session.sessionId)
    expect(await authenticateWorkspace(headers, token)).toBeNull()
  })

  it('keeps a session on the address of the tenant that issued it', async () => {
    const { authenticateWorkspace, createGoogleSession, issueWorkspaceCookie, openTenantWorkspace } = await import('@/booking/workspace/session')
    const session = await createGoogleSession(payload, user.id, user.email)
    const tokenA = await issueWorkspaceCookie(payload, user.id, session.sessionId, session.expires, a.id)
    const platformToken = await issueWorkspaceCookie(payload, user.id, session.sessionId, session.expires)
    const platform = new Headers({ host: '127.0.0.1:3100' })
    const siteA = new Headers({ host: `${a.slug}.booking-test.local` })
    const siteB = new Headers({ host: `${b.slug}.booking-test.local` })
    expect((await openTenantWorkspace(siteA, a.slug, tokenA))?.tenant.id).toBe(a.id)
    // The user belongs to both organizations, so only the session binding can refuse these.
    expect(await authenticateWorkspace(siteB, tokenA)).toBeNull()
    expect(await authenticateWorkspace(platform, tokenA)).toBeNull()
    expect(await authenticateWorkspace(siteA, platformToken)).toBeNull()
  })

  it('isolates calendar, details, resource filters and search for both organizations', async () => {
    for (const [tenant, ownResource, otherResource, ownBooking, otherBooking, ownCustomer, otherCustomer] of [[a, resourceA, resourceB, bookingA, bookingB, customerA, customerB], [b, resourceB, resourceA, bookingB, bookingA, customerB, customerA]] as const) {
      const response = await call(tenant, 'action=calendar&from=2030-01-01&to=2030-01-02')
      expect(response.status).toBe(200)
      const calendar = await response.json()
      expect(calendar.resources.map((item: { id: number }) => item.id)).toContain(ownResource)
      expect(calendar.resources.map((item: { id: number }) => item.id)).not.toContain(otherResource)
      expect(calendar.bookings.map((item: { id: number }) => item.id)).toContain(ownBooking)
      expect(calendar.bookings.map((item: { id: number }) => item.id)).not.toContain(otherBooking)
      expect((await call(tenant, `action=details&id=${ownBooking}`)).status).toBe(200)
      expect((await call(tenant, `action=details&id=${otherBooking}`)).status).toBeGreaterThanOrEqual(400)
      expect((await call(tenant, `action=calendar&from=2030-01-01&to=2030-01-02&resource=${otherResource}`)).status).toBeGreaterThanOrEqual(400)
      const search = await call(tenant, '', { action: 'search', query: `same-${suffix}` })
      expect(search.status).toBe(200)
      const { customers } = await search.json()
      expect(customers.map((item: { id: number }) => item.id)).toContain(ownCustomer)
      expect(customers.map((item: { id: number }) => item.id)).not.toContain(otherCustomer)
    }
    expect((await call(a, 'action=calendar&from=2030-01-01&to=2030-01-02', undefined, false)).status).toBe(401)
  })

  it('rejects foreign IDs for create, move and status while allowing own operations', async () => {
    const details = await (await call(a, `action=details&id=${bookingA}`)).json()
    const updatedAt = details.booking.updatedAt
    expect((await call(a, '', { action: 'create', resource: resourceB, customerId: customerA, startTime: '2030-01-02T10:00:00.000Z' })).status).toBeGreaterThanOrEqual(400)
    expect((await call(a, '', { action: 'create', resource: resourceA, customerId: customerB, startTime: '2030-01-02T10:00:00.000Z' })).status).toBeGreaterThanOrEqual(400)
    expect((await call(a, '', { action: 'move', id: bookingB, resource: resourceA, startTime: '2030-01-02T10:00:00.000Z', updatedAt })).status).toBeGreaterThanOrEqual(400)
    expect((await call(a, '', { action: 'move', id: bookingA, resource: resourceB, startTime: '2030-01-02T10:00:00.000Z', updatedAt })).status).toBeGreaterThanOrEqual(400)
    expect((await call(a, '', { action: 'status', id: bookingB, status: 'cancelled', updatedAt })).status).toBeGreaterThanOrEqual(400)
    const moved = await call(a, '', { action: 'move', id: bookingA, resource: resourceA, startTime: '2030-01-02T10:00:00.000Z', updatedAt })
    expect(moved.status).toBe(200)
    const movedBooking = (await moved.json()).booking
    expect(movedBooking.startTime).toBe('2030-01-02T10:00:00.000Z')
    expect((await call(a, '', { action: 'status', id: bookingA, status: 'cancelled', updatedAt: movedBooking.updatedAt })).status).toBe(200)
    expect((await call(a, '', { action: 'create', resource: resourceA, customerId: customerA, startTime: '2030-01-02T11:00:00.000Z' })).status).toBe(201)
  })

  it('shows a public pending booking in its own workspace', async () => {
    const req = await createLocalReq({ req: { headers: new Headers({ host: `${a.slug}.booking-test.local` }), json: async () => ({ resource: resourceA, startTime: '2030-01-03T10:00:00.000Z', customer: { email: `public-${suffix}@example.com`, phone: '+380000000000', name: 'Public customer' } }) } }, payload)
    const created = await createBookingEndpoint.handler(req)
    expect(created.status).toBe(201)
    const calendar = await (await call(a, 'action=calendar&from=2030-01-03&to=2030-01-04')).json()
    expect(calendar.bookings).toEqual(expect.arrayContaining([expect.objectContaining({ customerName: 'Public customer', status: 'pending' })]))
  })
})

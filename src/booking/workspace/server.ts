import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { APIError, type PayloadRequest } from 'payload'
import { getRelationshipID, getTenantIDs, isSuperAdmin, requireTransaction } from '@/access/tenantAccess'
import type { Booking, Customer, Tenant } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'
import { resolveBookingAvailability } from '../availability'
import { getCatalogResources, loadCatalog } from '../catalog'
import { bookingFailure, createBooking } from '../endpoints/createBooking'
import { withBookingTenantTransaction } from '../requestTenant'
import { civilClock, parseCivilDate } from '../utils/civilTime'
import { getCivilWorkingWindows } from '../utils/generateAvailableSlots'
import { disconnectStaffTelegram, staffTelegramStatus, staffTelegramURL } from '@/telegram/links'

const activeStatuses = ['pending', 'confirmed']
const customerFields = { name: true, email: true, phone: true } as const
const access = (req: PayloadRequest) => ({ req, overrideAccess: false, depth: 0 as const })
const tenantScope = (tenant: Tenant) => ({ tenant: { equals: tenant.id } })
const getTimeZone = (tenant: Tenant) => tenant.timeZone ?? 'Europe/Kyiv'

function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

function fail(error: string, status: number): never {
  throw new APIError(error, status, undefined, true)
}

function readID(value: unknown, field: string) {
  const id = typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value)) ? Number(value) : NaN
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) fail(`invalid ${field}`, 400)
  return id
}

function readDate(value: string | null) {
  const date = value && parseCivilDate(value)
  if (!date) fail('invalid date', 400)
  return date
}

function readStart(value: unknown) {
  if (typeof value !== 'string' || !/T\d\d:\d\d.*(?:Z|[+-]\d\d:\d\d)$/.test(value)) {
    fail('invalid startTime', 400)
  }
  const date = new Date(value)
  if (!Number.isFinite(+date)) fail('invalid startTime', 400)
  return date
}

function textField(value: unknown, max: number) {
  if (typeof value !== 'string') return undefined
  const valueTrimmed = value.trim()
  if (valueTrimmed.length > max) fail('field is too long', 400)
  return valueTrimmed || undefined
}

const relationIDs = (items?: unknown[] | null) => (items ?? []).flatMap((item) => getRelationshipID(item) ?? [])

function contact(customer: Pick<Customer, 'id' | 'name' | 'email' | 'phone'>) {
  return { id: customer.id, name: customer.name ?? null, email: customer.email, phone: customer.phone ?? null }
}

function bookingSummary(
  booking: Pick<Booking, 'id' | 'resource' | 'startTime' | 'endTime' | 'occupiedUntil' | 'status' | 'serviceSnapshot' | 'updatedAt' | 'employees'>,
  customer?: Pick<Customer, 'name'>,
) {
  const { id, startTime, endTime, occupiedUntil, status, serviceSnapshot, updatedAt } = booking
  return {
    id, resource: getRelationshipID(booking.resource), startTime, endTime,
    occupiedUntil: occupiedUntil ?? endTime, status, serviceSnapshot, updatedAt,
    customerName: customer?.name ?? null,
    employees: relationIDs(booking.employees),
  }
}

async function bookingDetails(req: PayloadRequest, tenant: Tenant, booking: Booking) {
  const { docs: [customer] } = await req.payload.find({
    ...access(req), collection: 'customers', limit: 1, select: customerFields,
    where: { ...tenantScope(tenant), id: { equals: getRelationshipID(booking.customer) } },
  })
  return { ...bookingSummary(booking, customer), customer: customer ? contact(customer) : null }
}

async function findBooking(req: PayloadRequest, tenant: Tenant, id: number) {
  const { docs: [booking] } = await req.payload.find({
    ...access(req), collection: 'bookings', limit: 1,
    where: { ...tenantScope(tenant), id: { equals: id } },
  })
  if (!booking) fail('booking not found', 404)
  return booking
}

async function readCalendar(req: PayloadRequest, tenant: Tenant, language: TenantLanguage, params: URLSearchParams) {
  const from = readDate(params.get('from'))
  const to = readDate(params.get('to'))
  const dayLength = 86_400_000
  const dayCount = (+to - +from) / dayLength
  if (dayCount < 1 || dayCount > 7) fail('calendar range must be one to seven days', 400)
  const resource = params.has('resource') ? readID(params.get('resource'), 'resource') : undefined
  const timeZone = getTimeZone(tenant)
  const dateClocks = Array.from({ length: dayCount + 1 }, (_, index) => {
    const date = new Date(+from + index * dayLength)
    return { date, clock: civilClock(date, timeZone) }
  })
  const dayStarts = dateClocks.map(({ clock }) => clock.boundary(0) ?? fail('invalid calendar boundary', 400))
  const days = dateClocks.slice(0, -1).map(({ date }, index) => ({
    date: date.toISOString().slice(0, 10), start: dayStarts[index], end: dayStarts[index + 1],
  }))
  const scope = tenantScope(tenant)
  const [resourcesResult, bookingsResult, catalog] = await Promise.all([
    req.payload.find({
      ...access(req), collection: 'resources', pagination: false,
      select: { name: true, active: true }, where: scope, sort: ['name', 'id'],
    }),
    req.payload.find({
      ...access(req), collection: 'bookings', pagination: false,
      select: {
        resource: true, customer: true, startTime: true, endTime: true,
        occupiedUntil: true, status: true, serviceSnapshot: true, updatedAt: true, employees: true,
      },
      where: {
        ...scope,
        ...(resource && { resource: { equals: resource } }),
        startTime: { less_than: dayStarts[dayCount].toISOString() },
        or: [
          { endTime: { greater_than: dayStarts[0].toISOString() } },
          { occupiedUntil: { greater_than: dayStarts[0].toISOString() } },
        ],
      },
      sort: ['startTime', 'id'],
    }),
    loadCatalog(req.payload, tenant.id, language, req, false),
  ])
  if (resource && !resourcesResult.docs.some(({ id }) => id === resource)) fail('resource not found', 404)
  const historicalResources = new Set(bookingsResult.docs.map((item) => getRelationshipID(item.resource)))
  const resources = resourcesResult.docs.filter(({ id, active }) =>
    active || historicalResources.has(id) || id === resource,
  ).map(({ id, name, active }) => ({ id, name, active: active === true }))
  const activeResourceIDs = resources.filter(({ active }) => active).map(({ id }) => id)
  const visibleBookings = bookingsResult.docs.filter((item) => resources.some(({ id }) => getRelationshipID(item.resource) === id))
  const customerIDs = [...new Set(visibleBookings.map((item) => getRelationshipID(item.customer)))]
    .filter((id) => id !== undefined)
  const [schedules, customers] = await Promise.all([
    activeResourceIDs.length ? req.payload.find({
      ...access(req), collection: 'schedules', pagination: false,
      where: { ...scope, resource: { in: activeResourceIDs } },
    }).then(({ docs }) => docs) : [],
    customerIDs.length ? req.payload.find({
      ...access(req), collection: 'customers', pagination: false, select: { name: true },
      where: { ...scope, id: { in: customerIDs } },
    }).then(({ docs }) => docs) : [],
  ])
  const customersByID = new Map(customers.map((item) => [item.id, item]))
  const bookings = visibleBookings.map((item) => bookingSummary(item, customersByID.get(getRelationshipID(item.customer) ?? 0)))
  const { docs: employees } = await req.payload.find({
    ...access(req), collection: 'employees', pagination: false, sort: ['name', 'id'],
    select: { name: true, active: true, resources: true }, where: scope,
  })
  const windows = schedules.flatMap((schedule) => dateClocks.slice(0, -1).flatMap(({ date, clock }, index) =>
    getCivilWorkingWindows(schedule, date, clock).map(({ start, end }) => ({
      resource: getRelationshipID(schedule.resource), date: days[index].date, start, end,
    })),
  ))
  const services = [...catalog.values()].flatMap((service) => {
    const { id, name, durationMinutes, price, bookable } = service
    const eligible = getCatalogResources(service, catalog)?.filter((id) => activeResourceIDs.includes(id))
    return bookable && durationMinutes && eligible?.length
      ? [{ id, name, durationMinutes, price: price ?? null, resources: eligible }] : []
  })
  return reply({
    timeZone, currency: tenant.currency ?? 'UAH', days, resources, services, windows, bookings,
    employees: employees.map(({ id, name, active, resources }) => ({ id, name, active: active === true, resources: relationIDs(resources) })),
  })
}

function checkMovable(booking: Booking) {
  if (!activeStatuses.includes(booking.status)) fail('booking cannot be moved', 409)
}

async function slotsFor(req: PayloadRequest, tenant: Tenant, language: TenantLanguage, {
  resourceId, selection, serviceId, moving,
}: { resourceId: number; selection: string | Date; serviceId?: number; moving?: Booking }) {
  if (moving) checkMovable(moving)
  const result = await resolveBookingAvailability({
    req, tenantId: tenant.id, staff: true, resourceId, selection, language, organization: tenant, moving,
    serviceId: moving ? moving.serviceSnapshot?.serviceId ?? undefined : serviceId,
  })
  if ('error' in result && result.error) fail(result.error, result.status)
  return result.slots ?? []
}

async function searchCustomers(req: PayloadRequest, tenant: Tenant, value: unknown) {
  const query = textField(value, 120)
  if (!query || query.length < 2) return reply({ customers: [] })
  const pattern = `%${query.replace(/[\\%_]/g, '\\$&')}%`
  const phone = /^[+\d()\s.-]+$/.test(query) ? query.replace(/\D/g, '') : ''
  const { drizzle } = req.payload.db as unknown as PostgresAdapter
  // Find formatted legacy numbers by digits, then apply Payload access and the response projection.
  const { rows } = await drizzle.execute(sql`
    SELECT id FROM customers
    WHERE tenant_id = ${tenant.id} AND (
      email ILIKE ${pattern} OR name ILIKE ${pattern}
      ${phone.length >= 3 ? sql`OR regexp_replace(phone, '[^0-9]', '', 'g') LIKE ${`%${phone}%`}` : sql``}
    )
    ORDER BY name ASC NULLS LAST, email ASC, id ASC
    LIMIT 12
  `)
  if (!rows.length) return reply({ customers: [] })
  const { docs } = await req.payload.find({
    ...access(req), collection: 'customers', pagination: false, select: customerFields,
    where: { ...tenantScope(tenant), id: { in: rows.map(({ id }) => id) } },
    sort: ['name', 'email', 'id'],
  })
  return reply({ customers: docs.map(contact) })
}

async function updateBooking(
  req: PayloadRequest, tenant: Tenant, language: TenantLanguage, body: Record<string, unknown>,
) {
  const id = readID(body.id, 'booking')
  if (typeof body.updatedAt !== 'string' || !body.updatedAt) fail('updatedAt is required', 400)
  const booking = await withBookingTenantTransaction(req.payload, tenant.id, async (req) => {
    const transaction = await requireTransaction(req)
    const { rows } = await transaction.execute(sql`
      SELECT id FROM bookings WHERE id = ${id} AND tenant_id = ${tenant.id} FOR UPDATE
    `)
    if (!rows.length) fail('booking not found', 404)
    const original = await findBooking(req, tenant, id)
    if (original.updatedAt !== body.updatedAt) fail('booking changed', 409)
    let data: Partial<Booking>
    if (body.action === 'status') {
      const { status } = body
      if (
        !(status === 'confirmed' && original.status === 'pending') &&
        !(status === 'cancelled' && activeStatuses.includes(original.status))
      ) fail('invalid status transition', 409)
      data = { status: status as 'confirmed' | 'cancelled' }
    } else if (body.action === 'employees') {
      if (!activeStatuses.includes(original.status)) fail('booking cannot be changed', 409)
      if (!Array.isArray(body.employees) || body.employees.length > 50) fail('invalid employees', 400)
      data = { employees: body.employees.map((employee) => readID(employee, 'employee')) }
    } else {
      const resourceId = readID(body.resource, 'resource')
      const selection = readStart(body.startTime)
      const slots = await slotsFor(req, tenant, language, { resourceId, selection, moving: original })
      const slot = slots.find(({ start }) => +start === +selection)
      if (!slot) fail('slot unavailable', 409)
      data = { resource: resourceId, startTime: slot.start.toISOString(), endTime: slot.end.toISOString() }
    }
    const updated = await req.payload.update({ ...access(req), collection: 'bookings', id, data })
    return bookingDetails(req, tenant, updated)
  }, req)
  return reply({ booking })
}

export async function handleWorkspaceRequest(
  req: PayloadRequest, tenant: Tenant, language: TenantLanguage, request: Request,
): Promise<Response> {
  if (!req.user) return reply({ error: 'authentication required' }, 401)
  if (tenant.status !== 'active' || (!isSuperAdmin(req.user) && !getTenantIDs(req.user).includes(tenant.id))) {
    return reply({ error: 'tenant not found' }, 404)
  }
  try {
    if (request.method === 'GET') {
      const params = new URL(request.url).searchParams
      switch (params.get('action') ?? 'calendar') {
        case 'calendar':
          return await readCalendar(req, tenant, language, params)
        case 'details': {
          const item = await findBooking(req, tenant, readID(params.get('id'), 'booking'))
          return reply({ booking: await bookingDetails(req, tenant, item) })
        }
        case 'slots': {
          const selection = params.get('date') ?? ''
          readDate(selection)
          const resourceId = readID(params.get('resource'), 'resource')
          const serviceId = params.has('service') ? readID(params.get('service'), 'service') : undefined
          const moving = params.has('booking')
            ? await findBooking(req, tenant, readID(params.get('booking'), 'booking')) : undefined
          const slots = await slotsFor(req, tenant, language, { resourceId, selection, serviceId, moving })
          return reply({ slots })
        }
        case 'telegram':
          return reply(await staffTelegramStatus(req.payload, tenant.id, Number(req.user.id)))
        default:
          return reply({ error: 'invalid action' }, 400)
      }
    }
    if (request.method !== 'POST') return reply({ error: 'method not allowed' }, 405)
    const body: Record<string, unknown> | null = await request.json().catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body)) fail('invalid request', 400)
    switch (body.action) {
      case 'search':
        return await searchCustomers(req, tenant, body.query)
      case 'telegram-connect':
        return reply({ url: await staffTelegramURL(req.payload, tenant.id, Number(req.user.id), language) })
      case 'telegram-disconnect':
        await disconnectStaffTelegram(req.payload, tenant.id, Number(req.user.id))
        return reply(await staffTelegramStatus(req.payload, tenant.id, Number(req.user.id)))
      case 'move':
      case 'status':
      case 'employees':
        return await updateBooking(req, tenant, language, body)
      case 'create': {
        const resourceId = readID(body.resource, 'resource')
        const startTime = readStart(body.startTime)
        const serviceId = body.service === undefined ? undefined : readID(body.service, 'service')
        const customerId = body.customerId === undefined ? undefined : readID(body.customerId, 'customer')
        const customer = body.customer as Partial<Customer> | undefined
        const email = customerId ? undefined : textField(customer?.email, 254)?.toLowerCase()
        if (!customerId && !email) fail('customer email is required', 400)
        const { booking, customer: createdCustomer } = await createBooking(req, {
          tenantId: tenant.id, staff: true, resourceId, serviceId, startTime, customerId, email, language,
          organization: tenant, name: textField(customer?.name, 200), phone: textField(customer?.phone, 80),
        })
        return reply({ booking: { ...bookingSummary(booking, createdCustomer), customer: contact(createdCustomer) } }, 201)
      }
      default:
        return reply({ error: 'invalid action' }, 400)
    }
  } catch (err) {
    const { error, status } = bookingFailure(req, err)
    return reply({ error }, status)
  }
}

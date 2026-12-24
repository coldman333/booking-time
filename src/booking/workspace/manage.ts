import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { sql, type PostgresAdapter } from '@payloadcms/db-postgres'
import { APIError, type PayloadRequest, type Where } from 'payload'
import sharp from 'sharp'

import { canManageTenant, getRelationshipID, getTenantIDs, isSuperAdmin } from '@/access/tenantAccess'
import type { Booking, Customer, Schedule, Service, Tenant } from '@/payload-types'
import { isPayloadClientError } from '@/utilities/payloadError'

import { currencyScale } from '../money'
import { withBookingTenantTransaction } from '../requestTenant'
import { getCatalogResources } from '../utils/catalogResources'
import { parseCivilDate } from '../utils/civilTime'
import { slotFit } from '../utils/slotFit'
import { loadCatalogSite, sitePrices, updateCatalogSite, type SiteEdit } from './catalogSite'
import type {
  CustomerDetails, CustomersData, EmployeeBooking, EmployeeDetails, LocalText, ResourcesData, ServicesData, StaffData, WorkingHours,
} from './manageTypes'

const maxInteger = 2_147_483_647
const customersPerPage = 50
const employeeBookingsPerPage = 20
const photoSize = 512
/** The browser sends a small square; this only stops anything else. */
const maxPhotoLength = 1_500_000
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
type Body = Record<string, unknown>
type CatalogEntry = Omit<Service, 'name' | 'description'> & {
  name: Partial<LocalText>; description?: Partial<LocalText> | null
}
type Catalog = Map<number, CatalogEntry>

const access = (req: PayloadRequest) => ({ req, overrideAccess: false, depth: 0 as const })
const scope = (tenant: Tenant) => ({ tenant: { equals: tenant.id } })

function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

/** The browser turns the code into a message in the language of the workspace. */
function fail(code: string, status = 400, details?: Record<string, unknown>): never {
  throw new APIError(code, status, details, true)
}

function readID(value: unknown): number {
  const id = typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value)) ? Number(value) : NaN
  if (!Number.isInteger(id) || id < 1 || id > maxInteger) fail('invalid')
  return id
}

function readIDs(value: unknown) {
  if (!Array.isArray(value) || value.length > 500) fail('invalid')
  return [...new Set(value.map(readID))]
}

function readText(value: unknown, max: number) {
  if (value == null) return ''
  if (typeof value !== 'string') fail('invalid')
  const text = value.trim()
  if (text.length > max) fail('too-long')
  return text
}

function readRequired(value: unknown, max = 200) {
  return readText(value, max) || fail('name-required')
}

function readWhole(value: unknown, min: number, max: number, code = 'invalid') {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) fail(code)
  return value
}

const sameIDs = (first: number[], second: number[]) =>
  first.length === second.length && first.every((id) => second.includes(id))
const fullText = (value?: Partial<LocalText> | null): LocalText => ({ uk: value?.uk ?? '', en: value?.en ?? '' })
const ownResources = (entry: CatalogEntry) => (entry.resources ?? []).map(getRelationshipID).filter((id) => id !== undefined)

// ---------- Services

async function loadEntries(req: PayloadRequest, tenant: Tenant): Promise<Catalog> {
  const { docs } = await req.payload.find({
    ...access(req), collection: 'services', locale: 'all', pagination: false, sort: ['sortOrder', 'id'], where: scope(tenant),
  })
  return new Map((docs as unknown as CatalogEntry[]).map((entry) => [entry.id, entry]))
}

async function loadZones(req: PayloadRequest, tenant: Tenant) {
  const [{ docs: resources }, { docs: schedules }] = await Promise.all([
    req.payload.find({
      ...access(req), collection: 'resources', pagination: false, sort: ['name', 'id'], where: scope(tenant),
    }),
    req.payload.find({ ...access(req), collection: 'schedules', pagination: false, where: scope(tenant) }),
  ])
  const byResource = new Map(schedules.map((schedule) => [getRelationshipID(schedule.resource), schedule]))
  return resources.map((resource) => ({ ...resource, schedule: byResource.get(resource.id) }))
}

/** Payload keeps the locale on the shared request, so reads in different locales must not run at the same time. */
async function loadCatalogData(req: PayloadRequest, tenant: Tenant) {
  const entries = await loadEntries(req, tenant)
  return { entries, zones: await loadZones(req, tenant) }
}

/** The price on the site wins over the stored one. */
const shownPrice = (entry: CatalogEntry, prices: Map<number, number | null>, currency: string) => {
  const price = prices.get(entry.id)
  return prices.has(entry.id) ? price == null ? null : Math.round(price * currencyScale(currency)) : entry.price ?? null
}

async function readServices(req: PayloadRequest, tenant: Tenant): Promise<ServicesData> {
  const { entries, zones } = await loadCatalogData(req, tenant)
  const site = await loadCatalogSite(req, tenant.id)
  const prices = sitePrices(site)
  const currency = tenant.currency ?? 'UAH'
  return {
    currency,
    site: site.state,
    zones: zones.map(({ id, name, active, schedule }) => ({
      id, name, active: active === true, slotDuration: schedule?.slotDuration ?? null,
    })),
    services: [...entries.values()].map((entry) => ({
      id: entry.id,
      level: entry.level,
      parent: getRelationshipID(entry.parent) ?? null,
      name: fullText(entry.name),
      description: fullText(entry.description),
      price: shownPrice(entry, prices, currency),
      durationMinutes: entry.durationMinutes ?? null,
      active: entry.active === true,
      bookable: entry.bookable === true,
      placed: prices.has(entry.id),
      zones: getCatalogResources(entry, entries) ?? [],
    })),
  }
}

async function writeTexts(req: PayloadRequest, id: number, name: LocalText, description: LocalText | undefined, previous?: CatalogEntry) {
  // English is optional: without it the site shows the Ukrainian text.
  const hadEnglish = previous?.name.en || previous?.description?.en
  if (!name.en && !description?.en && !hadEnglish) return
  await req.payload.update({
    ...access(req), collection: 'services', id, locale: 'en',
    data: { name: name.en || name.uk, ...(description && { description: description.en || null }) },
  })
}

function nextPosition(entries: Catalog) {
  return Math.min(maxInteger, Math.max(-1, ...[...entries.values()].map(({ sortOrder }) => sortOrder ?? 0)) + 1)
}

async function createGroup(req: PayloadRequest, tenant: Tenant, entries: Catalog, name: LocalText, resources: number[]) {
  const group = await req.payload.create({
    ...access(req), collection: 'services', locale: 'uk',
    data: { tenant: tenant.id, level: 'group', name: name.uk, resources, active: true, bookable: false, sortOrder: nextPosition(entries) },
  })
  await writeTexts(req, group.id, name, undefined)
  const entry: CatalogEntry = { ...group, name, description: null }
  entries.set(group.id, entry)
  return entry
}

/**
 * A service may only use the resources of its category. When it needs more, the category grows, and the other
 * services that inherited the category's list get that old list as their own, so nobody else gains a new provider.
 */
async function widenGroup(req: PayloadRequest, entries: Catalog, group: CatalogEntry, wanted: number[], except?: number) {
  const current = ownResources(group)
  const missing = wanted.filter((id) => !current.includes(id))
  if (!missing.length) return
  const resources = [...current, ...missing]
  if (current.length) {
    for (const entry of entries.values()) {
      if (entry.level !== 'service' || entry.id === except || getRelationshipID(entry.parent) !== group.id || ownResources(entry).length) continue
      await req.payload.update({ ...access(req), collection: 'services', id: entry.id, locale: 'uk', data: { resources: current } })
      entry.resources = current
    }
  }
  await req.payload.update({ ...access(req), collection: 'services', id: group.id, locale: 'uk', data: { resources } })
  group.resources = resources
}

type Zone = Awaited<ReturnType<typeof loadZones>>[number]

function checkDuration(duration: number, providers: number[], zones: Zone[], service?: string) {
  for (const { id, name, schedule } of zones) {
    if (!schedule || !providers.includes(id)) continue
    const fit = slotFit(duration, schedule.slotDuration)
    if (fit?.idle) fail('duration-misfit', 400, { slot: schedule.slotDuration, suggestions: fit.suggestions, zone: name, service })
  }
}

function siteEdit(entries: Catalog, group: CatalogEntry, edit: Omit<SiteEdit, 'group'>): SiteEdit {
  const names = fullText(group.name)
  return {
    ...edit,
    group: {
      id: group.id,
      names: { uk: names.uk || names.en, en: names.en || names.uk },
      members: [...entries.values()].filter((entry) => entry.id !== edit.service?.id && getRelationshipID(entry.parent) === group.id).map(({ id }) => id),
    },
  }
}

async function saveService(req: PayloadRequest, tenant: Tenant, body: Body) {
  const { entries, zones } = await loadCatalogData(req, tenant)
  const site = await loadCatalogSite(req, tenant.id)
  const previous = body.id == null ? undefined : entries.get(readID(body.id)) ?? fail('not-found', 404)
  if (previous?.level === 'group') fail('invalid')
  const nested = previous?.level === 'subservice'

  const name = { uk: readRequired(body.name), en: readText(body.nameEn, 200) }
  const description = { uk: readText(body.description, 2000), en: readText(body.descriptionEn, 2000) }
  const active = body.active === true
  const bookable = body.bookable === true
  const durationMinutes = body.durationMinutes == null ? null : readWhole(body.durationMinutes, 1, 1440, 'duration-required')
  const price = body.price == null ? null : readWhole(body.price, 1, maxInteger, 'invalid-price')
  if (bookable && !durationMinutes) fail('duration-required')

  let group: CatalogEntry | undefined
  let providers: number[]
  let resources: number[] | undefined
  if (nested) {
    const parent = entries.get(getRelationshipID(previous.parent) ?? 0)
    group = entries.get(getRelationshipID(parent?.parent) ?? 0)
    providers = getCatalogResources(previous, entries) ?? []
  } else {
    const wanted = readIDs(body.zones ?? [])
    if (wanted.some((id) => !zones.some((zone) => zone.id === id))) fail('invalid')
    if (bookable && !wanted.length) fail('zones-required')
    if (body.group != null) {
      const found = entries.get(readID(body.group))
      if (found?.level !== 'group') fail('invalid')
      group = found
    } else {
      group = await createGroup(req, tenant, entries, { uk: readRequired(body.newGroup), en: '' }, wanted)
    }
    providers = wanted
    const unchanged = previous && getRelationshipID(previous.parent) === group.id &&
      sameIDs(getCatalogResources(previous, entries) ?? [], wanted)
    if (!unchanged) {
      await widenGroup(req, entries, group, wanted, previous?.id)
      resources = wanted
    }
  }
  if (!group) fail('invalid')
  if (bookable && durationMinutes) checkDuration(durationMinutes, providers, zones)
  if (active && !group.active) {
    await req.payload.update({ ...access(req), collection: 'services', id: group.id, locale: 'uk', data: { active: true } })
  }

  const shown = previous && shownPrice(previous, sitePrices(site), tenant.currency ?? 'UAH')
  const priceChanged = !previous || price !== shown
  const moved = Boolean(previous && !nested && getRelationshipID(previous.parent) !== group.id)
  const data = {
    name: name.uk, description: description.uk || null, durationMinutes, active, bookable,
    ...(priceChanged && { price }),
    ...(!nested && { parent: group.id }),
    ...(resources && { resources }),
  }
  const saved = previous
    ? await req.payload.update({ ...access(req), collection: 'services', id: previous.id, locale: 'uk', data })
    : await req.payload.create({
      ...access(req), collection: 'services', locale: 'uk',
      data: { ...data, tenant: tenant.id, level: 'service', bufferMinutes: 0, sortOrder: nextPosition(entries) },
    })
  await writeTexts(req, saved.id, name, description, previous)

  const major = price === null ? null : price / currencyScale(tenant.currency ?? 'UAH')
  const placed = sitePrices(site).has(saved.id)
  await updateCatalogSite(req, site, siteEdit(entries, group, {
    price: priceChanged || !placed ? major : undefined,
    service: { id: saved.id, place: !nested && (active || placed), moved },
    renamed: false,
  }))
}

async function saveGroup(req: PayloadRequest, tenant: Tenant, body: Body) {
  const entries = await loadEntries(req, tenant)
  const name = { uk: readRequired(body.name), en: readText(body.nameEn, 200) }
  if (body.id == null) {
    await createGroup(req, tenant, entries, name, [])
    return
  }
  const group = entries.get(readID(body.id))
  if (group?.level !== 'group') fail('not-found', 404)
  await req.payload.update({
    ...access(req), collection: 'services', id: group.id, locale: 'uk', data: { name: name.uk, active: body.active === true },
  })
  await writeTexts(req, group.id, name, undefined, group)
  const old = fullText(group.name)
  if (old.uk !== name.uk || (old.en || old.uk) !== (name.en || name.uk)) {
    await updateCatalogSite(req, await loadCatalogSite(req, tenant.id), siteEdit(entries, { ...group, name }, { renamed: true }))
  }
}

// ---------- Resources

async function readResources(req: PayloadRequest, tenant: Tenant): Promise<ResourcesData> {
  const { entries, zones } = await loadCatalogData(req, tenant)
  return {
    limit: tenant.maxResources,
    services: [...entries.values()].filter(({ level }) => level === 'service').map((entry) => ({
      id: entry.id,
      name: fullText(entry.name),
      group: fullText(entries.get(getRelationshipID(entry.parent) ?? 0)?.name),
      durationMinutes: entry.durationMinutes ?? null,
      active: entry.active === true,
      bookable: entry.bookable === true,
      zones: getCatalogResources(entry, entries) ?? [],
    })),
    zones: zones.map(({ id, name, description, active, schedule }) => ({
      id, name, description: description ?? '', active: active === true,
      schedule: schedule ? {
        slotDuration: schedule.slotDuration,
        gap: schedule.bufferBetweenSlots ?? 0,
        weeklyHours: (schedule.weeklyHours ?? []).map(({ day, startTime, endTime }) => ({ day: Number(day), startTime, endTime })),
        daysOff: (schedule.exceptions ?? []).filter(({ type }) => type === 'blocked').map(({ date }) => date.slice(0, 10)).sort(),
      } : null,
    })),
  }
}

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

function readHours(value: unknown): WorkingHours[] {
  if (!Array.isArray(value) || value.length > 28) fail('invalid')
  const hours = value.map((row: Partial<WorkingHours> | null) => {
    const { startTime, endTime } = row ?? {}
    const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/
    if (typeof startTime !== 'string' || !time.test(startTime) ||
      typeof endTime !== 'string' || !(time.test(endTime) || endTime === '24:00') ||
      minutes(startTime) >= minutes(endTime)) fail('invalid-hours')
    return { day: readWhole(row?.day, 1, 7), startTime, endTime }
  }).sort((a, b) => a.day - b.day || minutes(a.startTime) - minutes(b.startTime))
  if (hours.some((row, index) => {
    const before = hours[index - 1]
    return before?.day === row.day && minutes(before.endTime) > minutes(row.startTime)
  })) fail('overlapping-hours')
  return hours
}

async function saveZone(req: PayloadRequest, tenant: Tenant, body: Body) {
  const { entries, zones } = await loadCatalogData(req, tenant)
  const previous = body.id == null ? undefined : zones.find(({ id }) => id === readID(body.id)) ?? fail('not-found', 404)
  const slotDuration = readWhole(body.slotDuration, 5, 720, 'invalid-slot')
  const bufferBetweenSlots = readWhole(body.gap, 0, 240, 'invalid-slot')
  const weeklyHours = readHours(body.weeklyHours)
  if (!Array.isArray(body.daysOff) || body.daysOff.length > 366) fail('invalid')
  const daysOff = [...new Set(body.daysOff.map((date) => {
    if (typeof date !== 'string' || !parseCivilDate(date)) fail('invalid')
    return date
  }))].sort()
  const chosen = readIDs(body.services)
  if (chosen.some((id) => entries.get(id)?.level !== 'service')) fail('invalid')

  const data = {
    name: readRequired(body.name), description: readText(body.description, 500) || null, active: body.active === true,
  }
  const saved = previous
    // The limit of the plan is checked on every activation, so an unchanged state is left out.
    ? await req.payload.update({
      ...access(req), collection: 'resources', id: previous.id,
      data: { name: data.name, description: data.description, ...(data.active !== previous.active && { active: data.active }) },
    })
    : await req.payload.create({ ...access(req), collection: 'resources', data: { ...data, tenant: tenant.id } })

  const hours = {
    slotDuration, bufferBetweenSlots,
    weeklyHours: weeklyHours.map((row) => ({ ...row, day: String(row.day) as NonNullable<Schedule['weeklyHours']>[number]['day'] })),
    exceptions: [
      // Special working hours are set in the admin panel. A day off chosen here replaces them.
      ...(previous?.schedule?.exceptions ?? []).filter(({ type, date }) => type !== 'blocked' && !daysOff.includes(date.slice(0, 10))),
      ...daysOff.map((date) => ({ date: `${date}T00:00:00.000Z`, type: 'blocked' as const })),
    ],
  }
  const schedule = previous?.schedule
    ? await req.payload.update({ ...access(req), collection: 'schedules', id: previous.schedule.id, data: hours })
    : await req.payload.create({ ...access(req), collection: 'schedules', data: { ...hours, tenant: tenant.id, resource: saved.id } })

  const team = [...zones.filter(({ id }) => id !== saved.id), { ...saved, schedule }]
  for (const entry of entries.values()) {
    if (entry.level !== 'service') continue
    const current = getCatalogResources(entry, entries) ?? []
    const wanted = chosen.includes(entry.id)
    if (current.includes(saved.id) === wanted) continue
    const group = entries.get(getRelationshipID(entry.parent) ?? 0) ?? fail('invalid')
    const resources = wanted ? [...current, saved.id] : current.filter((id) => id !== saved.id)
    // An empty list would inherit the whole category again.
    if (!resources.length) fail('last-zone', 400, { service: entry.name.uk ?? entry.name.en })
    if (wanted && entry.bookable && entry.durationMinutes) checkDuration(entry.durationMinutes, [saved.id], team, entry.name.uk)
    await widenGroup(req, entries, group, resources, entry.id)
    await req.payload.update({ ...access(req), collection: 'services', id: entry.id, locale: 'uk', data: { resources } })
    entry.resources = resources
  }
}

// ---------- Staff

async function readStaff(req: PayloadRequest, tenant: Tenant): Promise<StaffData> {
  const { docs: resources } = await req.payload.find({
    ...access(req), collection: 'resources', pagination: false, select: { name: true, active: true },
    sort: ['name', 'id'], where: scope(tenant),
  })
  const { docs: employees } = await req.payload.find({
    ...access(req), collection: 'employees', pagination: false, sort: ['-active', 'name', 'id'], where: scope(tenant),
  })
  // An administrator may see who can open this organization, and nothing about other memberships of these people.
  const { docs: users } = await req.payload.find({
    req, overrideAccess: true, collection: 'users', depth: 0, pagination: false, sort: 'email',
    select: { name: true, email: true, tenants: true }, where: { 'tenants.tenant': { equals: tenant.id } },
  })
  const logins = users.flatMap((user) => {
    const roles = user.tenants?.find((membership) => getRelationshipID(membership.tenant) === tenant.id)?.roles
    return roles?.length ? [{
      name: user.name ?? '', email: user.email, access: roles.includes('tenant-admin') ? 'tenant-admin' as const : 'staff' as const,
    }] : []
  })
  const roles = new Map(logins.map(({ email, access }) => [email, access]))
  const cards = new Set(employees.map(({ email }) => email))
  return {
    resources: resources.map(({ id, name, active }) => ({ id, name, active: active === true })),
    employees: employees.map(({ id, name, position, phone, email, active, resources, photo }) => ({
      id, name, position: position ?? '', phone: phone ?? '', email: email ?? '', active: active === true,
      resources: (resources ?? []).map(getRelationshipID).filter((id) => id !== undefined),
      photo: getRelationshipID(photo) ?? null,
      access: email ? roles.get(email) ?? null : null,
    })),
    logins: logins.filter(({ email }) => !cards.has(email)),
  }
}

async function saveEmployee(req: PayloadRequest, tenant: Tenant, body: Body) {
  const id = body.id == null ? undefined : readID(body.id)
  const email = readText(body.email, 254).toLowerCase()
  if (email && !emailPattern.test(email)) fail('invalid-email')
  const resources = readIDs(body.resources ?? [])
  const { totalDocs: known } = await req.payload.count({
    req, overrideAccess: false, collection: 'resources', where: { ...scope(tenant), id: { in: resources } },
  })
  if (known !== resources.length) fail('invalid')
  const data = {
    name: readRequired(body.name), position: readText(body.position, 200) || null, phone: readText(body.phone, 80) || null,
    email: email || null, resources, active: body.active === true,
  }
  if (!id) {
    await req.payload.create({ ...access(req), collection: 'employees', data: { ...data, tenant: tenant.id } })
    return
  }
  await findEmployee(req, tenant, id)
  await req.payload.update({ ...access(req), collection: 'employees', id, data })
}

async function findEmployee(req: PayloadRequest, tenant: Tenant, id: number) {
  const { docs: [employee] } = await req.payload.find({
    ...access(req), collection: 'employees', limit: 1, where: { ...scope(tenant), id: { equals: id } },
  })
  return employee ?? fail('not-found', 404)
}

async function readEmployee(req: PayloadRequest, tenant: Tenant, params: URLSearchParams): Promise<EmployeeDetails> {
  const id = readID(params.get('id'))
  const { employees, resources } = await readStaff(req, tenant)
  const employee = employees.find((item) => item.id === id) ?? fail('not-found', 404)
  const now = new Date().toISOString()
  const find = (limit: number, sort: string, where: Where, page = 1) => req.payload.find({
    ...access(req), collection: 'bookings', limit, page, sort: [sort, 'id'],
    select: { startTime: true, status: true, resource: true, customer: true, serviceSnapshot: true },
    where: { ...scope(tenant), ...where },
  })
  const own = { employees: { in: [id] } }
  const over = { status: { equals: 'confirmed' }, endTime: { less_than_equal: now } }
  const done = await find(employeeBookingsPerPage, '-startTime', { ...own, ...over }, params.has('page') ? readID(params.get('page')) : 1)
  const upcoming = await find(employeeBookingsPerPage, 'startTime', {
    ...own, status: { in: ['pending', 'confirmed'] }, endTime: { greater_than: now },
  })
  const unassigned = employee.resources.length ? await find(10, '-startTime', {
    ...over, resource: { in: employee.resources }, employees: { exists: false },
  }) : { docs: [] }

  const customerIDs = [done, upcoming, unassigned].flatMap(({ docs }) => docs.map(({ customer }) => getRelationshipID(customer) ?? 0))
  const { docs: customers } = customerIDs.length ? await req.payload.find({
    ...access(req), collection: 'customers', pagination: false, select: { name: true, email: true },
    where: { ...scope(tenant), id: { in: [...new Set(customerIDs)] } },
  }) : { docs: [] }
  const customerNames = new Map(customers.map(({ id, name, email }) => [id, name || email]))
  const zoneNames = new Map(resources.map(({ id, name }) => [id, name]))
  const summary = ({ docs }: Pick<typeof done, 'docs'>): EmployeeBooking[] => docs.map((booking) => ({
    id: booking.id, startTime: booking.startTime, status: booking.status,
    service: booking.serviceSnapshot?.name ?? null,
    price: booking.serviceSnapshot?.price ?? null, currency: booking.serviceSnapshot?.currency ?? tenant.currency ?? null,
    customer: customerNames.get(getRelationshipID(booking.customer) ?? 0) ?? null,
    zone: zoneNames.get(getRelationshipID(booking.resource) ?? 0) ?? null,
  }))
  return {
    employee, resources,
    done: { total: done.totalDocs, page: done.page ?? 1, pages: done.totalPages, bookings: summary(done) },
    upcoming: summary(upcoming),
    unassigned: summary(unassigned),
  }
}

/** Marks a finished booking that has nobody assigned as the work of this employee. */
async function assignBooking(req: PayloadRequest, tenant: Tenant, body: Body) {
  const employee = await findEmployee(req, tenant, readID(body.id))
  const { docs: [booking] } = await req.payload.find({
    ...access(req), collection: 'bookings', limit: 1, where: { ...scope(tenant), id: { equals: readID(body.booking) } },
  })
  if (!booking) fail('not-found', 404)
  const employees = (booking.employees ?? []).map(getRelationshipID).filter((id) => id !== undefined)
  if (employees.includes(employee.id)) return
  await req.payload.update({ ...access(req), collection: 'bookings', id: booking.id, data: { employees: [...employees, employee.id] } })
}

async function savePhoto(req: PayloadRequest, tenant: Tenant, body: Body) {
  const employee = await findEmployee(req, tenant, readID(body.id))
  let photo: number | null = null
  if (body.image !== null) {
    if (typeof body.image !== 'string') fail('invalid-photo')
    if (body.image.length > maxPhotoLength) fail('photo-too-large', 413)
    // Encoding the picture again proves that it is one and drops its metadata, such as the place it was taken.
    const data = await sharp(Buffer.from(body.image, 'base64'), { limitInputPixels: 4096 * 4096 })
      .rotate().resize(photoSize, photoSize, { fit: 'cover' }).webp({ quality: 82 }).toBuffer()
      .catch(() => fail('invalid-photo'))
    photo = (await req.payload.create({
      ...access(req), collection: 'employee-photos', data: { tenant: tenant.id },
      file: { data, mimetype: 'image/webp', name: `${randomUUID()}.webp`, size: data.length },
    })).id
  }
  await req.payload.update({ ...access(req), collection: 'employees', id: employee.id, data: { photo } })
  const previous = getRelationshipID(employee.photo)
  if (previous) await req.payload.delete({ ...access(req), collection: 'employee-photos', id: previous })
}

/** Photos are not public, so they are read here, from the disk or the cloud storage, under the workspace session. */
async function readPhoto(req: PayloadRequest, tenant: Tenant, id: number): Promise<Response> {
  const { docs: [photo] } = await req.payload.find({
    ...access(req), collection: 'employee-photos', limit: 1, where: { ...scope(tenant), id: { equals: id } },
  })
  if (!photo?.filename) fail('not-found', 404)
  const { slug, upload } = req.payload.collections['employee-photos'].config
  let body: BodyInit | null = null
  for (const handler of upload.handlers ?? []) {
    const stored = await handler(req, {
      doc: photo, headers: new Headers(), params: { collection: slug, filename: photo.filename, prefix: photo.prefix ?? undefined },
    })
    if (!stored) continue
    if (!stored.ok) fail('not-found', 404)
    body = stored.body
    break
  }
  body ??= new Uint8Array(await readFile(path.join(upload.staticDir!, path.basename(photo.filename))).catch(() => fail('not-found', 404)))
  // A new photo gets a new id, so the browser may keep this one.
  return new Response(body, { headers: {
    'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff',
  } })
}

// ---------- Customers

const contactFields = { name: true, email: true, phone: true, adminNotes: true } as const

async function readCustomers(req: PayloadRequest, tenant: Tenant, params: URLSearchParams): Promise<CustomersData> {
  const query = readText(params.get('q'), 120)
  const page = params.has('page') ? readID(params.get('page')) : 1
  const pattern = `%${query.replace(/[\\%_]/g, '\\$&')}%`
  const phone = /^[+\d()\s.-]+$/.test(query) ? query.replace(/\D/g, '') : ''
  const digits = `%${phone}%`
  const { drizzle } = req.payload.db as unknown as PostgresAdapter
  // Membership in the organization is checked before this call; each query is limited to it.
  const { rows } = await drizzle.execute<{ id: number; total: string; visits: string; last_visit: Date | string | null; next_visit: Date | string | null }>(sql`
    SELECT c.id, COUNT(*) OVER () AS total, b.visits, b.last_visit, b.next_visit
    FROM customers c
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*) FILTER (WHERE status = 'confirmed' AND start_time <= NOW()) AS visits,
        MAX(start_time) FILTER (WHERE status = 'confirmed' AND start_time <= NOW()) AS last_visit,
        MIN(start_time) FILTER (WHERE status IN ('pending', 'confirmed') AND start_time > NOW()) AS next_visit
      FROM bookings WHERE customer_id = c.id AND tenant_id = ${tenant.id}
    ) b ON TRUE
    WHERE c.tenant_id = ${tenant.id} ${query ? sql`AND (
      c.email ILIKE ${pattern} OR c.name ILIKE ${pattern}
      ${phone.length >= 3 ? sql`OR regexp_replace(c.phone, '[^0-9]', '', 'g') LIKE ${digits}` : sql``}
    )` : sql``}
    ORDER BY LOWER(COALESCE(NULLIF(c.name, ''), c.email)), c.id
    LIMIT ${customersPerPage} OFFSET ${(page - 1) * customersPerPage}
  `)
  const { docs } = rows.length ? await req.payload.find({
    ...access(req), collection: 'customers', pagination: false, select: contactFields,
    where: { ...scope(tenant), id: { in: rows.map(({ id }) => id) } },
  }) : { docs: [] }
  const contacts = new Map(docs.map((doc) => [doc.id, doc]))
  const iso = (value: Date | string | null) => value && new Date(value).toISOString()
  const total = Number(rows[0]?.total ?? 0)
  return {
    total,
    page,
    pages: Math.ceil(total / customersPerPage),
    customers: rows.flatMap(({ id, visits, last_visit, next_visit }) => {
      const contact = contacts.get(Number(id))
      return contact ? [{
        ...customerContact(contact, canManageTenant(req.user, tenant.id)),
        visits: Number(visits), lastVisit: iso(last_visit), nextVisit: iso(next_visit),
      }] : []
    }),
  }
}

function customerContact({ id, name, email, phone, adminNotes }: Pick<Customer, 'id' | 'name' | 'email' | 'phone' | 'adminNotes'>, manager: boolean) {
  return { id, name: name ?? '', email, phone: phone ?? '', ...(manager && { notes: adminNotes ?? '' }) }
}

async function readCustomer(req: PayloadRequest, tenant: Tenant, id: number): Promise<CustomerDetails> {
  const { docs: [customer] } = await req.payload.find({
    ...access(req), collection: 'customers', limit: 1, select: contactFields, where: { ...scope(tenant), id: { equals: id } },
  })
  if (!customer) fail('not-found', 404)
  const { docs: bookings } = await req.payload.find({
    ...access(req), collection: 'bookings', limit: 20, sort: '-startTime',
    select: { startTime: true, status: true, resource: true, serviceSnapshot: true },
    where: { ...scope(tenant), customer: { equals: id } },
  })
  const { docs: resources } = await req.payload.find({
    ...access(req), collection: 'resources', pagination: false, select: { name: true }, where: scope(tenant),
  })
  const names = new Map(resources.map((resource) => [resource.id, resource.name]))
  return {
    bookings: bookings.map((booking: Pick<Booking, 'id' | 'startTime' | 'status' | 'resource' | 'serviceSnapshot'>) => ({
      id: booking.id, startTime: booking.startTime, status: booking.status,
      service: booking.serviceSnapshot?.name ?? null, zone: names.get(getRelationshipID(booking.resource) ?? 0) ?? null,
    })),
  }
}

async function saveCustomer(req: PayloadRequest, tenant: Tenant, body: Body) {
  const manager = canManageTenant(req.user, tenant.id)
  const id = body.id == null ? undefined : readID(body.id)
  const { docs: [previous] } = id ? await req.payload.find({
    ...access(req), collection: 'customers', limit: 1, select: contactFields, where: { ...scope(tenant), id: { equals: id } },
  }) : { docs: [] }
  if (id && !previous) fail('not-found', 404)
  const email = readText(body.email, 254).toLowerCase()
  if (!emailPattern.test(email)) fail('invalid-email')
  if (email !== previous?.email) {
    // The email opens the customer's own bookings, so only an administrator may change it.
    if (previous && !manager) fail('forbidden', 403)
    const { totalDocs } = await req.payload.count({
      req, overrideAccess: false, collection: 'customers', where: { ...scope(tenant), email: { equals: email } },
    })
    if (totalDocs) fail('email-taken', 409)
  }
  const data = {
    email, name: readText(body.name, 200) || null, phone: readText(body.phone, 80) || null,
    ...(manager && body.notes !== undefined && { adminNotes: readText(body.notes, 2000) || null }),
  }
  if (id) await req.payload.update({ ...access(req), collection: 'customers', id, data })
  else await req.payload.create({ ...access(req), collection: 'customers', data: { ...data, tenant: tenant.id } })
}

// ---------- Requests

const writers = {
  'save-service': saveService,
  'save-group': saveGroup,
  'save-resource': saveZone,
  'save-employee': saveEmployee,
  'save-photo': savePhoto,
  'assign-booking': assignBooking,
  'save-customer': saveCustomer,
}
const isWriter = (value: unknown): value is keyof typeof writers => typeof value === 'string' && Object.hasOwn(writers, value)

/** Services, resources and staff belong to administrators; every member of the team works with customers. */
export async function handleManageRequest(
  req: PayloadRequest, tenant: Tenant, request: Request,
): Promise<Response> {
  if (!req.user) return reply({ error: 'forbidden' }, 401)
  if (tenant.status !== 'active' || (!isSuperAdmin(req.user) && !getTenantIDs(req.user).includes(tenant.id))) {
    return reply({ error: 'not-found' }, 404)
  }
  const manager = canManageTenant(req.user, tenant.id)
  try {
    if (request.method === 'GET') {
      const params = new URL(request.url).searchParams
      const section = params.get('section')
      if (section === 'customers') return reply(await readCustomers(req, tenant, params))
      if (section === 'customer') return reply(await readCustomer(req, tenant, readID(params.get('id'))))
      if (section !== 'services' && section !== 'resources' && section !== 'staff' && section !== 'employee' && section !== 'photo') fail('invalid')
      if (!manager) fail('forbidden', 403)
      if (section === 'photo') return await readPhoto(req, tenant, readID(params.get('id')))
      if (section === 'employee') return reply(await readEmployee(req, tenant, params))
      if (section === 'staff') return reply(await readStaff(req, tenant))
      return reply(section === 'services' ? await readServices(req, tenant) : await readResources(req, tenant))
    }
    const body: Body | null = await request.json().catch(() => null)
    if (!body || typeof body !== 'object' || !isWriter(body.action)) fail('invalid')
    if (!manager && body.action !== 'save-customer') fail('forbidden', 403)
    const write = writers[body.action]
    await withBookingTenantTransaction(req.payload, tenant.id, (transaction) => write(transaction, tenant, body), req)
    return reply({ saved: true })
  } catch (error) {
    if (!isPayloadClientError(error)) {
      req.payload.logger.error({ err: error }, 'Workspace management request failed')
      return reply({ error: 'failed' }, 500)
    }
    if (error.status === 402) return reply({ error: 'limit', details: { limit: tenant.maxResources } }, 402)
    if (!error.isPublic) req.payload.logger.warn({ err: error }, 'Workspace management request refused')
    // Only the codes of this file carry a short lowercase message.
    return reply({ error: /^[a-z-]+$/.test(error.message) ? error.message : 'failed', details: error.data }, error.status)
  }
}

// @vitest-environment node
import { createLocalReq, getPayload, type Payload } from 'payload'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { resolveBookingAvailability } from '@/booking/availability'
import { createBooking } from '@/booking/endpoints/createBooking'
import { handleManageRequest } from '@/booking/workspace/manage'
import { handleWorkspaceRequest } from '@/booking/workspace/server'
import type { CustomersData, EmployeeDetails, ResourcesData, ServicesData, StaffData } from '@/booking/workspace/manageTypes'
import type { ServiceCatalogBlock, Tenant, User } from '@/payload-types'
import { configureTestEnvironment } from '../helpers/testEnvironment'

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const everyDay = [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, startTime: '09:00', endTime: '18:00' }))

// Fixtures are confined to BOOKING_TEST_DATABASE_URL, validated by configureTestEnvironment.
describe('workspace services, staff and customers', () => {
  let payload: Payload
  let a: Tenant
  let b: Tenant
  let page: number
  const users = {} as Record<'admin' | 'staff' | 'other', User>

  async function call(who: keyof typeof users | null, tenant: Tenant, query: string, body?: object) {
    const req = await createLocalReq({
      user: who ? { ...users[who], collection: 'users' } : undefined,
      // The workspace also opens on the address of the organization, where drafts are not readable.
      req: { headers: new Headers({ host: `${tenant.slug}.booking-test.local` }) },
    }, payload)
    const response = await handleManageRequest(req, tenant, new Request(`http://localhost/manage?${query}`, body && {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }))
    return { status: response.status, body: await response.json() }
  }
  async function request(who: keyof typeof users, tenant: Tenant, query: string, body?: object) {
    const req = await createLocalReq({ user: { ...users[who], collection: 'users' }, req: { headers: new Headers() } }, payload)
    return handleWorkspaceRequest(req, tenant, 'uk', new Request(`http://localhost/calendar?${query}`, body && {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }))
  }
  const save = (body: object) => call('admin', a, '', body)
  const services = async () => (await call('admin', a, 'section=services')).body as ServicesData
  const resources = async () => (await call('admin', a, 'section=resources')).body as ResourcesData
  const service = async (name: string) => (await services()).services.find((item) => item.name.uk === name)!
  const zone = async (name: string) => (await resources()).zones.find((item) => item.name === name)!
  const newZone = (name: string, extra: object = {}) => save({
    action: 'save-resource', name, description: '', active: true, slotDuration: 30, gap: 0, weeklyHours: everyDay, daysOff: [], services: [], ...extra,
  })
  const catalog = async (locale: 'uk' | 'en') => {
    const doc = await payload.findByID({ collection: 'pages', id: page, locale, fallbackLocale: false, depth: 0, draft: false })
    return doc.layout.find((block): block is ServiceCatalogBlock => block.blockType === 'serviceCatalog')!
  }
  const input = (item: Awaited<ReturnType<typeof service>>) => ({
    action: 'save-service', id: item.id, name: item.name.uk, nameEn: item.name.en, description: item.description.uk,
    descriptionEn: item.description.en, group: item.parent, price: item.price, durationMinutes: item.durationMinutes,
    active: item.active, bookable: item.bookable, zones: item.zones,
  })

  beforeAll(async () => {
    configureTestEnvironment()
    process.env.BOOKING_BASE_DOMAIN = 'booking-test.local'
    const { default: config } = await import('@/payload.config')
    payload = await getPayload({ config })
    const tenant = (name: string) => payload.create({
      collection: 'tenants', data: { name, slug: `${name}-${suffix}`, status: 'active', maxResources: 2, currency: 'UAH' },
    })
    a = await tenant('ma')
    b = await tenant('mb')
    // The first user of an empty database always becomes the platform administrator.
    await payload.create({ collection: 'users', data: { email: `bootstrap-${suffix}@example.com`, password: 'test-password', roles: ['super-admin'] } })
    for (const [name, id, role] of [['admin', a.id, 'tenant-admin'], ['staff', a.id, 'staff'], ['other', b.id, 'tenant-admin']] as const) {
      users[name] = await payload.create({
        collection: 'users', data: { email: `${name}-${suffix}@example.com`, password: 'test-password', roles: [], tenants: [{ tenant: id, roles: [role] }] },
      })
    }
    const block = (title: string) => ({ blockType: 'serviceCatalog' as const, title, showBooking: true, groups: [] })
    const data = { tenant: a.id, slug: 'home', generateSlug: false, _status: 'published' as const, hero: { type: 'none' as const } }
    page = (await payload.create({ collection: 'pages', locale: 'uk', draft: false, data: { ...data, title: 'Головна', layout: [block('Послуги')] } })).id
    await payload.update({ collection: 'pages', id: page, locale: 'en', draft: false, data: { ...data, title: 'Home', layout: [block('Services')] } })
  }, 60_000)

  afterAll(async () => {
    if (!payload) return
    const tenant = { in: [a?.id, b?.id].filter(Boolean) }
    for (const collection of ['pages', 'bookings', 'services', 'schedules', 'customers', 'employees', 'employee-photos', 'resources', 'booking-settings'] as const) {
      await payload.delete({ collection, where: { tenant } })
    }
    await payload.delete({ collection: 'users', where: { email: { like: suffix } } })
    await payload.delete({ collection: 'tenants', where: { id: tenant } })
    await payload.db.destroy?.()
  }, 60_000)

  it('adds resources with hours within the limit of the plan', async () => {
    expect((await newZone('Аліна', { daysOff: ['2030-01-02'] })).status).toBe(200)
    expect((await newZone('Марта')).status).toBe(200)
    expect(await newZone('Софія')).toMatchObject({ status: 402, body: { error: 'limit', details: { limit: 2 } } })
    expect((await newZone('Софія', { active: false })).status).toBe(200)
    const { zones } = await resources()
    expect(zones.map(({ name, active }) => [name, active])).toEqual([['Аліна', true], ['Марта', true], ['Софія', false]])
    expect(zones[0].schedule).toEqual({ slotDuration: 30, gap: 0, weeklyHours: everyDay, daysOff: ['2030-01-02'] })
    expect((await newZone('Нічний', { active: false, weeklyHours: [{ day: 1, startTime: '18:00', endTime: '09:00' }] })).body.error).toBe('invalid-hours')
    expect((await newZone('Двічі', { active: false, weeklyHours: [everyDay[0], everyDay[0]] })).body.error).toBe('overlapping-hours')
    // A refused save leaves nothing behind.
    expect((await resources()).zones).toHaveLength(3)
  })

  it('adds a service that customers can book on the site at once', async () => {
    const [alina, marta] = await Promise.all([zone('Аліна'), zone('Марта')])
    const manicure = {
      action: 'save-service', name: 'Манікюр', nameEn: 'Manicure', newGroup: 'Нігті', price: 75050, durationMinutes: 60,
      active: true, bookable: true, zones: [alina.id],
    }
    expect(await save({ ...manicure, durationMinutes: 45 })).toMatchObject({
      status: 400, body: { error: 'duration-misfit', details: { slot: 30, suggestions: [30, 60] } },
    })
    expect((await save({ ...manicure, zones: [] })).body.error).toBe('zones-required')
    expect((await services()).services).toHaveLength(0)
    expect((await save(manicure)).status).toBe(200)
    const saved = await service('Манікюр')
    expect(saved).toMatchObject({ price: 75050, placed: true, active: true, bookable: true, zones: [alina.id], name: { uk: 'Манікюр', en: 'Manicure' } })

    for (const locale of ['uk', 'en'] as const) {
      expect((await catalog(locale)).groups).toMatchObject([{ name: 'Нігті', service: saved.parent, services: [{ service: saved.id, price: 750.5 }] }])
    }
    const req = await createLocalReq({ req: { headers: new Headers({ host: `${a.slug}.booking-test.local` }) } }, payload)
    const find = (resourceId: number, selection: string) => resolveBookingAvailability({
      req, tenantId: a.id, staff: false, resourceId, serviceId: saved.id, selection, language: 'uk',
    })
    const found = await find(alina.id, '2030-01-01')
    expect(found.slots).toHaveLength(17)
    expect(found).toMatchObject({ snapshot: { price: 75050, durationMinutes: 60 } })
    expect((await find(alina.id, '2030-01-02')).slots).toHaveLength(0)
    expect(await find(marta.id, '2030-01-01')).toMatchObject({ status: 404 })
  })

  it('changes the price, name and category on the site and keeps the rest', async () => {
    const [alina, marta] = await Promise.all([zone('Аліна'), zone('Марта')])
    const manicure = await service('Манікюр')
    expect((await save({ ...input(manicure), name: 'Педикюр', id: undefined, nameEn: '', price: null, zones: [marta.id] })).status).toBe(200)
    // The category now covers both people, but each service keeps its own.
    expect((await service('Манікюр')).zones).toEqual([alina.id])
    expect((await service('Педикюр')).zones).toEqual([marta.id])

    expect((await save({ ...input(manicure), price: 80000 })).status).toBe(200)
    expect((await save({ action: 'save-group', id: manicure.parent, name: 'Догляд', nameEn: 'Care', active: true })).status).toBe(200)
    const pedicure = await service('Педикюр')
    expect((await catalog('uk')).groups).toMatchObject([{ name: 'Догляд', services: [{ service: manicure.id, price: 800 }, { service: pedicure.id }] }])
    expect((await catalog('en')).groups).toMatchObject([{ name: 'Care', services: [{ service: manicure.id, price: 800 }, { service: pedicure.id }] }])

    expect((await save({ ...input(await service('Манікюр')), group: null, newGroup: 'Окремо' })).status).toBe(200)
    expect((await catalog('uk')).groups).toMatchObject([
      { name: 'Догляд', services: [{ service: pedicure.id }] }, { name: 'Окремо', services: [{ service: manicure.id, price: 800 }] },
    ])
    expect((await save({ ...input(await service('Манікюр')), active: false })).status).toBe(200)
    expect(await service('Манікюр')).toMatchObject({ active: false, price: 80000 })
    const doc = await payload.findByID({ collection: 'pages', id: page, locale: 'en', depth: 0 })
    expect(doc).toMatchObject({ title: 'Home', _status: 'published' })
  })

  it('assigns services from the card of a person', async () => {
    const [alina, marta] = await Promise.all([zone('Аліна'), zone('Марта')])
    const pedicure = await service('Педикюр')
    const card = (item: typeof alina, services: number[], extra: object = {}) => save({
      action: 'save-resource', id: item.id, name: item.name, description: 'Стіл 1', active: item.active, ...item.schedule, services, ...extra,
    })
    const manicure = await service('Манікюр')
    expect((await card(alina, [pedicure.id, manicure.id], { slotDuration: 45 })).body).toMatchObject({ error: 'duration-misfit', details: { service: 'Педикюр' } })
    expect((await card(marta, [])).body).toMatchObject({ error: 'last-zone', details: { service: 'Педикюр' } })
    expect((await card(alina, [pedicure.id, manicure.id])).status).toBe(200)
    expect((await service('Педикюр')).zones.sort()).toEqual([alina.id, marta.id].sort())
    expect((await card(marta, [])).status).toBe(200)
    expect((await service('Педикюр')).zones).toEqual([alina.id])
    expect((await zone('Аліна')).description).toBe('Стіл 1')
  })

  it('does not publish an unfinished draft of the site', async () => {
    await payload.update({ collection: 'pages', id: page, locale: 'uk', draft: true, data: { title: 'Чернетка' } })
    const pedicure = await service('Педикюр')
    expect((await services()).site).toBe('draft')
    expect((await save({ ...input(pedicure), price: 12300 })).status).toBe(200)
    const doc = await payload.findByID({ collection: 'pages', id: page, locale: 'uk', depth: 0, draft: false })
    expect(doc.title).toBe('Головна')
    await payload.update({ collection: 'pages', id: page, locale: 'uk', draft: false, data: { title: 'Головна', _status: 'published' } })
    expect((await services()).site).toBe('ready')
  })

  it('keeps any number of employees on one resource and shows their sign-in', async () => {
    const [alina, marta] = await Promise.all([zone('Аліна'), zone('Марта')])
    const staff = async () => (await call('admin', a, 'section=staff')).body as StaffData
    const add = (name: string, extra: object = {}) => save({ action: 'save-employee', name, active: true, resources: [alina.id], ...extra })
    expect((await staff()).logins).toEqual([
      { name: '', email: `admin-${suffix}@example.com`, access: 'tenant-admin' }, { name: '', email: `staff-${suffix}@example.com`, access: 'staff' },
    ])
    // The plan allows two resources; the people at one of them are not counted.
    for (const name of ['Ігор', 'Олег', 'Павло', 'Юрій']) expect((await add(name)).status).toBe(200)
    expect((await add('Аня', { email: `STAFF-${suffix}@example.com`, position: 'Майстриня', resources: [alina.id, marta.id] })).status).toBe(200)
    const data = await staff()
    expect(data.employees).toHaveLength(5)
    expect(data.logins).toHaveLength(1)
    const anya = data.employees.find(({ name }) => name === 'Аня')!
    expect(anya).toMatchObject({ access: 'staff', position: 'Майстриня', resources: [alina.id, marta.id] })
    expect((await add('Аня', { id: anya.id, active: false })).status).toBe(200)
    expect((await staff()).employees.at(-1)).toMatchObject({ name: 'Аня', active: false, access: null })

    expect((await call('staff', a, '', { action: 'save-employee', name: 'X', active: true })).status).toBe(403)
    expect((await call('other', b, '', { action: 'save-employee', id: anya.id, name: 'X', active: true })).status).toBe(404)
    expect((await call('other', b, '', { action: 'save-employee', name: 'X', active: true, resources: [alina.id] })).body.error).toBe('invalid')
    expect((await call('other', b, 'section=staff')).body).toMatchObject({ employees: [], logins: [{ access: 'tenant-admin' }] })
  })

  it('lists and edits customers', async () => {
    const email = `client-${suffix}@example.com`
    const customer = { action: 'save-customer', name: 'Олена', phone: '+38 (067) 123-45-67', email: email.toUpperCase(), notes: 'Алергія' }
    expect((await call('staff', a, '', customer)).status).toBe(200)
    expect((await save(customer)).body.error).toBe('email-taken')
    const list = async (who: 'admin' | 'staff', q = '') => (await call(who, a, `section=customers&q=${encodeURIComponent(q)}`)).body as CustomersData
    const { customers: [found] } = await list('admin', '0671234567')
    expect(found).toMatchObject({ name: 'Олена', email, notes: '', visits: 0 })
    expect((await list('admin', 'нікого')).total).toBe(0)
    expect((await save({ ...customer, id: found.id, notes: 'Алергія' })).status).toBe(200)
    expect((await list('admin')).customers[0].notes).toBe('Алергія')
    // Notes stay with administrators: the team neither sees nor overwrites them.
    expect((await list('staff')).customers[0]).not.toHaveProperty('notes')
    expect((await call('staff', a, '', { ...customer, id: found.id, name: 'Олена К.', notes: 'x' })).status).toBe(200)
    expect((await list('admin')).customers[0]).toMatchObject({ name: 'Олена К.', notes: 'Алергія' })
    expect((await call('staff', a, '', { ...customer, id: found.id, email: `new-${suffix}@example.com` })).status).toBe(403)

    await payload.create({ collection: 'bookings', data: {
      tenant: a.id, resource: (await zone('Аліна')).id, customer: found.id, status: 'confirmed', createdBy: 'admin',
      startTime: '2030-01-01T10:00:00.000Z', endTime: '2030-01-01T10:30:00.000Z',
    } })
    expect((await list('staff')).customers[0]).toMatchObject({ visits: 0, lastVisit: null, nextVisit: '2030-01-01T10:00:00.000Z' })
    expect((await call('staff', a, `section=customer&id=${found.id}`)).body.bookings).toMatchObject([{ zone: 'Аліна', startTime: '2030-01-01T10:00:00.000Z' }])
    expect((await call('other', b, `section=customer&id=${found.id}`)).status).toBe(404)
    expect((await call('other', b, '', { ...customer, id: found.id })).status).toBe(404)
  })

  it('shows the finished work of an employee and lets the team choose who did it', async () => {
    const [alina, marta] = [await zone('Аліна'), await zone('Марта')]
    const { employees } = (await call('admin', a, 'section=staff')).body as StaffData
    const igor = employees.find(({ name }) => name === 'Ігор')!
    const oleh = employees.find(({ name }) => name === 'Олег')!
    const customer = (await payload.create({ collection: 'customers', data: { tenant: a.id, name: 'Ірина', email: `work-${suffix}@example.com` } })).id
    const book = (resource: number, startTime: string, tenant = a.id) => payload.create({ collection: 'bookings', data: {
      tenant, resource, customer, status: 'confirmed', createdBy: 'admin', startTime, endTime: startTime.replace(':00:00', ':30:00'),
    } })
    const card = async (id: number, query = '') => (await call('admin', a, `section=employee&id=${id}${query}`)).body as EmployeeDetails

    // Several people share this resource, so nobody is chosen for them.
    const past = await payload.update({ collection: 'bookings', id: (await book(alina.id, '2024-01-01T10:00:00.000Z')).id, data: { status: 'confirmed' } })
    expect(past.employees ?? []).toEqual([])
    expect(await card(igor.id)).toMatchObject({ done: { total: 0 }, upcoming: [], unassigned: [{ id: past.id, customer: 'Ірина', zone: 'Аліна' }] })
    expect((await save({ action: 'assign-booking', id: igor.id, booking: past.id })).status).toBe(200)
    expect(await card(igor.id)).toMatchObject({ done: { total: 1, pages: 1, bookings: [{ id: past.id }] }, unassigned: [] })
    expect((await card(oleh.id)).done.total).toBe(0)

    // Staff choose people in the calendar, together if needed.
    const change = async (who: 'staff' | 'other', tenant: Tenant, employees: number[]) => {
      const { updatedAt } = await payload.findByID({ collection: 'bookings', id: past.id, depth: 0 })
      return request(who, tenant, '', { action: 'employees', id: past.id, employees, updatedAt })
    }
    const changed = await change('staff', a, [igor.id, oleh.id])
    expect(changed.status).toBe(200)
    expect((await changed.json()).booking.employees).toEqual([igor.id, oleh.id])
    expect((await card(oleh.id)).done.total).toBe(1)
    const calendar = await (await request('staff', a, 'action=calendar&from=2024-01-01&to=2024-01-02')).json()
    expect(calendar.bookings).toMatchObject([{ id: past.id, employees: [igor.id, oleh.id] }])
    expect(Object.keys(calendar.employees[0]).sort()).toEqual(['active', 'id', 'name', 'resources'])
    expect((await change('other', b, [])).status).toBe(404)
    const stranger = await payload.create({ collection: 'employees', data: { tenant: b.id, name: 'Чужий', active: true } })
    expect((await change('staff', a, [stranger.id])).status).toBe(400)
    expect((await call('other', b, `section=employee&id=${igor.id}`)).status).toBe(404)
    expect((await call('other', b, '', { action: 'assign-booking', id: stranger.id, booking: past.id })).status).toBe(404)
    expect((await call('staff', a, `section=employee&id=${igor.id}`)).status).toBe(403)

    // The only person at a resource is chosen at once, also after a move there.
    expect((await save({ action: 'save-employee', name: 'Соло', active: true, resources: [marta.id] })).status).toBe(200)
    const solo = ((await call('admin', a, 'section=staff')).body as StaffData).employees.find(({ name }) => name === 'Соло')!
    const next = await book(marta.id, '2031-01-01T10:00:00.000Z')
    expect((await card(solo.id)).upcoming).toMatchObject([{ id: next.id }])
    await payload.update({ collection: 'bookings', id: next.id, data: { resource: alina.id } })
    expect((await card(solo.id)).upcoming).toEqual([])
    await payload.update({ collection: 'bookings', id: next.id, data: { resource: marta.id } })
    expect((await card(solo.id)).upcoming).toHaveLength(1)
    // The same for bookings from the site and from staff, who cannot read the contacts of the person.
    const service = (await services()).services.find(({ active, bookable, zones }) => active && bookable && zones.includes(alina.id))!
    expect((await save({ ...input(service), zones: [alina.id, marta.id] })).status).toBe(200)
    const visit = { resourceId: marta.id, serviceId: service.id, language: 'uk' as const, organization: a, email: `work-${suffix}@example.com`, tenantId: a.id }
    const guest = await createLocalReq({ req: { headers: new Headers({ host: `${a.slug}.booking-test.local` }) } }, payload)
    const fromSite = await createBooking(guest, { ...visit, staff: false, startTime: new Date('2031-02-03T10:00:00.000Z') })
    expect(fromSite.booking.employees).toEqual([solo.id])
    const created = await request('staff', a, '', { action: 'create', resource: marta.id, startTime: '2031-02-03T12:00:00.000Z', customerId: customer })
    expect((await created.json()).booking.employees).toEqual([solo.id])
    const confirmed = await request('staff', a, '', { action: 'status', id: fromSite.booking.id, status: 'confirmed', updatedAt: fromSite.booking.updatedAt })
    expect(confirmed.status).toBe(200)
    const staffReq = await createLocalReq({ user: { ...users.staff, collection: 'users' } }, payload)
    const { docs: [colleague] } = await payload.find({ collection: 'employees', req: staffReq, overrideAccess: false, where: { email: { exists: true }, tenant: { equals: a.id } } }).catch(() => ({ docs: [] }))
    expect(colleague?.email).toBeUndefined()
  })

  it('keeps a small private photo of an employee', async () => {
    const list = async () => ((await call('admin', a, 'section=staff')).body as StaffData).employees
    const igor = (await list()).find(({ name }) => name === 'Ігор')!
    const picture = (await sharp({ create: { width: 900, height: 600, channels: 3, background: '#c33' } }).withExif({ IFD0: { Copyright: 'secret' } }).jpeg().toBuffer()).toString('base64')
    const photo = (who: 'admin' | 'staff' | 'other', tenant: Tenant, image: unknown) => call(who, tenant, '', { action: 'save-photo', id: igor.id, image })
    expect((await photo('admin', a, picture)).status).toBe(200)
    const saved = (await list()).find(({ id }) => id === igor.id)!.photo!
    const open = async (who: 'admin' | 'staff' | 'other', tenant: Tenant, id: number) => handleManageRequest(
      await createLocalReq({ user: { ...users[who], collection: 'users' } }, payload), tenant, new Request(`http://localhost/manage?section=photo&id=${id}`),
    )
    const response = await open('admin', a, saved)
    expect(response.headers.get('content-type')).toBe('image/webp')
    const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata()
    expect(metadata.exif).toBeUndefined()
    expect(metadata).toMatchObject({ format: 'webp', width: 512, height: 512 })
    expect((await open('staff', a, saved)).status).toBe(403)
    expect((await open('other', b, saved)).status).toBe(404)
    expect((await photo('staff', a, picture)).status).toBe(403)
    expect((await photo('other', b, picture)).status).toBe(404)

    expect((await photo('admin', a, Buffer.from('<svg/>').toString('base64'))).body.error).toBe('invalid-photo')
    expect((await photo('admin', a, 'A'.repeat(1_600_000))).body.error).toBe('photo-too-large')
    expect((await list()).find(({ id }) => id === igor.id)!.photo).toBe(saved)
    expect((await photo('admin', a, picture)).status).toBe(200)
    expect((await open('admin', a, saved)).status).toBe(404)
    expect((await photo('admin', a, null)).status).toBe(200)
    expect((await list()).find(({ id }) => id === igor.id)!.photo).toBeNull()
    expect((await payload.count({ collection: 'employee-photos', where: { tenant: { equals: a.id } } })).totalDocs).toBe(0)
  })

  it('keeps organizations and roles apart', async () => {
    const [pedicure, alina] = [await service('Педикюр'), await zone('Аліна')]
    for (const section of ['services', 'resources', 'staff']) {
      expect((await call('staff', a, `section=${section}`)).status).toBe(403)
      expect((await call('other', a, `section=${section}`)).status).toBe(404)
      expect((await call(null, a, `section=${section}`)).status).toBe(401)
    }
    expect((await call('staff', a, '', input(pedicure))).status).toBe(403)
    expect((await call('other', a, '', input(pedicure))).status).toBe(404)
    // An administrator of another organization cannot reach these records by their ids.
    expect((await call('other', b, '', input(pedicure))).status).toBe(404)
    expect((await call('other', b, '', { ...input(pedicure), id: undefined, group: null, newGroup: 'X' })).body.error).toBe('invalid')
    expect((await call('other', b, '', { action: 'save-resource', id: alina.id, name: 'X', active: true, ...alina.schedule, services: [] })).status).toBe(404)
    expect((await call('other', b, '', { action: 'save-resource', name: 'X', active: true, ...alina.schedule, services: [pedicure.id] })).body.error).toBe('invalid')
    expect((await call('other', b, 'section=resources')).body.zones).toHaveLength(0)
    expect((await service('Педикюр')).name.uk).toBe('Педикюр')
  })
})

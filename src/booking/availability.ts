import type { PayloadRequest } from 'payload'
import { format } from 'date-fns'
import type { TenantLanguage } from '@/site/sitePaths'
import type { Booking, Tenant } from '@/payload-types'
import { getCatalogResources, loadCatalog } from './catalog'
import { toMinorUnits } from './money'
import { publishedCatalogPlacement } from './pageCatalog'
import { civilClock, civilDate, parseCivilDate } from './utils/civilTime'
import { generateAvailableSlots, generateServiceSlots, type ScheduleLike } from './utils/generateAvailableSlots'

export async function resolveBookingAvailability({
  req, tenantId, staff, resourceId, serviceId, catalogID, selection, language, organization: workspaceTenant, moving,
}: {
  req: PayloadRequest
  tenantId: number
  staff: boolean
  resourceId: number
  serviceId?: number
  catalogID?: string
  selection: string | Date
  language: TenantLanguage
  organization?: Pick<Tenant, 'timeZone' | 'currency'>
  moving?: Booking
}) {
  const access = { req, overrideAccess: !staff }
  const tenant = { equals: tenantId }
  const { docs: [resource] } = await req.payload.find({
    ...access, collection: 'resources', depth: 0, limit: 1,
    where: { tenant, id: { equals: resourceId }, active: { equals: true } },
  })
  if (!resource) return { error: 'resource not available', status: 404 } as const

  const catalog = serviceId ? await loadCatalog(req.payload, tenantId, language, req, !staff) : null
  const service = serviceId ? catalog?.get(serviceId) : null
  if (serviceId && (!service?.bookable || (!moving && !service.durationMinutes) ||
    !catalog || !getCatalogResources(service, catalog)?.includes(resourceId))) {
    return { error: 'service not available for this resource', status: 404 } as const
  }
  const placement = service && !staff ? await publishedCatalogPlacement(req, tenantId, language, service, catalogID) : undefined
  if (service && !staff && !placement) {
    return { error: 'service not available in the published catalog', status: 404 } as const
  }

  const organization = workspaceTenant ?? (service
    ? await req.payload.findByID({ collection: 'tenants', id: tenantId, req, depth: 0 })
    : null)
  const timeZone = organization?.timeZone ?? 'Europe/Kyiv'
  const date = typeof selection === 'string' ? selection
    : organization ? civilDate(selection, timeZone) : format(selection, 'yyyy-MM-dd')
  const day = parseCivilDate(date)
  if (!day) return { error: 'invalid date', status: 400 } as const

  const { docs: [scheduleDoc] } = await req.payload.find({
    ...access, collection: 'schedules', depth: 0, limit: 1,
    where: { tenant, resource: { equals: resourceId } },
  })
  if (!scheduleDoc) return { slots: [], schedule: null, snapshot: null }
  const schedule: ScheduleLike = scheduleDoc
  const clock = organization && civilClock(day, timeZone)
  const localDay = new Date(`${date}T00:00:00`)
  const nextLocalDay = new Date(localDay)
  nextLocalDay.setDate(nextLocalDay.getDate() + 1)
  const dayStart = clock ? clock.boundary(0) : localDay
  const dayEnd = clock ? clock.boundary(1440) : nextLocalDay
  if (!dayStart || !dayEnd) return { slots: [], schedule, snapshot: null }

  const { docs: bookings } = await req.payload.find({
    ...access, collection: 'bookings', depth: 0, pagination: false,
    where: {
      tenant, resource: { equals: resourceId }, status: { in: ['pending', 'confirmed'] },
      ...(moving && { id: { not_equals: moving.id } }),
      startTime: { less_than: dayEnd.toISOString() },
      or: [
        { endTime: { greater_than: dayStart.toISOString() } },
        { occupiedUntil: { greater_than: dayStart.toISOString() } },
      ],
    },
  })
  const taken = bookings.map((booking) => ({
    start: new Date(booking.startTime),
    end: new Date(booking.occupiedUntil ?? booking.endTime),
  }))

  if (moving && clock) {
    const duration = (Date.parse(moving.endTime) - Date.parse(moving.startTime)) / 60_000
    const buffer = moving.serviceSnapshot?.bufferMinutes ?? 0
    const scheduleBuffer = Math.max(0, schedule.bufferBetweenSlots ?? 0)
    const serviceBooking = Boolean(moving.serviceSnapshot?.serviceId)
    if (serviceBooking && scheduleBuffer > buffer) {
      return { error: 'resource requires a larger buffer', status: 409 } as const
    }
    const step = schedule.slotDuration + (serviceBooking ? 0 : scheduleBuffer)
    return { slots: generateServiceSlots(schedule, day, clock, duration, buffer, taken, step), schedule, snapshot: null }
  }

  if (service && organization && clock && service.durationMinutes) {
    const bufferMinutes = Math.max(0, service.bufferMinutes ?? 0, schedule.bufferBetweenSlots ?? 0)
    const currency = organization.currency ?? 'UAH'
    const snapshot = {
      serviceId: service.id, name: service.name,
      price: staff ? (service.price ?? null) : toMinorUnits(placement?.price, currency),
      currency, durationMinutes: service.durationMinutes, bufferMinutes,
    }
    return { slots: generateServiceSlots(schedule, day, clock, snapshot.durationMinutes, bufferMinutes, taken), schedule, snapshot }
  }
  if (workspaceTenant && clock) {
    const step = schedule.slotDuration + Math.max(0, schedule.bufferBetweenSlots ?? 0)
    return { slots: generateServiceSlots(schedule, day, clock, schedule.slotDuration, 0, taken, step), schedule, snapshot: null }
  }
  return { slots: generateAvailableSlots(schedule, localDay, taken), schedule, snapshot: null }
}

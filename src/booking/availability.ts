import type { PayloadRequest } from 'payload'
import { format } from 'date-fns'
import type { TenantLanguage } from '@/site/sitePaths'
import { getCatalogResources, loadCatalog } from './catalog'
import { civilClock, civilDate, parseCivilDate } from './utils/civilTime'
import { generateAvailableSlots, generateServiceSlots, type ScheduleLike } from './utils/generateAvailableSlots'

export async function resolveBookingAvailability({
  req, tenantId, staff, resourceId, serviceId, selection, language,
}: {
  req: PayloadRequest
  tenantId: number
  staff: boolean
  resourceId: number
  serviceId?: number
  selection: string | Date
  language: TenantLanguage
}) {
  const access = { req, overrideAccess: !staff }
  const tenant = { equals: tenantId }
  const { docs: [resource] } = await req.payload.find({
    ...access, collection: 'resources', depth: 0, limit: 1,
    where: { tenant, id: { equals: resourceId }, active: { equals: true } },
  })
  if (!resource) return { error: 'resource not available', status: 404 } as const

  const catalog = serviceId ? await loadCatalog(req.payload, tenantId, language, req) : null
  const service = serviceId ? catalog?.get(serviceId) : null
  if (serviceId && (!service?.bookable || service.price == null || !service.durationMinutes ||
    !catalog || !getCatalogResources(service, catalog)?.includes(resourceId))) {
    return { error: 'service not available for this resource', status: 404 } as const
  }

  const organization = service
    ? await req.payload.findByID({ collection: 'tenants', id: tenantId, req, depth: 0 })
    : null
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
  const schedule = scheduleDoc as ScheduleLike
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

  if (service && organization && clock && service.durationMinutes && service.price != null) {
    const bufferMinutes = Math.max(0, service.bufferMinutes ?? 0, schedule.bufferBetweenSlots ?? 0)
    const snapshot = {
      serviceId: service.id, name: service.name, price: service.price,
      currency: organization.currency ?? 'UAH', durationMinutes: service.durationMinutes, bufferMinutes,
    }
    return { slots: generateServiceSlots(schedule, day, clock, snapshot.durationMinutes, bufferMinutes, taken), schedule, snapshot }
  }
  return { slots: generateAvailableSlots(schedule, localDay, taken), schedule, snapshot: null }
}

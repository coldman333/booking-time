import type { PayloadRequest } from 'payload'
import type { TenantLanguage } from '@/site/sitePaths'
import type { Booking, Tenant } from '@/payload-types'
import { getCatalogResources, loadCatalog } from './catalog'
import { toMinorUnits } from './money'
import { publishedCatalogPlacement } from './pageCatalog'
import { civilClock, civilDate, parseCivilDate } from './utils/civilTime'
import { generateServiceSlots, type ScheduleLike, type SlotRange } from './utils/generateAvailableSlots'

/** Slots in a row a visitor may take without choosing a service. */
export const MAX_SLOTS_WITHOUT_SERVICE = 3

export interface AvailableSlot extends SlotRange {
  /** Without a service: where the visit ends when it takes one, two or three slots. */
  ends?: Date[]
}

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

  const organization = workspaceTenant ??
    await req.payload.findByID({ collection: 'tenants', id: tenantId, req, depth: 0 })
  const timeZone = organization.timeZone ?? 'Europe/Kyiv'
  const date = typeof selection === 'string' ? selection : civilDate(selection, timeZone)
  const day = parseCivilDate(date)
  if (!day) return { error: 'invalid date', status: 400 } as const

  const { docs: [scheduleDoc] } = await req.payload.find({
    ...access, collection: 'schedules', depth: 0, limit: 1,
    where: { tenant, resource: { equals: resourceId } },
  })
  if (!scheduleDoc) return { slots: [] as AvailableSlot[], units: [], schedule: null, snapshot: null }
  const schedule: ScheduleLike = scheduleDoc
  const clock = civilClock(day, timeZone)
  const dayStart = clock.boundary(0)
  const dayEnd = clock.boundary(1440)
  if (!dayStart || !dayEnd) return { slots: [] as AvailableSlot[], units: [], schedule, snapshot: null }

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
  const scheduleBuffer = Math.max(0, schedule.bufferBetweenSlots ?? 0)
  // The gap set on the schedule also spaces the times on offer and follows every booking.
  const step = schedule.slotDuration + scheduleBuffer
  const taken = bookings.map((booking) => ({
    start: new Date(booking.startTime),
    end: new Date(Math.max(
      Date.parse(booking.occupiedUntil ?? booking.endTime),
      Date.parse(booking.endTime) + scheduleBuffer * 60_000,
    )),
  }))

  const visits = (duration: number, buffer = 0): AvailableSlot[] =>
    generateServiceSlots(schedule, day, clock, duration, buffer, taken, step)
  // Every free slot of the zone, including those too short for the chosen service.
  const units = visits(schedule.slotDuration)

  if (moving) {
    const duration = (Date.parse(moving.endTime) - Date.parse(moving.startTime)) / 60_000
    const buffer = moving.serviceSnapshot?.bufferMinutes ?? 0
    const serviceBooking = Boolean(moving.serviceSnapshot?.serviceId)
    if (serviceBooking && scheduleBuffer > buffer) {
      return { error: 'resource requires a larger buffer', status: 409 } as const
    }
    return { slots: visits(duration, buffer), units, schedule, snapshot: null }
  }

  if (service?.durationMinutes) {
    const bufferMinutes = Math.max(0, service.bufferMinutes ?? 0, scheduleBuffer)
    const currency = organization.currency ?? 'UAH'
    const snapshot = {
      serviceId: service.id, name: service.name,
      price: staff ? (service.price ?? null) : toMinorUnits(placement?.price, currency),
      currency, durationMinutes: service.durationMinutes, bufferMinutes,
    }
    return { slots: visits(snapshot.durationMinutes, bufferMinutes), units, schedule, snapshot }
  }
  if (workspaceTenant) return { slots: units, units, schedule, snapshot: null }

  const ends = new Map(units.map(({ start, end }) => [+start, [end]]))
  for (let count = 2; count <= MAX_SLOTS_WITHOUT_SERVICE; count++) {
    for (const { start, end } of visits(count * schedule.slotDuration + (count - 1) * scheduleBuffer)) {
      ends.get(+start)?.push(end)
    }
  }
  return { slots: units.map((slot) => ({ ...slot, ends: ends.get(+slot.start) })), units, schedule, snapshot: null }
}

import type { Endpoint } from 'payload'
import { startOfDay } from 'date-fns'

import { getBookingTenant } from '../requestTenant'
import { generateAvailableSlots, type SlotRange } from '../utils/generateAvailableSlots'

export const availableSlotsEndpoint: Endpoint = {
  path: '/booking/available-slots',
  method: 'get',
  handler: async (req) => {
    const tenant = await getBookingTenant(req)
    if (!tenant) return Response.json({ error: 'tenant not found' }, { status: 404 })
    const responseOptions = { headers: { 'Cache-Control': 'no-store' } }
    const scope = { tenant: { equals: tenant.tenantId } }
    const access = { req, overrideAccess: !tenant.staff }

    const url = req.url ? new URL(req.url, 'http://localhost') : null
    const resourceId = Number(url?.searchParams.get('resource'))
    const dateParam = url?.searchParams.get('date')

    if (!Number.isSafeInteger(resourceId) || resourceId < 1) {
      return Response.json({ error: 'resource is required' }, { status: 400 })
    }
    if (!dateParam) {
      return Response.json({ error: 'date is required (YYYY-MM-DD)' }, { status: 400 })
    }

    const day = new Date(`${dateParam}T00:00:00`)
    if (Number.isNaN(day.getTime())) {
      return Response.json({ error: 'invalid date' }, { status: 400 })
    }

    const resources = await req.payload.find({
      ...access,
      collection: 'resources',
      where: { ...scope, id: { equals: resourceId }, active: { equals: true } },
      limit: 1,
      depth: 0,
    })

    if (!resources.docs.length) {
      return Response.json({ error: 'resource not available' }, { status: 404 })
    }

    const schedules = await req.payload.find({
      ...access,
      collection: 'schedules',
      where: { ...scope, resource: { equals: resourceId } },
      limit: 1,
      depth: 0,
    })

    const schedule = schedules.docs[0] as Parameters<typeof generateAvailableSlots>[0] | undefined

    if (!schedule) {
      return Response.json({ slots: [] }, responseOptions)
    }

    const dayStart = startOfDay(day)
    const dayEnd = new Date(dayStart)
    dayEnd.setDate(dayEnd.getDate() + 1)

    const bookings = await req.payload.find({
      ...access,
      collection: 'bookings',
      where: {
        ...scope,
        and: [
          { resource: { equals: resourceId } },
          { startTime: { greater_than_equal: dayStart.toISOString() } },
          { startTime: { less_than: dayEnd.toISOString() } },
          { status: { in: ['pending', 'confirmed'] } },
        ],
      },
      pagination: false,
      depth: 0,
    })

    const taken: SlotRange[] = bookings.docs.map((booking) => ({
      start: new Date(booking.startTime),
      end: new Date(booking.endTime),
    }))

    const slots = generateAvailableSlots(schedule, day, taken)

    return Response.json({
      slots: slots.map((s) => ({
        start: s.start.toISOString(),
        end: s.end.toISOString(),
      })),
    }, responseOptions)
  },
}

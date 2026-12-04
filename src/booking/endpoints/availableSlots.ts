import type { Endpoint } from 'payload'
import { startOfDay } from 'date-fns'

import { generateAvailableSlots, type SlotRange } from '../utils/generateAvailableSlots'

export const availableSlotsEndpoint: Endpoint = {
  path: '/booking/available-slots',
  method: 'get',
  handler: async (req) => {
    const url = req.url ? new URL(req.url, 'http://localhost') : null
    const resourceParam = url?.searchParams.get('resource')
    const dateParam = url?.searchParams.get('date')

    if (!resourceParam) {
      return Response.json({ error: 'resource is required' }, { status: 400 })
    }
    if (!dateParam) {
      return Response.json({ error: 'date is required (YYYY-MM-DD)' }, { status: 400 })
    }

    const day = new Date(`${dateParam}T00:00:00`)
    if (Number.isNaN(day.getTime())) {
      return Response.json({ error: 'invalid date' }, { status: 400 })
    }

    const resource = await req.payload.findByID({
      collection: 'resources',
      id: resourceParam,
      depth: 0,
    })

    if (!resource || !(resource as { active?: boolean }).active) {
      return Response.json({ error: 'resource not available' }, { status: 404 })
    }

    const schedules = await req.payload.find({
      collection: 'schedules',
      where: { resource: { equals: resourceParam } },
      limit: 1,
      depth: 0,
    })

    const schedule = schedules.docs[0] as
      | (Parameters<typeof generateAvailableSlots>[0] & { id: string | number })
      | undefined

    if (!schedule) {
      return Response.json({ slots: [] })
    }

    const dayStart = startOfDay(day)
    const dayEnd = new Date(dayStart)
    dayEnd.setDate(dayEnd.getDate() + 1)

    const bookings = await req.payload.find({
      collection: 'bookings',
      where: {
        and: [
          { resource: { equals: resourceParam } },
          { startTime: { greater_than: dayStart.toISOString() } },
          { startTime: { less_than: dayEnd.toISOString() } },
          { status: { in: ['pending', 'confirmed'] } },
        ],
      },
      limit: 500,
      depth: 0,
    })

    const taken: SlotRange[] = bookings.docs.map((b) => {
      const booking = b as { startTime: string; endTime: string }
      return { start: new Date(booking.startTime), end: new Date(booking.endTime) }
    })

    const slots = generateAvailableSlots(schedule, day, taken)

    return Response.json({
      slots: slots.map((s) => ({
        start: s.start.toISOString(),
        end: s.end.toISOString(),
      })),
    })
  },
}

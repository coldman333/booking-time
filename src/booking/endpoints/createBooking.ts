import type { Endpoint } from 'payload'
import { APIError } from 'payload'
import { addMinutes } from 'date-fns'

import { calculateExpiresAt } from '../utils/calculateExpiresAt'
import { generateAvailableSlots, type SlotRange } from '../utils/generateAvailableSlots'
import type { BookingSettingsShape, CreatedBy, PendingExpirationConfig } from '../types'

const loadPendingExpiration = async (req: Endpoint['handler'] extends (r: infer R) => unknown ? R : never): Promise<PendingExpirationConfig> => {
  const settings = (await req.payload.findGlobal({
    slug: 'booking-settings',
    depth: 0,
  })) as BookingSettingsShape | null
  return (
    settings?.pendingExpiration ?? { enabled: true, hours: 4, respectBusinessHours: true }
  )
}

const loadSchedule = async (req: any, resourceId: string) => {
  const result = await req.payload.find({
    collection: 'schedules',
    where: { resource: { equals: resourceId } },
    limit: 1,
    depth: 0,
  })
  return result.docs[0] as Parameters<typeof generateAvailableSlots>[0] | undefined
}

export const createBookingEndpoint: Endpoint = {
  path: '/booking',
  method: 'post',
  handler: async (req) => {
    const body = (await req.json?.()) as {
      resource?: string
      startTime?: string
      customer?: { email?: string; name?: string; phone?: string }
      endTime?: string
    } | null

    if (!body?.resource || !body.startTime || !body.customer?.email) {
      return Response.json({ error: 'resource, startTime, customer.email required' }, { status: 400 })
    }

    const isAdmin = Boolean(req.user)
    const createdBy: CreatedBy = isAdmin ? 'admin' : 'customer'

    const startTime = new Date(body.startTime)
    if (Number.isNaN(startTime.getTime())) {
      return Response.json({ error: 'invalid startTime' }, { status: 400 })
    }

    const schedules = await req.payload.find({
      collection: 'schedules',
      where: { resource: { equals: body.resource } },
      limit: 1,
      depth: 0,
    })
    const schedule = schedules.docs[0] as Parameters<typeof generateAvailableSlots>[0] | undefined
    if (!schedule) {
      return Response.json({ error: 'no schedule for resource' }, { status: 400 })
    }

    const endTime = body.endTime
      ? new Date(body.endTime)
      : addMinutes(startTime, schedule.slotDuration)

    const day = new Date(startTime)
    day.setHours(0, 0, 0, 0)
    const dayEnd = new Date(day)
    dayEnd.setDate(dayEnd.getDate() + 1)

    const existing = await req.payload.find({
      collection: 'bookings',
      where: {
        and: [
          { resource: { equals: body.resource } },
          { startTime: { greater_than: day.toISOString() } },
          { startTime: { less_than: dayEnd.toISOString() } },
          { status: { in: ['pending', 'confirmed'] } },
        ],
      },
      limit: 500,
      depth: 0,
    })

    const taken: SlotRange[] = existing.docs.map((b) => {
      const booking = b as { startTime: string; endTime: string }
      return { start: new Date(booking.startTime), end: new Date(booking.endTime) }
    })

    const isAvailable = generateAvailableSlots(schedule, day, taken).some(
      (s) => s.start.getTime() === startTime.getTime() && s.end.getTime() === endTime.getTime(),
    )
    if (!isAvailable) {
      return Response.json({ error: 'slot unavailable' }, { status: 409 })
    }

    const customers = await req.payload.find({
      collection: 'customers',
      where: { email: { equals: body.customer!.email!.toLowerCase() } },
      limit: 1,
      depth: 0,
    })

    let customerId: string | number
    if (customers.docs[0]) {
      customerId = (customers.docs[0] as { id: string | number }).id
    } else {
      const created = await req.payload.create({
        collection: 'customers',
        data: {
          email: body.customer!.email!.toLowerCase(),
          name: body.customer?.name,
          phone: body.customer?.phone,
        },
      })
      customerId = created.id
    }

    let expiresAt: Date | null = null
    let status: 'pending' | 'confirmed' = 'pending'
    if (createdBy === 'admin') {
      status = 'confirmed'
    } else {
      const cfg = await loadPendingExpiration(req as never)
      if (cfg.enabled) {
        const sched = await loadSchedule(req, body.resource)
        expiresAt = calculateExpiresAt(new Date(), cfg.hours, sched ?? { weeklyHours: [], exceptions: [] }, cfg.respectBusinessHours)
      }
    }

    try {
      const booking = await req.payload.create({
        collection: 'bookings',
        data: {
          resource: body.resource as unknown as number,
          customer: customerId as unknown as number,
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          status,
          createdBy,
          expiresAt: expiresAt?.toISOString() ?? null,
        },
      })
      return Response.json({ booking }, { status: 201 })
    } catch (err) {
      const message = (err as Error)?.message ?? ''
      if (message.includes('duplicate') || (err as { code?: string })?.code === '23505') {
        return Response.json({ error: 'slot already booked' }, { status: 409 })
      }
      req.payload.logger.error({ err }, 'create booking failed')
      console.log('booking failed error message', message)
      return Response.json({ error: 'booking failed' }, { status: 500 })
    }
  },
}

import { APIError, type Endpoint } from 'payload'
import { addMinutes } from 'date-fns'

import { getBookingTenant, withBookingTenantTransaction } from '../requestTenant'
import { calculateExpiresAt } from '../utils/calculateExpiresAt'
import { defaultPendingExpiration } from '../utils/defaults'
import { generateAvailableSlots, type SlotRange } from '../utils/generateAvailableSlots'

export const createBookingEndpoint: Endpoint = {
  path: '/booking',
  method: 'post',
  handler: async (req) => {
    const tenant = await getBookingTenant(req)
    if (!tenant) return Response.json({ error: 'tenant not found' }, { status: 404 })
    const scope = { tenant: { equals: tenant.tenantId } }

    const body = (await req.json?.()) as {
      resource?: number | string
      startTime?: string
      customer?: { email?: string; name?: string; phone?: string }
      endTime?: string
    } | null

    const resourceId = typeof body?.resource === 'number' || typeof body?.resource === 'string'
      ? Number(body.resource)
      : NaN
    const email = typeof body?.customer?.email === 'string'
      ? body.customer.email.toLowerCase().trim()
      : ''
    if (!Number.isSafeInteger(resourceId) || resourceId < 1 || typeof body?.startTime !== 'string' || !email) {
      return Response.json({ error: 'resource, startTime, customer.email required' }, { status: 400 })
    }

    const startTime = new Date(body.startTime)
    if (Number.isNaN(startTime.getTime())) {
      return Response.json({ error: 'invalid startTime' }, { status: 400 })
    }

    try {
      return await withBookingTenantTransaction(req.payload, tenant.tenantId, async (req) => {
        const access = { req, overrideAccess: !tenant.staff }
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
          return Response.json({ error: 'no schedule for resource' }, { status: 400 })
        }

        const endTime = typeof body.endTime === 'string'
          ? new Date(body.endTime)
          : addMinutes(startTime, schedule.slotDuration)

        const day = new Date(startTime)
        day.setHours(0, 0, 0, 0)
        const dayEnd = new Date(day)
        dayEnd.setDate(dayEnd.getDate() + 1)

        const existing = await req.payload.find({
          ...access,
          collection: 'bookings',
          where: {
            and: [
              scope,
              { resource: { equals: resourceId } },
              { startTime: { greater_than_equal: day.toISOString() } },
              { startTime: { less_than: dayEnd.toISOString() } },
              { status: { in: ['pending', 'confirmed'] } },
            ],
          },
          pagination: false,
          depth: 0,
        })

        const taken: SlotRange[] = existing.docs.map((booking) => ({
          start: new Date(booking.startTime),
          end: new Date(booking.endTime),
        }))

        const isAvailable = generateAvailableSlots(schedule, day, taken).some(
          (s) => s.start.getTime() === startTime.getTime() && s.end.getTime() === endTime.getTime(),
        )
        if (!isAvailable) {
          return Response.json({ error: 'slot unavailable' }, { status: 409 })
        }

        const customers = await req.payload.find({
          ...access,
          collection: 'customers',
          where: { ...scope, email: { equals: email } },
          limit: 1,
          depth: 0,
        })

        const customer = customers.docs[0] ?? await req.payload.create({
          ...access,
          collection: 'customers',
          data: {
            tenant: tenant.tenantId,
            email,
            name: typeof body.customer?.name === 'string' ? body.customer.name : undefined,
            phone: typeof body.customer?.phone === 'string' ? body.customer.phone : undefined,
          },
          depth: 0,
        })

        let expiresAt: Date | null = null
        if (!tenant.staff) {
          const { docs } = await req.payload.find({
            ...access,
            collection: 'booking-settings',
            where: scope,
            limit: 1,
            depth: 0,
          })
          const config = docs[0]?.pendingExpiration
          if (config?.enabled ?? defaultPendingExpiration.enabled) {
            expiresAt = calculateExpiresAt(
              new Date(),
              config?.hours ?? defaultPendingExpiration.hours,
              schedule,
              config?.respectBusinessHours ?? defaultPendingExpiration.respectBusinessHours,
            )
          }
        }

        const booking = await req.payload.create({
          ...access,
          collection: 'bookings',
          depth: 0,
          data: {
            tenant: tenant.tenantId,
            resource: resourceId,
            customer: customer.id,
            startTime: startTime.toISOString(),
            endTime: endTime.toISOString(),
            status: tenant.staff ? 'confirmed' : 'pending',
            createdBy: tenant.staff ? 'admin' : 'customer',
            expiresAt: expiresAt?.toISOString() ?? null,
          },
        })
        return Response.json({ booking }, { status: 201 })
      }, tenant.staff ? req : undefined)
    } catch (err) {
      const message = (err as Error)?.message ?? ''
      if (message.includes('duplicate') || (err as { code?: string })?.code === '23505') {
        return Response.json({ error: 'slot already booked' }, { status: 409 })
      }
      if (err instanceof APIError && err.status < 500) {
        return Response.json({ error: err.isPublic ? err.message : 'booking failed' }, { status: err.status })
      }
      req.payload.logger.error({ err }, 'create booking failed')
      return Response.json({ error: 'booking failed' }, { status: 500 })
    }
  },
}

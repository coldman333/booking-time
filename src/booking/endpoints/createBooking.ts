import { APIError, type Endpoint } from 'payload'

import { getBookingTenant, withBookingTenantTransaction } from '../requestTenant'
import { calculateExpiresAt } from '../utils/calculateExpiresAt'
import { defaultPendingExpiration } from '../utils/defaults'
import { resolveBookingAvailability } from '../availability'

export const createBookingEndpoint: Endpoint = {
  path: '/booking',
  method: 'post',
  handler: async (req) => {
    const tenant = await getBookingTenant(req)
    if (!tenant) return Response.json({ error: 'tenant not found' }, { status: 404 })
    const scope = { tenant: { equals: tenant.tenantId } }

    const body = (await req.json?.()) as {
      resource?: number | string
      service?: number | string
      language?: string
      startTime?: string
      customer?: { email?: string; name?: string; phone?: string }
      endTime?: string
    } | null

    const resourceId = typeof body?.resource === 'number' || typeof body?.resource === 'string'
      ? Number(body.resource)
      : NaN
    const serviceId = body?.service === undefined ? undefined
      : typeof body.service === 'number' || typeof body.service === 'string' ? Number(body.service) : NaN
    if (serviceId !== undefined && (!Number.isSafeInteger(serviceId) || serviceId < 1)) {
      return Response.json({ error: 'invalid service' }, { status: 400 })
    }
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
        const result = await resolveBookingAvailability({
          ...tenant, req, resourceId, serviceId, selection: startTime, language: body.language === 'en' ? 'en' : 'uk',
        })
        if ('error' in result) return Response.json({ error: result.error }, { status: result.status })
        const { schedule, slots, snapshot } = result
        if (!schedule) return Response.json({ error: 'no schedule for resource' }, { status: 400 })
        const slot = slots.find(({ start, end }) =>
          +start === +startTime && (snapshot || typeof body.endTime !== 'string' || +end === +new Date(body.endTime)),
        )
        if (!slot) return Response.json({ error: 'slot unavailable' }, { status: 409 })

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
          context: { bookingServiceSnapshot: snapshot },
          depth: 0,
          data: {
            tenant: tenant.tenantId,
            resource: resourceId,
            customer: customer.id,
            startTime: startTime.toISOString(),
            endTime: slot.end.toISOString(),
            status: tenant.staff ? 'confirmed' : 'pending',
            createdBy: tenant.staff ? 'admin' : 'customer',
            expiresAt: expiresAt?.toISOString() ?? null,
          },
        })
        return Response.json({ booking }, { status: 201 })
      }, tenant.staff ? req : undefined)
    } catch (err) {
      const message = (err as Error)?.message ?? ''
      const { code, cause } = err as { code?: string; cause?: { code?: string } }
      if (message.includes('duplicate') || [code, cause?.code].some((value) => value === '23505' || value === '23P01')) {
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

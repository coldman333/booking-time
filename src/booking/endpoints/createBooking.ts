import { APIError, type Endpoint, type PayloadRequest } from 'payload'
import type { Tenant } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'

import { getBookingTenant, withBookingTenantTransaction } from '../requestTenant'
import { calculateExpiresAt } from '../utils/calculateExpiresAt'
import { defaultPendingExpiration } from '../utils/defaults'
import { resolveBookingAvailability } from '../availability'
import { customerTelegramURL } from '@/telegram/links'

export const createBookingEndpoint: Endpoint = {
  path: '/booking',
  method: 'post',
  handler: async (req) => {
    const tenant = await getBookingTenant(req)
    if (!tenant) return Response.json({ error: 'tenant not found' }, { status: 404 })

    const body = (await req.json?.()) as {
      resource?: number | string
      service?: number | string
      catalog?: string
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
    const catalogID = body?.catalog
    if (catalogID !== undefined && (typeof catalogID !== 'string' || !/^[\w-]{1,64}$/.test(catalogID))) {
      return Response.json({ error: 'invalid catalog' }, { status: 400 })
    }
    const email = typeof body?.customer?.email === 'string'
      ? body.customer.email.toLowerCase().trim()
      : ''
    if (!Number.isSafeInteger(resourceId) || resourceId < 1 || typeof body?.startTime !== 'string' || !email) {
      return Response.json({ error: 'resource, startTime, customer.email required' }, { status: 400 })
    }

    const phone = typeof body.customer?.phone === 'string' ? body.customer.phone.trim() : ''
    if (!tenant.staff && phone.replace(/\D/g, '').length < 9) {
      return Response.json({ error: 'customer.phone required' }, { status: 400 })
    }

    const startTime = new Date(body.startTime)
    if (Number.isNaN(startTime.getTime())) {
      return Response.json({ error: 'invalid startTime' }, { status: 400 })
    }

    const language = body.language === 'en' ? 'en' : 'uk'
    try {
      const { booking } = await createBooking(req, {
        ...tenant, resourceId, serviceId, catalogID, startTime, email, endTime: body.endTime,
        name: typeof body.customer?.name === 'string' ? body.customer.name : undefined,
        phone: phone || undefined,
        language,
      })
      const telegramURL = tenant.staff ? undefined
        : await customerTelegramURL(req.payload, tenant.tenantId, booking.id, language)
      return Response.json({ booking, telegramURL }, { status: 201 })
    } catch (err) {
      const failure = bookingFailure(req, err)
      return Response.json({ error: failure.error }, { status: failure.status })
    }
  },
}

export function isBookingConflict(error: unknown) {
  const { message, code, cause } = (error ?? {}) as {
    message?: string
    code?: string
    cause?: { code?: string }
  }
  return message?.includes('duplicate') || [code, cause?.code].some(
    (value) => value === '23505' || value === '23P01',
  )
}

export async function createBooking(req: PayloadRequest, {
  tenantId, staff, resourceId, serviceId, catalogID, startTime, endTime, email, name, phone, customerId, language, organization,
}: {
  tenantId: number
  staff: boolean
  resourceId: number
  serviceId?: number
  catalogID?: string
  startTime: Date
  endTime?: string
  email?: string
  name?: string
  phone?: string
  customerId?: number
  language: TenantLanguage
  organization?: Pick<Tenant, 'timeZone' | 'currency'>
}) {
  const scope = { tenant: { equals: tenantId } }
  return withBookingTenantTransaction(req.payload, tenantId, async (req) => {
    const access = { req, overrideAccess: !staff }
    const result = await resolveBookingAvailability({
      tenantId, staff, req, resourceId, serviceId, catalogID, selection: startTime, language, organization,
    })
    if ('error' in result && result.error) throw new APIError(result.error, result.status, undefined, true)
    const { schedule, slots, snapshot } = result
    if (!schedule) throw new APIError('no schedule for resource', 400, undefined, true)
    const slot = slots.find(({ start }) => +start === +startTime)
    const end = snapshot || typeof endTime !== 'string' ? slot?.end
      : (slot?.ends ?? (slot ? [slot.end] : [])).find((option) => +option === +new Date(endTime))
    if (!end) throw new APIError('slot unavailable', 409, undefined, true)

    const customers = await req.payload.find({
      ...access,
      collection: 'customers',
      where: { ...scope, ...(customerId ? { id: { equals: customerId } } : { email: { equals: email } }) },
      limit: 1,
      depth: 0,
    })

    if (!email && !customers.docs.length) throw new APIError('customer not found', 404, undefined, true)
    const customer = customers.docs[0] ?? await req.payload.create({
      ...access,
      collection: 'customers',
      data: {
        tenant: tenantId,
        email: email ?? '',
        name,
        phone,
      },
      depth: 0,
    })

    let expiresAt: Date | null = null
    if (!staff) {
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
        tenant: tenantId,
        resource: resourceId,
        customer: customer.id,
        startTime: startTime.toISOString(),
        endTime: end.toISOString(),
        status: staff ? 'confirmed' : 'pending',
        createdBy: staff ? 'admin' : 'customer',
        // The workspace language belongs to the team, not to the customer.
        language: staff ? 'uk' : language,
        expiresAt: expiresAt?.toISOString() ?? null,
      },
    })
    return { booking, customer }
  }, staff ? req : undefined)
}

export function bookingFailure(req: PayloadRequest, err: unknown) {
  if (isBookingConflict(err)) return { error: 'slot already booked', status: 409 }
  if (err instanceof APIError && err.status < 500) {
    return { error: err.isPublic ? err.message : 'booking failed', status: err.status }
  }
  req.payload.logger.error({ err }, 'booking operation failed')
  return { error: 'booking failed', status: 500 }
}

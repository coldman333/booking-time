import type { Endpoint } from 'payload'
import { resolveBookingAvailability } from '../availability'
import { getBookingTenant } from '../requestTenant'

export const availableSlotsEndpoint: Endpoint = {
  path: '/booking/available-slots',
  method: 'get',
  handler: async (req) => {
    const tenant = await getBookingTenant(req)
    if (!tenant) return Response.json({ error: 'tenant not found' }, { status: 404 })
    const params = req.url ? new URL(req.url, 'http://localhost').searchParams : new URLSearchParams()
    const resourceId = Number(params.get('resource'))
    const serviceId = params.has('service') ? Number(params.get('service')) : undefined
    const catalogID = params.get('catalog') ?? undefined
    const date = params.get('date')
    if (!Number.isSafeInteger(resourceId) || resourceId < 1 || !date || (catalogID !== undefined && !/^[\w-]{1,64}$/.test(catalogID)) ||
      (serviceId !== undefined && (!Number.isSafeInteger(serviceId) || serviceId < 1))) {
      return Response.json({ error: 'invalid resource, service or date' }, { status: 400 })
    }
    const result = await resolveBookingAvailability({
      ...tenant, req, resourceId, serviceId, catalogID, selection: date, language: params.get('language') === 'en' ? 'en' : 'uk',
    })
    if ('error' in result) return Response.json({ error: result.error }, { status: result.status })
    return Response.json({ slots: result.slots }, { headers: { 'Cache-Control': 'no-store' } })
  },
}

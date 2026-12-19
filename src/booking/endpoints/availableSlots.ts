import type { Endpoint } from 'payload'
import { resolveBookingAvailability } from '../availability'
import { getBookingTenant } from '../requestTenant'
import { parseCivilDate } from '../utils/civilTime'

const NEAREST_DAYS = 14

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
    const availability = (selection: string) => resolveBookingAvailability({
      ...tenant, req, resourceId, serviceId, catalogID, selection, language: params.get('language') === 'en' ? 'en' : 'uk',
    })
    const headers = { 'Cache-Control': 'no-store' }
    const result = await availability(date)
    if ('error' in result) return Response.json({ error: result.error }, { status: result.status })
    if (params.get('nearest') !== '1') return Response.json({ slots: result.slots, units: result.units }, { headers })

    // Find the first day with free time; with none, stay on the requested day.
    if (!result.slots.length && result.schedule) {
      const first = parseCivilDate(date)
      for (let offset = 1; first && offset < NEAREST_DAYS; offset++) {
        const day = new Date(+first + offset * 86_400_000).toISOString().slice(0, 10)
        const next = await availability(day)
        if (!('error' in next) && next.slots.length) return Response.json({ date: day, slots: next.slots, units: next.units }, { headers })
      }
    }
    return Response.json({ date, slots: result.slots, units: result.units }, { headers })
  },
}

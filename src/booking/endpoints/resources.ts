import type { Endpoint } from 'payload'

import { getBookingTenant } from '../requestTenant'

export const resourcesEndpoint: Endpoint = {
  path: '/booking/resources',
  method: 'get',
  handler: async (req) => {
    const tenant = await getBookingTenant(req)
    if (!tenant) return Response.json({ error: 'tenant not found' }, { status: 404 })

    const { docs } = await req.payload.find({
      collection: 'resources',
      req,
      overrideAccess: !tenant.staff,
      where: { tenant: { equals: tenant.tenantId }, active: { equals: true } },
      select: { name: true, description: true },
      pagination: false,
      depth: 0,
      sort: 'name',
    })

    return Response.json({ docs: docs.map(({ id, name, description }) => ({ id, name, description })) }, {
      headers: { 'Cache-Control': 'no-store' },
    })
  },
}

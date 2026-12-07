import type { Endpoint } from 'payload'

import { getPublicBookingTenant } from '../requestTenant'
import { extractBearerToken, verifyAccessTokenHash, verifyCustomerRefreshToken } from '../utils/tokens'

export const myBookingsEndpoint: Endpoint = {
  path: '/booking/my-bookings',
  method: 'get',
  handler: async (req) => {
    const tenant = await getPublicBookingTenant(req)
    if (!tenant) return Response.json({ error: 'tenant not found' }, { status: 404 })
    const scope = { tenant: { equals: tenant.tenantId } }

    const token = extractBearerToken(req.headers.get('authorization'))
    if (!token) {
      return Response.json({ error: 'missing authorization' }, { status: 401 })
    }

    const claims = await verifyCustomerRefreshToken(token, tenant.tenantId)
    if (!claims) {
      return Response.json({ error: 'invalid token' }, { status: 401 })
    }

    const { docs: [customer] } = await req.payload.find({
      collection: 'customers',
      showHiddenFields: true,
      where: { ...scope, id: { equals: claims.cid } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })

    const now = Date.now()
    let valid = false
    for (const entry of customer?.accessTokens ?? []) {
      if (new Date(entry.expiresAt).getTime() > now && await verifyAccessTokenHash(token, entry.tokenHash)) {
        valid = true
        break
      }
    }
    if (!valid) return Response.json({ error: 'token revoked' }, { status: 401 })

    const bookings = await req.payload.find({
      collection: 'bookings',
      where: { ...scope, customer: { equals: claims.cid } },
      sort: '-startTime',
      limit: 200,
      depth: 0,
      overrideAccess: true,
    })

    return Response.json({ bookings: bookings.docs }, {
      headers: { 'Cache-Control': 'no-store' },
    })
  },
}

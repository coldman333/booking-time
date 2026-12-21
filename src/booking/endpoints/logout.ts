import type { Endpoint } from 'payload'

import { getPublicBookingTenant, withBookingTenantTransaction } from '../requestTenant'
import { extractBearerToken, verifyAccessTokenHash, verifyCustomerRefreshToken } from '../utils/tokens'

export const logoutEndpoint: Endpoint = {
  path: '/booking/logout',
  method: 'post',
  handler: async (req) => {
    const tenant = await getPublicBookingTenant(req)
    if (!tenant) return Response.json({ error: 'tenant not found' }, { status: 404 })

    const token = extractBearerToken(req.headers.get('authorization'))
    if (!token) {
      return Response.json({ error: 'missing authorization' }, { status: 401 })
    }

    const claims = await verifyCustomerRefreshToken(token, tenant.tenantId)
    if (!claims) {
      return Response.json({ error: 'invalid token' }, { status: 401 })
    }

    return withBookingTenantTransaction(req.payload, tenant.tenantId, async (req) => {
      const where = { tenant: { equals: tenant.tenantId }, id: { equals: claims.cid } }
      const { docs: [customer] } = await req.payload.find({
        collection: 'customers',
        req,
        where,
        showHiddenFields: true,
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      if (!customer) return Response.json({ error: 'customer not found' }, { status: 404 })

      const accessTokens = customer.accessTokens ?? []
      const remaining = []
      for (const entry of accessTokens) {
        if (!await verifyAccessTokenHash(token, entry.tokenHash)) remaining.push(entry)
      }
      if (remaining.length < accessTokens.length) {
        const result = await req.payload.update({
          collection: 'customers',
          req,
          showHiddenFields: true,
          where,
          data: { accessTokens: remaining },
          depth: 0,
          overrideAccess: true,
        })
        if (!result.docs.length) throw new Error('Unable to revoke session')
      }

      return Response.json({ ok: true })
    })
  },
}

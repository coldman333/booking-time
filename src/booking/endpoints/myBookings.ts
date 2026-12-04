import type { Endpoint } from 'payload'

import { verifyAccessTokenHash, verifyCustomerRefreshToken, extractBearerToken } from '../utils/tokens'

export const myBookingsEndpoint: Endpoint = {
  path: '/booking/my-bookings',
  method: 'get',
  handler: async (req) => {
    const token = extractBearerToken(req.headers.get('authorization'))
    if (!token) {
      return Response.json({ error: 'missing authorization' }, { status: 401 })
    }

    const claims = await verifyCustomerRefreshToken(token)
    if (!claims) {
      return Response.json({ error: 'invalid token' }, { status: 401 })
    }

    const customer = (await req.payload.findByID({
      collection: 'customers',
      id: claims.cid,
    })) as { accessTokens?: { tokenHash: string; expiresAt: string }[] } | null

    if (!customer) {
      return Response.json({ error: 'customer not found' }, { status: 404 })
    }

    const matched = (customer.accessTokens ?? []).find(
      (t) => new Date(t.expiresAt).getTime() > Date.now(),
    )

    const valid = matched ? await verifyAccessTokenHash(token, matched.tokenHash) : false
    if (!valid) {
      return Response.json({ error: 'token revoked' }, { status: 401 })
    }

    const bookings = await req.payload.find({
      collection: 'bookings',
      where: { customer: { equals: claims.cid } },
      sort: '-startTime',
      limit: 200,
      depth: 0,
    })

    return Response.json({ bookings: bookings.docs })
  },
}

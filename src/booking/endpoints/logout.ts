import type { Endpoint } from 'payload'

import { hashAccessCode, verifyAccessTokenHash, verifyCustomerRefreshToken, extractBearerToken } from '../utils/tokens'

export const logoutEndpoint: Endpoint = {
  path: '/booking/logout',
  method: 'post',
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

    const remaining: { tokenHash: string; createdAt: string; expiresAt: string; lastUsedAt?: string; userAgent?: string }[] = []

    for (const t of customer.accessTokens ?? []) {
      const matches = await verifyAccessTokenHash(token, t.tokenHash)
      if (!matches) {
        const created = (t as { createdAt?: string }).createdAt ?? new Date().toISOString()
        remaining.push({ ...t, createdAt: created })
      }
    }

    await req.payload.update({
      collection: 'customers',
      id: claims.cid,
      data: { accessTokens: remaining },
    })

    return Response.json({ ok: true })
  },
}

export const _unused = { hashAccessCode }

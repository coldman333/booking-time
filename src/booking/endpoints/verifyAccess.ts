import type { Endpoint } from 'payload'

import { getPublicBookingTenant, withBookingTenantTransaction } from '../requestTenant'
import { hashAccessToken, issueCustomerRefreshToken, verifyAccessCode } from '../utils/tokens'

export const verifyAccessEndpoint: Endpoint = {
  path: '/booking/verify-access',
  method: 'post',
  handler: async (req) => {
    const tenant = await getPublicBookingTenant(req)
    if (!tenant) return Response.json({ error: 'tenant not found' }, { status: 404 })
    const scope = { tenant: { equals: tenant.tenantId } }

    const body = (await req.json?.()) as { email?: string; code?: string } | null
    const email = typeof body?.email === 'string' ? body.email.toLowerCase().trim() : ''
    const code = typeof body?.code === 'string' ? body.code.trim() : ''
    if (!email || !/^\d{6}$/.test(code)) {
      return Response.json({ error: 'email and code required' }, { status: 400 })
    }
    const criteria = {
      ...scope,
      email: { equals: email },
      used: { equals: false },
      expiresAt: { greater_than: new Date().toISOString() },
    }
    const codes = await req.payload.find({
      collection: 'access-codes',
      where: criteria,
      sort: '-createdAt',
      limit: 5,
      depth: 0,
      overrideAccess: true,
    })

    let matchedId: number | null = null
    for (const doc of codes.docs) {
      if (await verifyAccessCode(code, doc.codeHash)) {
        matchedId = doc.id
        break
      }
    }
    if (matchedId == null) {
      return Response.json({ error: 'invalid or expired code' }, { status: 401 })
    }

    const codeId = matchedId
    return withBookingTenantTransaction(req.payload, tenant.tenantId, async (req) => {
      const consumed = await req.payload.update({
        collection: 'access-codes',
        where: {
          ...criteria,
          id: { equals: codeId },
          expiresAt: { greater_than: new Date().toISOString() },
        },
        req,
        data: { used: true },
        depth: 0,
        overrideAccess: true,
      })
      if (consumed.errors.length) throw new Error('Unable to redeem access code')
      if (!consumed.docs.length) {
        return Response.json({ error: 'invalid or expired code' }, { status: 401 })
      }

      const customers = await req.payload.find({
        collection: 'customers',
        req,
        showHiddenFields: true,
        where: { ...scope, email: { equals: email } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      const customer = customers.docs[0] ?? await req.payload.create({
        collection: 'customers',
        req,
        showHiddenFields: true,
        data: { tenant: tenant.tenantId, email },
        depth: 0,
        overrideAccess: true,
      })

      const { token, expiresAt } = await issueCustomerRefreshToken(String(customer.id), tenant.tenantId)
      const tokenHash = await hashAccessToken(token)
      const now = new Date()
      const accessTokens = [
        ...(customer.accessTokens ?? []).filter((entry) => new Date(entry.expiresAt) > now),
        { tokenHash, createdAt: now.toISOString(), expiresAt: expiresAt.toISOString() },
      ]

      const saved = await req.payload.update({
        collection: 'customers',
        req,
        showHiddenFields: true,
        where: { ...scope, id: { equals: customer.id } },
        data: { accessTokens },
        depth: 0,
        overrideAccess: true,
      })
      if (!saved.docs.length) {
        throw new Error('Unable to create session')
      }
      return Response.json({ refreshToken: token, expiresAt: expiresAt.toISOString() }, {
        headers: { 'Cache-Control': 'no-store' },
      })
    })
  },
}

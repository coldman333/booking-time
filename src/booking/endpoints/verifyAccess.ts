import type { Endpoint } from 'payload'
import { addDays } from 'date-fns'

import { hashAccessCode, verifyAccessTokenHash, issueCustomerRefreshToken, extractBearerToken } from '../utils/tokens'

const CODE_TTL_MINUTES = 10

export const verifyAccessEndpoint: Endpoint = {
  path: '/booking/verify-access',
  method: 'post',
  handler: async (req) => {
    const body = (await req.json?.()) as { email?: string; code?: string } | null
    const email = body?.email?.toLowerCase().trim()
    const code = body?.code?.trim()

    if (!email || !code) {
      return Response.json({ error: 'email and code required' }, { status: 400 })
    }

    const codes = await req.payload.find({
      collection: 'access-codes',
      where: {
        and: [
          { email: { equals: email } },
          { used: { equals: false } },
        ],
      },
      sort: '-createdAt',
      limit: 5,
      depth: 0,
    })

    let matchedId: string | number | null = null
    for (const doc of codes.docs) {
      const codeDoc = doc as { id: string | number; codeHash: string; expiresAt: string; used: boolean }
      if (codeDoc.used) continue
      if (new Date(codeDoc.expiresAt).getTime() < Date.now()) continue
      const ok = await verifyAccessTokenHash(code, codeDoc.codeHash)
      if (ok) {
        matchedId = codeDoc.id
        break
      }
    }

    if (!matchedId) {
      return Response.json({ error: 'invalid or expired code' }, { status: 401 })
    }

    await req.payload.update({
      collection: 'access-codes',
      id: matchedId,
      data: { used: true },
    })

    const customers = await req.payload.find({
      collection: 'customers',
      where: { email: { equals: email } },
      limit: 1,
      depth: 0,
    })

    let customerId: string | number
    if (customers.docs[0]) {
      customerId = (customers.docs[0] as { id: string | number }).id
      const c = customers.docs[0] as { accessTokens?: { expiresAt: string }[] }
      const active = (c.accessTokens ?? []).filter((t) => new Date(t.expiresAt).getTime() > Date.now())
      if (active.length !== (c.accessTokens ?? []).length) {
        await req.payload.update({
          collection: 'customers',
          id: customerId,
          data: { accessTokens: active },
        })
      }
    } else {
      const created = await req.payload.create({
        collection: 'customers',
        data: { email },
      })
      customerId = created.id
    }

    const { token, expiresAt } = await issueCustomerRefreshToken(String(customerId))
    const tokenHash = await hashAccessCode(token)

    const customer = (await req.payload.findByID({
      collection: 'customers',
      id: customerId,
    })) as { accessTokens?: unknown[] }

    const accessTokens = [
      ...((customer.accessTokens ?? []) as { tokenHash: string; createdAt: string; expiresAt: string }[]),
      { tokenHash, createdAt: new Date().toISOString(), expiresAt: expiresAt.toISOString() },
    ]

    await req.payload.update({
      collection: 'customers',
      id: customerId,
      data: { accessTokens },
    })

    return Response.json({ refreshToken: token, expiresAt: expiresAt.toISOString() })
  },
}

export const _unused = { addDays, extractBearerToken }

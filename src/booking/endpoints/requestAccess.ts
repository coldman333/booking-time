import type { Endpoint } from 'payload'

import { generateAccessCode, hashAccessCode } from '../utils/tokens'

const CODE_TTL_MINUTES = 10

export const requestAccessEndpoint: Endpoint = {
  path: '/booking/request-access',
  method: 'post',
  handler: async (req) => {
    const body = (await req.json?.()) as { email?: string } | null
    const email = body?.email?.toLowerCase().trim()
    if (!email) {
      return Response.json({ error: 'email required' }, { status: 400 })
    }

    const code = generateAccessCode()
    const codeHash = await hashAccessCode(code)
    const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000)

    await req.payload.create({
      collection: 'access-codes',
      data: { email, codeHash, expiresAt: expiresAt.toISOString(), used: false },
    })

    try {
      await req.payload.sendEmail({
        to: email,
        subject: 'Your booking access code',
        html: `<p>Your verification code is <strong>${code}</strong>. It expires in ${CODE_TTL_MINUTES} minutes.</p>`,
      })
    } catch (err) {
      req.payload.logger.warn({ err, email }, 'failed to send access code email')
    }

    return Response.json({ ok: true })
  },
}

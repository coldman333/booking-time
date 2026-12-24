import config from '@payload-config'
import { getPayload } from 'payload'

import { applyInvoiceState } from '@/billing/payments'
import { monobankEnabled, parseInvoiceState, verifyWebhook } from '@/billing/monobank'

const maxBodyLength = 64 * 1024

export async function POST(request: Request) {
  if (!monobankEnabled()) return new Response(null, { status: 404 })
  if (Number(request.headers.get('content-length')) > maxBodyLength) return new Response(null, { status: 413 })
  // The signature covers the exact bytes, so read the body once as text and parse it after the check.
  const body = await request.text()
  if (body.length > maxBodyLength) return new Response(null, { status: 413 })

  const payload = await getPayload({ config })
  try {
    if (!await verifyWebhook(body, request.headers.get('x-sign'))) return new Response(null, { status: 403 })
    let data: unknown
    try {
      data = JSON.parse(body)
    } catch {
      return new Response(null, { status: 400 })
    }
    const state = parseInvoiceState(data)
    if (!state) return new Response(null, { status: 400 })
    const result = await applyInvoiceState(payload, state)
    if (result === 'unknown') payload.logger.warn({ invoiceId: state.invoiceId }, 'Monobank reported an unknown invoice')
    return new Response('OK')
  } catch (err) {
    // Monobank repeats the request after an error.
    payload.logger.error({ err }, 'Monobank webhook failed')
    return new Response(null, { status: 500 })
  }
}

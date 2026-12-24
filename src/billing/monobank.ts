import { createVerify } from 'node:crypto'

const apiURL = 'https://api.monobank.ua'
const keyRefreshInterval = 60_000

export const hryvniaCode = 980

const invoiceStatuses = ['created', 'processing', 'hold', 'success', 'failure', 'reversed', 'expired'] as const
export type InvoiceStatus = (typeof invoiceStatuses)[number]

export type InvoiceState = {
  invoiceId: string
  status: InvoiceStatus
  amount: number
  ccy: number
  finalAmount?: number
  reference?: string
  modifiedDate?: string
}

function getToken() {
  return process.env.MONOBANK_ACQUIRING_TOKEN?.trim() || null
}

export function monobankEnabled() {
  return getToken() !== null
}

async function request(path: string, body?: object): Promise<unknown> {
  const token = getToken()
  if (!token) throw new Error('MONOBANK_ACQUIRING_TOKEN is not set.')
  const response = await fetch(`${apiURL}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Token': token, ...(body && { 'Content-Type': 'application/json' }) },
    ...(body && { body: JSON.stringify(body) }),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) throw new Error(`Monobank ${path.split('?')[0]} failed with ${response.status}.`)
  return response.json()
}

export async function createInvoice({ amount, reference, destination, redirectUrl, webHookUrl, validity }: {
  amount: number
  reference: string
  destination: string
  redirectUrl: string
  webHookUrl?: string
  validity: number
}) {
  const data = await request('/api/merchant/invoice/create', {
    amount, ccy: hryvniaCode, merchantPaymInfo: { reference, destination },
    redirectUrl, webHookUrl, validity, paymentType: 'debit',
  }) as { invoiceId?: unknown; pageUrl?: unknown } | null
  if (typeof data?.invoiceId !== 'string' || !data.invoiceId ||
    typeof data.pageUrl !== 'string' || !data.pageUrl.startsWith('https://')) {
    throw new Error('Monobank returned an invalid invoice.')
  }
  return { invoiceId: data.invoiceId, pageUrl: data.pageUrl }
}

/** Reads the body shared by the status response and the webhook, or returns null when it is malformed. */
export function parseInvoiceState(value: unknown): InvoiceState | null {
  if (!value || typeof value !== 'object') return null
  const { invoiceId, status, amount, ccy, finalAmount, reference, modifiedDate } = value as Record<string, unknown>
  if (typeof invoiceId !== 'string' || !invoiceId || typeof amount !== 'number' || typeof ccy !== 'number' ||
    !invoiceStatuses.includes(status as InvoiceStatus)) return null
  const modified = typeof modifiedDate === 'string' ? new Date(modifiedDate) : null
  return {
    invoiceId, amount, ccy, status: status as InvoiceStatus,
    finalAmount: typeof finalAmount === 'number' ? finalAmount : undefined,
    reference: typeof reference === 'string' ? reference : undefined,
    modifiedDate: modified && Number.isFinite(+modified) ? modified.toISOString() : undefined,
  }
}

export async function getInvoiceState(invoiceId: string): Promise<InvoiceState> {
  const state = parseInvoiceState(
    await request(`/api/merchant/invoice/status?${new URLSearchParams({ invoiceId })}`),
  )
  if (!state || state.invoiceId !== invoiceId) throw new Error('Monobank returned an invalid invoice status.')
  return state
}

let publicKey: { pem: string; loadedAt: number } | null = null

async function loadPublicKey() {
  const data = await request('/api/merchant/pubkey') as { key?: unknown } | null
  if (typeof data?.key !== 'string') throw new Error('Monobank returned no public key.')
  publicKey = { pem: Buffer.from(data.key, 'base64').toString('utf8'), loadedAt: Date.now() }
  return publicKey.pem
}

function matches(pem: string, body: string, signature: string) {
  try {
    return createVerify('SHA256').update(body, 'utf8').verify(pem, signature, 'base64')
  } catch {
    return false
  }
}

/** Checks X-Sign over the raw body. A failed check reloads the key, because Monobank may have replaced it. */
export async function verifyWebhook(body: string, signature: string | null) {
  if (!signature) return false
  const cached = publicKey
  if (cached) {
    if (matches(cached.pem, body, signature)) return true
    // Forged requests must not turn into a stream of requests to Monobank.
    if (Date.now() - cached.loadedAt < keyRefreshInterval) return false
  }
  return matches(await loadPublicKey(), body, signature)
}

import { randomUUID } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import { APIError, commitTransaction, createLocalReq, initTransaction, killTransaction } from 'payload'
import type { Payload, PayloadRequest } from 'payload'

import { getRelationshipID, requireTransaction } from '@/access/tenantAccess'
import type { BillingPayment, BillingPlan, BillingPrice, Tenant, TenantSubscription } from '@/payload-types'
import { monobankWebhookPath, type TenantLanguage } from '@/site/sitePaths'
import { getServerSideURL } from '@/utilities/getURL'
import { isPayloadClientError } from '@/utilities/payloadError'

import { openPaymentStatuses } from './BillingPayments'
import { getHryvniaRate } from './hryvniaRate'
import { isRateCurrency, toHryvnia, type HryvniaRate, type RateCurrency } from './money'
import { createInvoice, getInvoiceState, hryvniaCode, monobankEnabled, type InvoiceState } from './monobank'
import { addPeriods, countPeriods, type BillingInterval } from './period'

const invoiceLifetime = 24 * 60 * 60
const minute = 60_000
const intervals = ['month', 'year'] as const

export function isBillingInterval(value: unknown): value is BillingInterval {
  return value === 'month' || value === 'year'
}

export type Quote = {
  interval: BillingInterval
  price: number
  /** Minor units of `currency`. */
  amount: number
  currency: string
  rate: HryvniaRate | null
  /** Kopiykas, or null while there is no exchange rate. */
  hryvniaAmount: number | null
  /** An unpaid invoice for the same choice. */
  openPayment?: BillingPayment
}

export type SubscriptionStatus = 'none' | 'pending' | 'active' | 'overdue' | 'ended'

export type Billing = {
  subscription: TenantSubscription | null
  plan: BillingPlan | null
  status: SubscriptionStatus
  paidThrough: string | null
  quotes: Quote[]
}

async function loadSubscriptions(payload: Payload, tenantId: number, req?: PayloadRequest) {
  const { docs } = await payload.find({
    collection: 'tenant-subscriptions', where: { tenant: { equals: tenantId } },
    sort: ['-createdAt', '-id'], pagination: false, depth: 0, req, overrideAccess: true,
  })
  // A new subscription prepared by the platform takes the place of the one before it.
  const current = docs.find(({ status }) => status !== 'ended') ?? docs[0] ?? null
  const active = docs.filter(({ status }) => status === 'active')
  const paidThrough = active.reduce<string | null>((latest, { paidThrough }) =>
    paidThrough && (!latest || Date.parse(paidThrough) > Date.parse(latest)) ? paidThrough : latest, null)
  return { current, active, paidThrough }
}

export async function getBilling(payload: Payload, tenantId: number, language: TenantLanguage): Promise<Billing> {
  const { current, active, paidThrough: activeThrough } = await loadSubscriptions(payload, tenantId)
  const paidThrough = activeThrough ?? current?.paidThrough ?? null
  const status: SubscriptionStatus = !current ? 'none'
    : active.length ? (paidThrough && Date.parse(paidThrough) < Date.now() ? 'overdue' : 'active')
      : current.status === 'ended' ? 'ended' : 'pending'

  const findPrice = (id: number | undefined) => id ? payload.findByID({
    collection: 'billing-prices', id, depth: 0, disableErrors: true, overrideAccess: true,
  }) as Promise<BillingPrice | null> : null
  const assigned = await findPrice(getRelationshipID(current?.price))
  const planId = getRelationshipID(assigned?.plan)
  const plan = planId ? await payload.findByID({
    collection: 'billing-plans', id: planId, locale: language, depth: 0, disableErrors: true, overrideAccess: true,
  }) as BillingPlan | null : null
  if (!current || !assigned || !plan) return { subscription: current, plan, status, paidThrough, quotes: [] }

  async function priceFor(interval: BillingInterval) {
    // The assigned price stays with the subscription even after the plan gets a new one.
    if (current!.status !== 'ended' && assigned!.interval === interval) {
      const periods = current!.status === 'active' && current!.startsAt && current!.paidThrough
        ? countPeriods(new Date(current!.startsAt), new Date(current!.paidThrough), interval) : 0
      const renewal = assigned!.introPeriods && periods >= assigned!.introPeriods
        ? await findPrice(getRelationshipID(assigned!.renewalPrice)) : null
      return { price: assigned!, amount: (renewal ?? assigned!).amount, periods, discounted: true }
    }
    const published = await findPrice(getRelationshipID(interval === 'month' ? plan!.monthlyPrice : plan!.annualPrice))
    if (!plan!.active || published?.status !== 'published' || published.interval !== interval) return null
    // An introductory price is for the first subscription, not for changing the billing period of a paid one.
    const renewal = current!.status === 'active' && published.introPeriods
      ? await findPrice(getRelationshipID(published.renewalPrice)) : null
    const price = renewal?.status === 'published' ? renewal : published
    return { price, amount: price.amount, periods: 0, discounted: current!.status === 'pending' }
  }

  const { docs: openPayments } = await payload.find({
    collection: 'billing-payments', depth: 0, pagination: false, sort: '-createdAt', overrideAccess: true,
    where: {
      tenant: { equals: tenantId }, subscription: { equals: current.id }, status: { in: [...openPaymentStatuses] },
      validUntil: { greater_than: new Date(Date.now() + 10 * minute).toISOString() },
    },
  })

  // Monobank refuses parallel requests, so both periods share one.
  const rates = new Map<RateCurrency, Promise<HryvniaRate | null>>()
  const loadRate = (currency: RateCurrency) => {
    const rate = rates.get(currency) ?? getHryvniaRate(currency)
    rates.set(currency, rate)
    return rate
  }

  const quotes = await Promise.all(intervals.map(async (interval): Promise<Quote[]> => {
    const found = await priceFor(interval)
    if (!found) return []
    const { price, periods } = found
    const discount = found.discounted && current.discountPercent &&
      (current.discountPeriods == null || periods < current.discountPeriods) ? current.discountPercent : 0
    const amount = Math.round(found.amount * (100 - discount) / 100)
    if (amount <= 0) return []
    const quote = { interval, price: price.id, amount, currency: price.currency }

    const openPayment = openPayments.find((payment) =>
      payment.interval === interval && getRelationshipID(payment.price) === price.id &&
      payment.amount === amount && payment.currency === price.currency && payment.pageUrl)
    if (openPayment) {
      // Show the amount of the invoice that will open, even if the rate has changed since.
      const { rate, rateDate, hryvniaAmount } = openPayment
      return [{
        ...quote, openPayment, hryvniaAmount,
        rate: rate && rateDate && isRateCurrency(price.currency)
          ? { currency: price.currency, rate, date: rateDate } : null,
      }]
    }
    if (price.currency === 'UAH') return [{ ...quote, rate: null, hryvniaAmount: amount }]
    const rate = isRateCurrency(price.currency) ? await loadRate(price.currency) : null
    return [{ ...quote, rate, hryvniaAmount: rate ? toHryvnia(amount, rate) : null }]
  }))
  return { subscription: current, plan, status, paidThrough, quotes: quotes.flat() }
}

/** Serializes billing changes of one tenant. Suspended tenants are included, because they may be paying to return. */
async function withBillingTransaction<T>(payload: Payload, tenantId: number, operation: (req: PayloadRequest) => Promise<T>) {
  const req = await createLocalReq({}, payload)
  await initTransaction(req)
  try {
    const db = await requireTransaction(req)
    await db.execute(sql`SELECT id FROM tenants WHERE id = ${tenantId} FOR UPDATE`)
    const result = await operation(req)
    await commitTransaction(req)
    return result
  } catch (error) {
    await killTransaction(req)
    throw error
  }
}

const fail = (code: string, status: number): never => {
  throw new APIError(code, status, undefined, true)
}

/** Returns the Monobank page for the tenant's own plan. The caller only chooses a month or a year. */
export async function startPayment(
  payload: Payload, tenant: Pick<Tenant, 'id' | 'name' | 'slug'>, interval: BillingInterval,
  language: TenantLanguage, redirectUrl: string,
): Promise<string> {
  if (!monobankEnabled()) fail('unavailable', 503)
  const { quotes, plan, subscription } = await getBilling(payload, tenant.id, language)
  const quote = quotes.find((item) => item.interval === interval)
  if (!quote || !plan || !subscription) return fail('no-price', 409)
  if (quote.openPayment?.pageUrl) return quote.openPayment.pageUrl
  const { hryvniaAmount } = quote
  if (hryvniaAmount === null) return fail('no-rate', 503)

  const payment = await withBillingTransaction(payload, tenant.id, async (req) => {
    // A double click must not create two invoices.
    const { docs: [recent] } = await payload.find({
      collection: 'billing-payments', req, depth: 0, limit: 1, sort: '-createdAt', overrideAccess: true,
      where: {
        tenant: { equals: tenant.id }, subscription: { equals: subscription.id }, interval: { equals: interval },
        status: { in: ['preparing', ...openPaymentStatuses] },
        createdAt: { greater_than: new Date(Date.now() - minute / 2).toISOString() },
      },
    })
    if (recent?.status === 'preparing') return fail('in-progress', 409)
    if (recent?.pageUrl && getRelationshipID(recent.price) === quote.price && recent.amount === quote.amount) return recent
    return payload.create({
      collection: 'billing-payments', req, depth: 0, overrideAccess: true,
      data: {
        tenant: tenant.id, subscription: subscription.id, price: quote.price, interval,
        amount: quote.amount, currency: quote.currency, rate: quote.rate?.rate, rateDate: quote.rate?.date,
        hryvniaAmount, reference: `booktime-${randomUUID()}`, status: 'preparing',
        validUntil: new Date(Date.now() + invoiceLifetime * 1000).toISOString(),
      },
    })
  })
  if (payment.pageUrl) return payment.pageUrl

  try {
    const period = language === 'uk' ? (interval === 'year' ? '1 рік' : '1 місяць') : (interval === 'year' ? '1 year' : '1 month')
    const origin = new URL(getServerSideURL()).origin
    const invoice = await createInvoice({
      amount: hryvniaAmount, reference: payment.reference, redirectUrl, validity: invoiceLifetime,
      destination: `${language === 'uk' ? 'Підписка' : 'Subscription'} BookTime ${plan.name}, ${period}. ${tenant.name} (${tenant.slug})`,
      // Monobank cannot reach a local address; the page checks the status when the person returns.
      webHookUrl: origin.startsWith('https:') ? `${origin}${monobankWebhookPath}` : undefined,
    })
    await payload.update({
      collection: 'billing-payments', id: payment.id, depth: 0, overrideAccess: true,
      data: { ...invoice, status: 'created' },
    })
    return invoice.pageUrl
  } catch (err) {
    payload.logger.error({ err, payment: payment.id }, 'Could not create a Monobank invoice')
    await payload.update({
      collection: 'billing-payments', id: payment.id, depth: 0, overrideAccess: true, data: { status: 'failure' },
    })
    return fail('provider', 502)
  }
}

// Breaks a tie between events with the same modification time.
const statusOrder: BillingPayment['status'][] =
  ['preparing', 'created', 'processing', 'hold', 'expired', 'failure', 'success', 'reversed']

async function extendSubscription(req: PayloadRequest, payment: BillingPayment, now: Date) {
  const { payload } = req
  const tenant = getRelationshipID(payment.tenant)!
  const price = getRelationshipID(payment.price)!
  const { current, active, paidThrough } = await loadSubscriptions(payload, tenant, req)
  const renewed = active.find((item) => getRelationshipID(item.price) === price)
  if (!renewed && current?.id !== getRelationshipID(payment.subscription)) {
    throw new APIError('The subscription was replaced after this invoice was created.', 409)
  }
  const pending = !renewed && current?.status === 'pending' ? current : undefined
  const start = new Date(Math.max(
    +now, paidThrough ? Date.parse(paidThrough) : 0, pending?.startsAt ? Date.parse(pending.startsAt) : 0,
  ))
  const end = addPeriods(start, payment.interval)
  const paid = {
    status: 'active' as const, paidThrough: end.toISOString(),
    paymentConfirmedAt: now.toISOString(), paymentReference: `monobank ${payment.invoiceId}`,
  }
  const options = { collection: 'tenant-subscriptions', req, depth: 0, overrideAccess: true } as const
  for (const { id } of active) {
    if (id !== renewed?.id) await payload.update({ ...options, id, data: { status: 'ended' } })
  }
  if (renewed) await payload.update({ ...options, id: renewed.id, data: paid })
  else if (pending) await payload.update({ ...options, id: pending.id, data: { ...paid, price, startsAt: start.toISOString() } })
  else await payload.create({ ...options, data: { ...paid, tenant, price, startsAt: start.toISOString() } })
  return { periodStart: start.toISOString(), periodEnd: end.toISOString() }
}

/** Records a confirmed Monobank state. Repeated and late events change nothing. */
export async function applyInvoiceState(payload: Payload, state: InvoiceState): Promise<'unknown' | 'ignored' | 'recorded' | 'applied'> {
  const { docs: [found] } = await payload.find({
    collection: 'billing-payments', limit: 1, depth: 0, overrideAccess: true,
    where: { or: [
      { invoiceId: { equals: state.invoiceId } },
      // The event may arrive before the new invoice number is saved.
      ...(state.reference ? [{ and: [{ reference: { equals: state.reference } }, { invoiceId: { exists: false } }] }] : []),
    ] },
  })
  if (!found) return 'unknown'

  const record = (applyPeriod: boolean, problem?: string) =>
    withBillingTransaction(payload, getRelationshipID(found.tenant)!, async (req) => {
      const payment = await payload.findByID({
        collection: 'billing-payments', id: found.id, req, depth: 0, overrideAccess: true,
      })
      const known = payment.providerModifiedAt ? Date.parse(payment.providerModifiedAt) : null
      const incoming = state.modifiedDate ? Date.parse(state.modifiedDate) : known
      if (known !== null && incoming !== null && incoming < known) return 'ignored' as const
      if (incoming === known && statusOrder.indexOf(state.status) <= statusOrder.indexOf(payment.status)) return 'ignored' as const

      const refunded = state.finalAmount !== undefined && state.finalAmount < payment.hryvniaAmount
      let reason = problem
      if (state.status === 'success') {
        if (state.reference !== payment.reference || state.amount !== payment.hryvniaAmount || state.ccy !== hryvniaCode) {
          reason ??= 'The paid invoice does not match the reference, amount or currency.'
        } else if (refunded) reason ??= 'Monobank received or kept less than the invoice amount.'
      } else if (state.status === 'reversed') {
        reason ??= payment.appliedAt ? 'The payment was reversed after it extended the subscription.' : 'The payment was reversed.'
      } else if (payment.appliedAt) reason ??= `Monobank changed a completed payment to ${state.status}.`

      const now = new Date()
      const apply = applyPeriod && state.status === 'success' && !payment.appliedAt && !reason
      const period = apply && {
        ...await extendSubscription(req, { ...payment, invoiceId: state.invoiceId }, now), appliedAt: now.toISOString(),
      }
      await payload.update({
        collection: 'billing-payments', id: payment.id, req, depth: 0, overrideAccess: true,
        data: {
          invoiceId: state.invoiceId, status: state.status, ...period,
          ...(state.modifiedDate && { providerModifiedAt: state.modifiedDate }),
          ...(reason && { needsReview: true, reviewReason: reason }),
        },
      })
      if (reason) payload.logger.error({ payment: payment.id, reason }, 'A billing payment needs review')
      return apply ? 'applied' as const : 'recorded' as const
    })

  try {
    return await record(true)
  } catch (error) {
    // The money has arrived, so keep the payment visible when the subscription rules refuse the change.
    if (isPayloadClientError(error)) return record(false, error.message)
    throw error
  }
}

/** Asks Monobank about unfinished invoices. Webhooks do not report expiry and cannot reach a local server. */
export async function syncOpenPayments(payload: Payload, tenantId: number) {
  if (!monobankEnabled()) return
  const { docs } = await payload.find({
    collection: 'billing-payments', limit: 5, depth: 0, sort: '-createdAt', overrideAccess: true,
    where: { tenant: { equals: tenantId }, status: { in: [...openPaymentStatuses] }, invoiceId: { exists: true } },
  })
  await Promise.all(docs.map(async ({ id, invoiceId }) => {
    try {
      await applyInvoiceState(payload, await getInvoiceState(invoiceId!))
    } catch (err) {
      payload.logger.warn({ err, payment: id }, 'Could not check a Monobank invoice')
    }
  }))
}

export async function getRecentPayments(payload: Payload, tenantId: number) {
  const { docs } = await payload.find({
    collection: 'billing-payments', limit: 10, depth: 0, sort: '-createdAt', overrideAccess: true,
    where: { tenant: { equals: tenantId }, invoiceId: { exists: true } },
  })
  return docs
}

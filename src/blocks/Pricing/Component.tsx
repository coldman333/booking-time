import config from '@payload-config'
import { getPayload } from 'payload'

import { getRelationshipID } from '@/access/tenantAccess'
import { getHryvniaRate } from '@/billing/hryvniaRate'
import { isRateCurrency, toHryvnia } from '@/billing/money'
import type { BillingPrice, PricingBlock as PricingBlockData } from '@/payload-types'
import { getSupportTelegram } from '@/site/contacts'
import type { TenantLanguage } from '@/site/sitePaths'

import { PricingView, type DisplayPrice } from './PricingView'

export async function PricingBlock({
  cards, language = 'uk', anchor, leadHref, ...block
}: PricingBlockData & { language?: TenantLanguage; anchor: string; leadHref: string }) {
  const ids = cards.flatMap(({ billingPlan }) => getRelationshipID(billingPlan) ?? [])
  if (!ids.length) return null
  const payload = await getPayload({ config })
  const { docs: plans } = await payload.find({
    collection: 'billing-plans', locale: language, depth: 0, pagination: false, overrideAccess: true,
    where: { id: { in: ids }, active: { equals: true } },
    select: { code: true, name: true, maxResources: true, monthlyPrice: true, annualPrice: true },
  })
  const priceIDs = plans.flatMap(({ monthlyPrice, annualPrice }) =>
    [getRelationshipID(monthlyPrice), getRelationshipID(annualPrice)].filter((id): id is number => id !== undefined))
  if (!priceIDs.length) return null

  const { docs: prices } = await payload.find({
    collection: 'billing-prices', depth: 0, pagination: false, overrideAccess: true,
    where: { id: { in: priceIDs }, status: { equals: 'published' } },
  })
  const renewals = prices.flatMap(({ renewalPrice }) => getRelationshipID(renewalPrice) ?? [])
  const { docs: renewalPrices } = renewals.length ? await payload.find({
    collection: 'billing-prices', depth: 0, pagination: false, overrideAccess: true,
    where: { id: { in: renewals }, status: { in: ['published', 'retired'] } },
  }) : { docs: [] }
  const pricesByID = new Map(prices.map((price) => [price.id, price]))
  const renewalsByID = new Map(renewalPrices.map((price) => [price.id, price.amount]))
  const plansByID = new Map(plans.map((plan) => [plan.id, plan]))
  const currencies = new Set(prices.map(({ currency }) => currency))
  const [currency] = currencies
  // One footnote explains one rate, so a mixed price list stays in its own currencies.
  const rate = currencies.size === 1 && isRateCurrency(currency) ? await getHryvniaRate(currency) : null

  function displayPrice(
    value: BillingPrice | number | null | undefined,
    plan: number,
    interval: BillingPrice['interval'],
  ): DisplayPrice | undefined {
    const price = pricesByID.get(getRelationshipID(value) ?? 0)
    if (!price || getRelationshipID(price.plan) !== plan || price.interval !== interval) return
    const renewalAmount = renewalsByID.get(getRelationshipID(price.renewalPrice) ?? 0)
    return {
      amount: rate ? toHryvnia(price.amount, rate) : price.amount,
      currency: rate ? 'UAH' : price.currency,
      baseAmount: price.amount,
      introPeriods: price.introPeriods,
      renewalAmount: rate && renewalAmount != null ? toHryvnia(renewalAmount, rate) : renewalAmount,
    }
  }

  const visibleCards = cards.flatMap(({ billingPlan, ...card }) => {
    const plan = plansByID.get(getRelationshipID(billingPlan) ?? 0)
    if (!plan) return []
    const monthly = displayPrice(plan.monthlyPrice, plan.id, 'month')
    const annual = block.showAnnual === false ? undefined : displayPrice(plan.annualPrice, plan.id, 'year')
    if (!monthly && !annual) return []
    return [{ ...card, code: plan.code, name: plan.name, maxResources: plan.maxResources, monthly, annual }]
  })
  return visibleCards.length
    ? <PricingView {...block} cards={visibleCards} language={language} anchor={anchor} leadHref={leadHref}
        rate={rate} telegram={getSupportTelegram()} />
    : null
}

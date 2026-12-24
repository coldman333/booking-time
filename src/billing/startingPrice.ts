import config from '@payload-config'
import { getPayload } from 'payload'

import { getRelationshipID } from '@/access/tenantAccess'
import type { TenantLanguage } from '@/site/sitePaths'

import { getHryvniaRate } from './hryvniaRate'
import { formatMoney, isRateCurrency, toHryvnia } from './money'

/** The lowest published monthly price of an active plan, formatted the way the plan cards show it. */
export async function getStartingPrice(language: TenantLanguage): Promise<string | null> {
  const payload = await getPayload({ config })
  const { docs: plans } = await payload.find({
    collection: 'billing-plans', depth: 0, pagination: false, overrideAccess: true,
    where: { active: { equals: true } }, select: { monthlyPrice: true },
  })
  const ids = plans.flatMap(({ monthlyPrice }) => getRelationshipID(monthlyPrice) ?? [])
  if (!ids.length) return null
  const { docs: prices } = await payload.find({
    collection: 'billing-prices', depth: 0, pagination: false, overrideAccess: true, sort: 'amount',
    where: { id: { in: ids }, status: { equals: 'published' } }, select: { amount: true, currency: true },
  })
  // Amounts in different currencies cannot be compared, so there is no lowest price to show.
  if (!prices.length || new Set(prices.map(({ currency }) => currency)).size > 1) return null
  const [{ amount, currency }] = prices
  const rate = isRateCurrency(currency) ? await getHryvniaRate(currency) : null
  return rate ? formatMoney(toHryvnia(amount, rate), 'UAH', language) : formatMoney(amount, currency, language)
}

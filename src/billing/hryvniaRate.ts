import { unstable_cache } from 'next/cache'

import type { HryvniaRate, RateCurrency } from './money'

const endpoint = 'https://api.monobank.ua/bank/currency'
const hryvnia = 980
const currencyCodes: Record<RateCurrency, number> = { USD: 840, EUR: 978 }
const day = 24 * 60 * 60
// Monobank refreshes this list at most once in five minutes and rejects frequent requests.
const retryAfter = 5 * 60_000

export function parseMonobankRate(data: unknown, currency: RateCurrency): HryvniaRate {
  const row = Array.isArray(data) ? data.find((item) =>
    item?.currencyCodeA === currencyCodes[currency] && item?.currencyCodeB === hryvnia) : undefined
  const rate: unknown = row?.rateSell
  // A rate outside this range is a broken response, not a price to show or charge.
  if (typeof rate !== 'number' || !(rate > 1 && rate < 1000) || typeof row.date !== 'number') {
    throw new Error(`Monobank returned no usable ${currency} rate.`)
  }
  return { currency, rate, date: new Date(row.date * 1000).toISOString() }
}

// Errors are thrown, not cached: Next.js then keeps serving the previous day's rate.
const getDailyRate = unstable_cache(async (currency: RateCurrency) => {
  const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`Monobank rates request failed with ${response.status}.`)
  return parseMonobankRate(await response.json(), currency)
}, ['monobank-hryvnia-rate'], { revalidate: day, tags: ['monobank-hryvnia-rate'] })

let failedAt = 0

/**
 * The monobank selling rate, refreshed once a day and shared by every page that shows hryvnia prices.
 * Returns null when no rate has been loaded yet; show the price in its own currency then.
 */
export async function getHryvniaRate(currency: RateCurrency): Promise<HryvniaRate | null> {
  if (Date.now() - failedAt < retryAfter) return null
  try {
    return await getDailyRate(currency)
  } catch (error) {
    failedAt = Date.now()
    console.error('Could not load the monobank rate.', error)
    return null
  }
}

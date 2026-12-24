import { unstable_cache } from 'next/cache'

import type { HryvniaRate, RateCurrency } from './money'

const endpoint = 'https://api.monobank.ua/bank/currency'
const hryvnia = 980
const currencyCodes: Record<RateCurrency, number> = { USD: 840, EUR: 978 }
const day = 24 * 60 * 60
// Monobank refreshes this list at most once in five minutes and answers more frequent requests with 429.
const reuseFor = 5 * 60_000
const retryAfter = 60_000

type RateState = {
  /** The latest request, shared by everything that needs a rate at the same time. */
  request?: { promise: Promise<unknown>; startedAt: number; failed: boolean }
  /** Outlives the Next.js cache entry, so a failed request does not take the prices away. */
  lastKnown: Partial<Record<RateCurrency, HryvniaRate>>
}

// Next.js can load this module more than once in a process, so the state is kept globally.
const globalState = globalThis as typeof globalThis & { bookTimeHryvniaRate?: RateState }
const state = globalState.bookTimeHryvniaRate ??= { lastKnown: {} }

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

async function requestRates(): Promise<unknown> {
  const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`Monobank rates request failed with ${response.status}.`)
  return response.json()
}

function loadRates(): Promise<unknown> {
  const { request } = state
  if (request && Date.now() - request.startedAt < (request.failed ? retryAfter : reuseFor)) return request.promise
  const next = { promise: requestRates(), startedAt: Date.now(), failed: false }
  next.promise.catch((error: unknown) => {
    next.failed = true
    console.error('Could not load the monobank rate.', error)
  })
  state.request = next
  return next.promise
}

// Errors are thrown, not cached: Next.js then keeps serving the previous day's rate.
const getDailyRate = unstable_cache(async (currency: RateCurrency) =>
  parseMonobankRate(await loadRates(), currency),
['monobank-hryvnia-rate'], { revalidate: day, tags: ['monobank-hryvnia-rate'] })

/**
 * The monobank selling rate, refreshed once a day and shared by every page that shows hryvnia prices.
 * A failed refresh keeps the last known rate. Returns null only when this server has never loaded one;
 * show the price in its own currency then.
 */
export async function getHryvniaRate(currency: RateCurrency): Promise<HryvniaRate | null> {
  try {
    const rate = await getDailyRate(currency)
    state.lastKnown[currency] = rate
    return rate
  } catch {
    return state.lastKnown[currency] ?? null
  }
}

export type BillingInterval = 'month' | 'year'

/** Adds calendar months or years in UTC. A date missing from the target month becomes its last day. */
export function addPeriods(date: Date, interval: BillingInterval, count = 1): Date {
  const result = new Date(date)
  const day = result.getUTCDate()
  result.setUTCDate(1)
  result.setUTCMonth(result.getUTCMonth() + count * (interval === 'year' ? 12 : 1))
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate()
  result.setUTCDate(Math.min(day, lastDay))
  return result
}

/** How many whole billing periods fit between the start and the paid date. */
export function countPeriods(start: Date, end: Date, interval: BillingInterval): number {
  // Renewals after a short month keep its last day, so the paid date may be up to three days early.
  const limit = +end + 3 * 86_400_000
  let count = 0
  while (count < 1200 && +addPeriods(start, interval, count + 1) <= limit) count++
  return count
}

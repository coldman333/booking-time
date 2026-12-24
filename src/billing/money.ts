import { currencyScale } from '@/booking/money'
import type { TenantLanguage } from '@/site/sitePaths'

export type RateCurrency = 'USD' | 'EUR'

/** How many hryvnias monobank asks for one unit of `currency`. */
export type HryvniaRate = {
  currency: RateCurrency
  rate: number
  /** When monobank published the rate, ISO 8601. */
  date: string
}

export function isRateCurrency(currency: string): currency is RateCurrency {
  return currency === 'USD' || currency === 'EUR'
}

/** Converts minor units of the rate's currency to kopiykas, rounded to a whole hryvnia. */
export function toHryvnia(amount: number, { currency, rate }: HryvniaRate): number {
  return Math.round((amount / currencyScale(currency)) * rate) * 100
}

/** Formats minor units: whole hryvnias, and either no cents or exactly two for other currencies. */
export function formatMoney(amount: number, currency: string, language: TenantLanguage): string {
  const locale = language === 'uk' ? 'uk-UA' : 'en-US'
  const scale = currencyScale(currency)
  const value = Math.round(amount) / scale
  if (currency === 'UAH') {
    const text = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)
    return language === 'uk' ? `${text}\u00a0₴` : `₴${text}`
  }
  const digits = Number.isInteger(value) ? 0 : Math.round(Math.log10(scale))
  const options = { minimumFractionDigits: digits, maximumFractionDigits: digits }
  if (currency === 'USD') return `$${new Intl.NumberFormat(locale, options).format(value)}`
  return new Intl.NumberFormat(locale, { ...options, style: 'currency', currency }).format(value)
}

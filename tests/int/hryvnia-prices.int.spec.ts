import { fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, expect, it, vi } from 'vitest'

import { parseMonobankRate } from '@/billing/hryvniaRate'
import { formatMoney, toHryvnia, type HryvniaRate } from '@/billing/money'
import { PricingView } from '@/blocks/Pricing/PricingView'
import { getSupportTelegram } from '@/site/contacts'

const rate: HryvniaRate = { currency: 'USD', rate: 45.2407, date: '2026-12-24T07:00:00.000Z' }
const plain = (text: string | null | undefined) => text?.replace(/\s/g, ' ')

afterEach(() => vi.unstubAllEnvs())

it('reads the selling rate for the requested currency', () => {
  const rows = [
    { currencyCodeA: 978, currencyCodeB: 840, date: 1798063273, rateBuy: 1.065, rateSell: 1.075 },
    { currencyCodeA: 840, currencyCodeB: 980, date: 1798096206, rateBuy: 44.84, rateSell: 45.2407 },
    { currencyCodeA: 978, currencyCodeB: 980, date: 1798096206, rateBuy: 47.87, rateSell: 48.5296 },
  ]
  expect(parseMonobankRate(rows, 'USD')).toMatchObject({ currency: 'USD', rate: 45.2407 })
  expect(parseMonobankRate(rows, 'EUR').rate).toBe(48.5296)
})

it.each([
  { errorDescription: 'Too many requests' }, [], null,
  [{ currencyCodeA: 840, currencyCodeB: 980, date: 1798096206, rateSell: 0 }],
  [{ currencyCodeA: 840, currencyCodeB: 980, date: 1798096206, rateCross: 45 }],
])('rejects a response without a usable rate: %j', (data) => {
  expect(() => parseMonobankRate(data, 'USD')).toThrow('no usable USD rate')
})

it('rounds to whole hryvnias and formats prices consistently', () => {
  expect(toHryvnia(999, rate)).toBe(45200)
  expect(toHryvnia(10790, rate)).toBe(488100)
  expect(plain(formatMoney(488100, 'UAH', 'uk'))).toBe('4 881 ₴')
  expect(formatMoney(488100, 'UAH', 'en')).toBe('₴4,881')
  expect(formatMoney(10790, 'USD', 'uk')).toBe('$107,90')
  expect(formatMoney(3900, 'USD', 'uk')).toBe('$39')
})

const cards = [{
  code: 'solo', name: 'Solo', buttonLabel: 'Обрати тариф',
  monthly: { amount: toHryvnia(999, rate), currency: 'UAH', baseAmount: 999 },
  annual: { amount: toHryvnia(10790, rate), currency: 'UAH', baseAmount: 10790 },
}]
const view = { heading: 'Ціни', anchor: 'pricing', leadHref: '#lead', language: 'uk' as const, cards }

it('shows hryvnia prices with the dollar price and the rate in a footnote', () => {
  const { container } = render(createElement(PricingView, { ...view, rate }))
  const amount = () => plain(container.querySelector('[data-plan-amount]')?.textContent)
  const footnote = () => plain(container.querySelector('[data-pricing-footnote]')?.textContent)
  expect(amount()).toBe('452 ₴')
  expect(footnote()).toContain('Solo — $9,99 на місяць')
  expect(footnote()).toContain('24.12.26: 45,24 ₴ за $1')
  fireEvent.click(screen.getAllByRole('radio').at(-1)!)
  expect(amount()).toBe('407 ₴')
  expect(footnote()).toContain('Solo — $107,90 за рік')
  expect(plain(container.textContent)).toContain('4 881 ₴ за рік')
})

it('sends Solo orders to Telegram only once a valid link is configured', () => {
  const { container, rerender } = render(createElement(PricingView, view))
  const href = () => container.querySelector('[data-plan-cta]')?.getAttribute('href')
  expect(href()).toBe('#lead')
  expect(container.querySelector('[data-pricing-footnote]')).toBeNull()
  rerender(createElement(PricingView, { ...view, telegram: 'https://t.me/example_bot' }))
  expect(href()).toBe('https://t.me/example_bot?start=solo')

  expect(getSupportTelegram()).toBeNull()
  vi.stubEnv('BOOKTIME_TELEGRAM_URL', 'https://t.me/example_bot/')
  expect(getSupportTelegram()).toBe('https://t.me/example_bot')
  vi.stubEnv('BOOKTIME_TELEGRAM_URL', 'https://evil.test/t.me/example_bot')
  expect(getSupportTelegram()).toBeNull()
})

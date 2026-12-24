'use client'

import { useId, useState } from 'react'
import { formatMoney, type HryvniaRate } from '@/billing/money'
import type { PricingBlock as PricingBlockData } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'

export type DisplayPrice = {
  amount: number
  currency: string
  /** The published price before conversion to hryvnias, in minor units. */
  baseAmount?: number
  introPeriods?: number | null
  renewalAmount?: number
}

type Card = Omit<PricingBlockData['cards'][number], 'billingPlan'> & {
  code: string
  name: string
  maxResources?: number | null
  monthly?: DisplayPrice
  annual?: DisplayPrice
}

const copy = {
  uk: {
    label: 'Ціни',
    fixed: 'Фіксовано щомісяця.',
    month: '/ міс',
    firstYear: 'перший рік',
    fixedPrice: 'фіксовано',
    renewal: 'З другого року',
    monthlyBilling: 'Щомісяця',
    annualBilling: 'Щороку',
    billingPeriod: 'Період оплати',
    annualTotal: (amount: string) => `${amount} за рік`,
    annualSavings: (amount: string) => `Економія ${amount} за рік`,
    annualUnavailable: 'Доступна щомісячна оплата',
    intro: (count: number) => `Пільгових платіжних періодів: ${count}`,
    afterIntro: 'Далі',
    recommended: 'Рекомендовано',
    orderInTelegram: 'Замовити в Telegram',
    footnote: (currency: string, plans: string, annual: boolean, date: string, rate: string) =>
      `Ціни прив’язані до ${currency === 'EUR' ? 'євро' : 'долара США'}: ${plans} ${annual ? 'за рік' : 'на місяць'}. ` +
      `Сума в гривнях — за курсом продажу monobank на ${date}: ${rate}. Курс оновлюємо щодня.`,
    standardZones: 'бокси, столи, спеціалісти, кімнати — на ваш вибір',
    premiumZones: 'мультистанції чи мультимайстри',
    featureTitles: [
      'Сайт під ключ для вашого бізнесу',
      'Модуль онлайн-бронювання тайм-слотів',
      'Адмін-панель для управління записами',
      'Email-сповіщення',
      'Telegram-сповіщення',
      'Кастомна логіка бронювання',
      'Домен на перший рік',
      'Усе зі Standard',
      '100 SMS-сповіщень у комплекті',
      'Синхронізація з Google Calendar',
      'Пріоритетна підтримка',
      'Кастомна бізнес-логіка',
      'Онбординг-сесія',
    ],
  },
  en: {
    label: 'Pricing',
    fixed: 'Fixed monthly.',
    month: '/ month',
    firstYear: 'first year',
    fixedPrice: 'fixed',
    renewal: 'From year two',
    monthlyBilling: 'Monthly',
    annualBilling: 'Yearly',
    billingPeriod: 'Billing period',
    annualTotal: (amount: string) => `${amount} billed yearly`,
    annualSavings: (amount: string) => `Save ${amount} per year`,
    annualUnavailable: 'Available with monthly billing',
    intro: (count: number, annual: boolean) => `First ${count} ${annual ? 'annual' : 'monthly'} ${count === 1 ? 'payment' : 'payments'}`,
    afterIntro: 'Then',
    recommended: 'Recommended',
    orderInTelegram: 'Order in Telegram',
    footnote: (currency: string, plans: string, annual: boolean, date: string, rate: string) =>
      `Prices are tied to the ${currency === 'EUR' ? 'euro' : 'US dollar'}: ${plans} per ${annual ? 'year' : 'month'}. ` +
      `Hryvnia amounts use the monobank selling rate of ${date}: ${rate}. We update the rate daily.`,
    standardZones: 'boxes, tables, specialists, rooms — your call',
    premiumZones: 'multi-station or multi-master setups',
    featureTitles: [
      'Turnkey website for your business',
      'Online booking module for time slots',
      'Admin panel for managing bookings',
      'Email notifications',
      'Telegram notifications',
      'Custom booking logic',
      'Domain for the first year',
      'Everything from Standard',
      '100 SMS notifications included',
      'Google Calendar sync',
      'Priority support',
      'Custom workflow logic',
      'Onboarding session',
    ],
  },
}

function BookingZones({ max, premium, language }: { max: number; premium: boolean; language: TenantLanguage }) {
  const labels = copy[language]
  const range = premium ? max : max > 1 ? `1–${max}` : max
  const plural = new Intl.PluralRules(language).select(max)
  const zones = language === 'uk'
    ? premium ? 'зон обслуговування' : `${plural === 'one' ? 'зона' : plural === 'few' ? 'зони' : 'зон'} обслуговування`
    : max === 1 ? 'slot zone' : 'slot zones'
  const prefix = premium ? (language === 'uk' ? 'До ' : 'Up to ') : ''

  return (
    <li>
      {prefix}{range} {zones}
      <small data-feature-note>{premium ? labels.premiumZones : labels.standardZones}</small>
    </li>
  )
}

export function PricingView({
  heading, description, cards, showAnnual, showSavings, language, anchor, leadHref, rate, telegram,
}: Pick<PricingBlockData, 'heading' | 'description' | 'showAnnual' | 'showSavings'> & {
  cards: Card[]
  language: TenantLanguage
  anchor: string
  leadHref: string
  rate?: HryvniaRate | null
  telegram?: string | null
}) {
  const [annual, setAnnual] = useState(false)
  const radioName = useId()
  const labels = copy[language]
  const hasAnnual = showAnnual !== false && cards.some((card) => card.annual)
  const isAnnual = hasAnnual && (annual || cards.every((card) => !card.monthly))
  const basePlans = rate ? cards.flatMap(({ name, title, monthly, annual: yearly }) => {
    const base = (isAnnual ? yearly : monthly)?.baseAmount
    return base == null ? [] : [`${title || name} — ${formatMoney(base, rate.currency, language)}`]
  }) : []
  const footnote = rate && basePlans.length ? labels.footnote(
    rate.currency, basePlans.join(', '), isAnnual,
    new Intl.DateTimeFormat(language === 'uk' ? 'uk-UA' : 'en-GB', { timeZone: 'Europe/Kyiv', dateStyle: language === 'uk' ? 'short' : 'medium' }).format(new Date(rate.date)),
    `${new Intl.NumberFormat(language === 'uk' ? 'uk-UA' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(rate.rate)} ₴ ${language === 'uk' ? 'за' : 'per'} ${rate.currency === 'EUR' ? '€1' : '$1'}`,
  ) : null
  const hasFixedHeading = heading.endsWith(` ${labels.fixed}`)

  return (
    <section id={anchor} className="container my-16">
      <p data-pricing-label>{labels.label}</p>
      <h2 className="text-3xl font-semibold">
        {hasFixedHeading ? heading.slice(0, -labels.fixed.length).trimEnd() : heading}
        {hasFixedHeading && !hasAnnual && <> <em data-pricing-emphasis>{labels.fixed}</em></>}
      </h2>
      {description && <p className="mt-3 text-muted-foreground" data-pricing-description>{description}</p>}
      {hasAnnual && cards.some((card) => card.monthly) && (
        <fieldset className="mt-5 flex flex-wrap gap-4">
          <legend className="sr-only">{labels.billingPeriod}</legend>
          <label className="inline-flex items-center gap-2">
            <input type="radio" name={radioName} checked={!isAnnual} onChange={() => setAnnual(false)} />
            {labels.monthlyBilling}
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="radio" name={radioName} checked={isAnnual} onChange={() => setAnnual(true)} />
            {labels.annualBilling}
          </label>
        </fieldset>
      )}
      <div className={`mt-8 grid gap-6 ${cards.length === 3 ? 'lg:grid-cols-3' : 'md:grid-cols-2'}`} data-pricing-grid>
        {cards.map(({ id, code, name, title, description, features, buttonLabel, maxResources, monthly, annual: yearly }) => {
          const yearlySelected = isAnnual && Boolean(yearly)
          const price = yearlySelected ? yearly : monthly
          if (!price) return null
          const premium = code === 'premium'
          const formatPrice = (amount: number) => formatMoney(amount, price.currency, language)
          const telegramOrder = code === 'solo' && telegram
          const firstYear = price.introPeriods === (yearlySelected ? 1 : 12)
          const savings = yearlySelected && monthly?.currency === price.currency &&
            (!monthly.introPeriods || monthly.introPeriods >= 12) ? monthly.amount * 12 - price.amount : 0
          const zoneLine = maxResources == null ? null
            : <BookingZones key="zones" max={maxResources} premium={premium} language={language} />
          const insertAfter = Math.min(premium ? 1 : 2, features?.length ?? 0)
          return (
            <article key={id || code} data-plan={code} className="flex flex-col gap-4 rounded-xl border p-6">
              {premium && <p data-plan-badge>{labels.recommended}</p>}
              <h3 className="text-xl font-semibold" data-plan-name>{title || name}</h3>
              <p className="text-3xl font-semibold" data-plan-price>
                <span data-plan-amount>{formatPrice(price.amount / (yearlySelected ? 12 : 1))}</span>{' '}
                <small data-plan-interval>
                  {labels.month}{firstYear ? ` · ${labels.firstYear}` : !yearlySelected && !price.introPeriods ? ` · ${labels.fixedPrice}` : ''}
                </small>
              </p>
              {yearlySelected && <p data-plan-lead>{labels.annualTotal(formatPrice(price.amount))}</p>}
              {isAnnual && !yearlySelected && <p data-plan-lead>{labels.annualUnavailable}</p>}
              {showSavings !== false && savings > 0 && <p data-plan-lead>{labels.annualSavings(formatPrice(savings))}</p>}
              {price.introPeriods && price.renewalAmount != null ? (
                <p className="text-muted-foreground" data-plan-lead>
                  {firstYear ? labels.renewal : `${labels.intro(price.introPeriods, yearlySelected)}. ${labels.afterIntro}`} —{' '}
                  {yearlySelected ? labels.annualTotal(formatPrice(price.renewalAmount)) : `${formatPrice(price.renewalAmount)} ${labels.month}`}.
                </p>
              ) : null}
              <ul className="list-disc space-y-2 pl-5" data-plan-features role="list">
                {insertAfter === 0 && zoneLine}
                {features?.map(({ id, text }, index) => {
                  // The imported descriptions keep the supporting copy in the same field as the title.
                  const title = labels.featureTitles.find((item) => text.startsWith(`${item} `))
                  return [
                    <li key={id || text}>
                      {title ?? text}
                      {title && <small data-feature-note>{text.slice(title.length).trim()}</small>}
                    </li>,
                    index + 1 === insertAfter ? zoneLine : null,
                  ]
                })}
              </ul>
              {description && <p className="text-muted-foreground" data-plan-note>{description}</p>}
              <a href={telegramOrder ? `${telegram}?start=solo` : leadHref}
                {...(telegramOrder ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                className="mt-auto rounded-md bg-primary px-4 py-2 text-primary-foreground" data-plan-cta>
                {telegramOrder ? labels.orderInTelegram : buttonLabel} <span aria-hidden="true">→</span>
              </a>
            </article>
          )
        })}
      </div>
      {footnote && <p className="mt-6 text-sm text-muted-foreground" data-pricing-footnote>{footnote}</p>}
    </section>
  )
}

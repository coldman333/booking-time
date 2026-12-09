import type { Page, PricingBlock as PricingBlockData } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'

const copy = {
  uk: {
    label: 'Ціни',
    fixed: 'Фіксовано щомісяця.',
    month: '/ міс',
    firstYear: 'перший рік',
    fixedPrice: 'фіксовано',
    renewal: 'З другого року',
    recommended: 'Рекомендовано',
    premiumLead: 'Усе зі Standard, плюс більше зон, SMS і синхронізація з календарем.',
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
    recommended: 'Recommended',
    premiumLead: 'Everything in Standard, plus more zones, SMS and calendar sync.',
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

export function PricingBlock({
  heading, description, cards, offer, language = 'uk',
}: PricingBlockData & { offer?: Page['publicOffer']; language?: TenantLanguage }) {
  if (!offer) return null

  const labels = copy[language]
  const locale = language === 'uk' ? 'uk-UA' : 'en-US'
  const currency = offer.currency ?? 'USD'
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const money = new Intl.NumberFormat(locale, {
    style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2,
  })
  const formatPrice = (value: number) => currency === 'USD' ? `$${decimal.format(value)}` : money.format(value)
  const hasFixedHeading = heading.endsWith(` ${labels.fixed}`)

  return (
    <section id="pricing" className="container my-16">
      <p data-pricing-label>{labels.label}</p>
      <h2 className="text-3xl font-semibold">
        {hasFixedHeading ? heading.slice(0, -labels.fixed.length).trimEnd() : heading}
        {hasFixedHeading && <> <em data-pricing-emphasis>{labels.fixed}</em></>}
      </h2>
      {description && <p className="mt-3 text-muted-foreground" data-pricing-description>{description}</p>}
      <div className="mt-8 grid gap-6 md:grid-cols-2" data-pricing-grid>
        {cards.map(({ id, plan, title, description, features, buttonLabel }) => {
          const terms = offer[plan]
          if (terms?.monthlyPrice == null) return null
          const premium = plan === 'premium'
          const renewal = terms.renewalMonthlyPrice
          const zoneLine = terms.maxZones == null ? null
            : <BookingZones key="zones" max={terms.maxZones} premium={premium} language={language} />
          const insertAfter = Math.min(premium ? 1 : 2, features?.length ?? 0)
          return (
            <article key={id || plan} data-plan={plan} className="flex flex-col gap-4 rounded-xl border p-6">
              {premium && <p data-plan-badge>{labels.recommended}</p>}
              <h3 className="text-xl font-semibold" data-plan-name>{title}</h3>
              <p className="text-3xl font-semibold" data-plan-price>
                <span data-plan-amount>{formatPrice(terms.monthlyPrice)}</span>{' '}
                <small data-plan-interval>
                  {labels.month} · {renewal != null ? labels.firstYear : labels.fixedPrice}
                </small>
              </p>
              {renewal != null && (
                <p className="text-muted-foreground" data-plan-lead>{labels.renewal} — {formatPrice(renewal)} {labels.month}.</p>
              )}
              {premium && <p className="text-muted-foreground" data-plan-lead>{labels.premiumLead}</p>}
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
              <a href="#lead" className="mt-auto rounded-md bg-primary px-4 py-2 text-primary-foreground" data-plan-cta>
                {buttonLabel} <span aria-hidden="true">→</span>
              </a>
            </article>
          )
        })}
      </div>
    </section>
  )
}

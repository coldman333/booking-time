/**
 * On Railway staging, run with the service environment after deploying this code:
 * node --no-deprecation --import=tsx/esm scripts/update-platform-pricing.ts --with-demo-email
 * Set BOOKTIME_DEMO_EMAIL_TO to the approved recipient before running.
 */
import { createLocalReq, getPayload } from 'payload'

import config from '../src/payload.config.js'
import type { Page, PricingBlock } from '../src/payload-types.js'
import { getRelationshipID } from '../src/access/tenantAccess.js'

const offers = [
  { code: 'solo', name: 'Personal / Solo', zones: 1, month: 999, year: 10790 },
  { code: 'standard', name: 'Standard', zones: 3, month: 3900, year: 42120 },
  { code: 'premium', name: 'Premium', zones: 10, month: 6900, year: 74520 },
] as const

const copy = {
  uk: {
    heading: 'Три тарифи BookTime',
    description: 'За річної передоплати — 10% знижки на підписку. Кількість працівників не обмежена.',
    buttonLabel: 'Обрати тариф',
    solo: ['Базовий лендінг на піддомені BookTime', 'Один календар і один потік записів', 'Працівники можуть працювати позмінно'],
    standard: ['Розширений лендінг і власний домен', 'Перший рік домену включено при річній передоплаті', 'З другого року продовження домену оплачується окремо за фактичною ціною'],
    premium: ['Розширений лендінг і власний домен', 'Індивідуальний сайт — за запитом, умови узгоджуємо окремо', 'Перший рік домену включено при річній передоплаті', 'З другого року продовження домену оплачується окремо за фактичною ціною'],
  },
  en: {
    heading: 'Three BookTime plans',
    description: 'Save 10% on your subscription when you pay yearly. No staff limit.',
    buttonLabel: 'Choose a plan',
    solo: ['Basic landing page on a BookTime subdomain', 'One calendar and one booking stream', 'Staff can share the zone across shifts'],
    standard: ['Expanded landing page and a custom domain', 'First year of the domain included with annual prepayment', 'From year two, domain renewal is charged separately at actual cost'],
    premium: ['Expanded landing page and a custom domain', 'Custom website on request, with scope and pricing agreed separately', 'First year of the domain included with annual prepayment', 'From year two, domain renewal is charged separately at actual cost'],
  },
}

async function main() {
  const withDemoEmail = process.argv.includes('--with-demo-email')
  const onRailway = Boolean(process.env.RAILWAY_PROJECT_ID)
  if (onRailway && (process.env.RAILWAY_PROJECT_ID !== '27809391-9686-44e4-9629-624ca80d171a' ||
      process.env.RAILWAY_SERVICE_NAME !== 'bookingtime')) {
    throw new Error('Run this script in the bookingtime staging service.')
  }
  const recipient = process.env.BOOKTIME_DEMO_EMAIL_TO?.trim()
  if (withDemoEmail && (!recipient || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(recipient))) {
    throw new Error('Set BOOKTIME_DEMO_EMAIL_TO to a single email address.')
  }
  const payload = await getPayload({ config })
  try {
    const req = await createLocalReq({ context: { disableRevalidate: true } }, payload)
    const tx = await payload.db.beginTransaction()
    if (tx == null) throw new Error('A database transaction is required.')
    req.transactionID = tx
    const opts = { req, overrideAccess: true, depth: 0 } as const
    try {
      const forms = new Map<number, 'uk' | 'en'>()
      const ids = new Map<string, number>()
      for (const offer of offers) {
        const existing = await payload.find({
          ...opts, collection: 'billing-plans', limit: 1, where: { code: { equals: offer.code } },
        })
        const plan = existing.docs[0] ?? await payload.create({
          ...opts, collection: 'billing-plans', locale: 'uk',
          data: { code: offer.code, name: offer.name, maxResources: offer.zones, active: true },
        })
        const publishedPrice = async (interval: 'month' | 'year', amount: number) => {
          const { docs } = await payload.find({
            ...opts, collection: 'billing-prices', limit: 1, where: {
              plan: { equals: plan.id }, interval: { equals: interval }, amount: { equals: amount },
              currency: { equals: 'USD' }, status: { equals: 'published' }, renewalPrice: { exists: false },
            },
          })
          return (docs[0] ?? await payload.create({
            ...opts, collection: 'billing-prices',
            data: { plan: plan.id, name: `${offer.name} · ${interval}`, interval, amount, status: 'published', currency: 'USD' },
          })).id
        }
        const monthlyPrice = await publishedPrice('month', offer.month)
        const annualPrice = await publishedPrice('year', offer.year)
        if (!plan.active || plan.maxResources !== offer.zones ||
            getRelationshipID(plan.monthlyPrice) !== monthlyPrice || getRelationshipID(plan.annualPrice) !== annualPrice) {
          await payload.update({
            ...opts, collection: 'billing-plans', id: plan.id,
            data: { active: true, maxResources: offer.zones, monthlyPrice, annualPrice },
          })
        }
        ids.set(offer.code, plan.id)
      }

      for (const locale of ['uk', 'en'] as const) {
        const labels = copy[locale]
        for (const slug of ['home', 'booking']) {
          const { docs: [page] } = await payload.find({
            ...opts, collection: 'pages', locale, fallbackLocale: false, draft: false, limit: 1,
            where: { slug: { equals: slug }, tenant: { exists: false }, _status: { equals: 'published' } },
          })
          if (!page || !page.layout?.some((block) => block.blockType === 'pricing')) {
            throw new Error(`Missing published pricing block on ${slug} (${locale}).`)
          }
          if (withDemoEmail) {
            const formBlock = page.layout.find((block) => block.blockType === 'formBlock' && block.blockName === 'lead')
            const formID = formBlock?.blockType === 'formBlock' ? getRelationshipID(formBlock.form) : null
            if (formID == null) throw new Error(`Missing lead form on ${slug} (${locale}).`)
            if (forms.has(formID) && forms.get(formID) !== locale) {
              throw new Error('The demo forms must be separate for uk and en.')
            }
            forms.set(formID, locale)
          }
          const layout: Page['layout'] = page.layout.map((block) => {
            if (slug === 'home' && block.blockType === 'content' && block.blockName === 'stats') {
              const oldPrice = locale === 'uk' ? 'від $39' : 'from $39'
              const newPrice = locale === 'uk' ? 'від $9.99' : 'from $9.99'
              return JSON.parse(JSON.stringify(block, (key, value) =>
                key === 'text' && value === oldPrice ? newPrice : value,
              )) as typeof block
            }
            if (block.blockType !== 'pricing') return block
            const cards: PricingBlock['cards'] = offers.map(({ code, name }) => {
              const billingPlan = ids.get(code)
              if (billingPlan == null) throw new Error(`Missing plan ${code}.`)
              const previous = block.cards.find((card) => getRelationshipID(card.billingPlan) === billingPlan)
              return {
                ...previous, billingPlan, title: name,
                description: null,
                buttonLabel: previous?.buttonLabel || labels.buttonLabel,
                features: labels[code].map((text) => ({ text })),
              }
            })
            return { ...block, heading: labels.heading, description: labels.description, cards, showAnnual: true }
          })
          await payload.update({
            ...opts, collection: 'pages', id: page.id, locale, draft: false,
            context: { disableRevalidate: true }, data: { layout },
          })
        }
      }
      if (withDemoEmail && recipient) {
        for (const [id, locale] of forms) {
          const form = await payload.findByID({ ...opts, collection: 'forms', id })
          const expectedTitle = `BookTime demo request (${locale.toUpperCase()})`
          if (form.title !== expectedTitle || (form.emails?.length ?? 0) > 1) {
            throw new Error(`Review the notification setup for form ${id} before updating it.`)
          }
          const existing = form.emails?.[0]
          const subject = locale === 'uk' ? 'BookTime — нова заявка на демо' : 'BookTime — new demo request'
          await payload.update({
            ...opts, collection: 'forms', id,
            data: { emails: [{ ...existing, emailTo: recipient, cc: null, bcc: null, subject }] },
          })
        }
      }
      await payload.db.commitTransaction(tx)
      console.log('Updated pricing on platform Home and Booking in uk and en.')
      if (withDemoEmail) console.log(`Configured demo notifications for ${forms.size} forms.`)
    } catch (error) {
      await payload.db.rollbackTransaction(tx)
      throw error
    }
  } finally {
    await payload.destroy()
  }
}

main().then(() => process.exit(0)).catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})

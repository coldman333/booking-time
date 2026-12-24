/**
 * Puts the nail studio card first in the "Live demos" block of the platform home page, in uk and en.
 * A language that already has the card is left alone. Nothing else on the page is changed.
 *
 * Run after seed-demo-nails.ts, with the same commands:
 *   node --no-deprecation --require dotenv/config --import=tsx/esm scripts/add-nails-demo-card.ts check
 *   node --no-deprecation --require dotenv/config --import=tsx/esm scripts/add-nails-demo-card.ts apply
 * In the bookingtime Railway service, name the environment as well: ... apply staging | production
 */
import { fileURLToPath } from 'node:url'
import { createLocalReq, getPayload } from 'payload'

import config from '../src/payload.config.js'

const site = 'https://demo-nails.booktime.site/'
const copy = {
  uk: { title: 'Нігтьова студія', description: 'Манікюр, педикюр і нарощування, вибір майстрині та вільного часу.', buttonLabel: 'Переглянути демо', path: '' },
  en: { title: 'Nail studio', description: 'Manicure, pedicure and extensions, plus a choice of technician and free time.', buttonLabel: 'View demo', path: 'en' },
}

function checkTarget(environment: string | undefined) {
  if (['127.0.0.1', 'localhost'].includes(new URL(process.env.DATABASE_URL ?? '').hostname)) return 'local'
  const { RAILWAY_PROJECT_ID, RAILWAY_SERVICE_NAME, RAILWAY_ENVIRONMENT_NAME } = process.env
  if (RAILWAY_PROJECT_ID !== '27809391-9686-44e4-9629-624ca80d171a' || RAILWAY_SERVICE_NAME !== 'bookingtime') {
    throw new Error('Run this script locally or in the bookingtime Railway service.')
  }
  if (!environment || environment !== RAILWAY_ENVIRONMENT_NAME) {
    throw new Error(`This is the "${RAILWAY_ENVIRONMENT_NAME}" environment; add its name to the command to confirm.`)
  }
  return environment
}

async function main() {
  const [, , mode, environment] = process.argv
  if (mode !== 'check' && mode !== 'apply') throw new Error('Choose check or apply.')
  console.log(`Environment: ${checkTarget(environment)}`)

  const payload = await getPayload({ config })
  try {
    const req = await createLocalReq({ context: { disableRevalidate: true } }, payload)
    const transaction = await payload.db.beginTransaction()
    if (!transaction) throw new Error('A database transaction is required.')
    req.transactionID = transaction
    const options = { req, overrideAccess: true, depth: 0 } as const
    try {
      const { totalDocs } = await payload.count({
        ...options, collection: 'tenants', where: { slug: { equals: 'demo-nails' }, status: { equals: 'active' } },
      })
      if (!totalDocs) throw new Error('Run seed-demo-nails.ts first: the card would lead to a missing site.')
      for (const locale of ['uk', 'en'] as const) {
        const { docs: [page] } = await payload.find({
          ...options, collection: 'pages', locale, fallbackLocale: false, draft: false, limit: 1,
          where: { slug: { equals: 'home' }, tenant: { exists: false }, _status: { equals: 'published' } },
        })
        const demos = page?.layout?.find((block) => block.blockType === 'demos')
        if (!page || !demos) throw new Error(`Missing the live demos block on the platform home (${locale}).`)
        if (demos.cards.some(({ url }) => url.startsWith(site))) {
          console.log(`${locale}: the card is already there, nothing to do`)
          continue
        }
        console.log(`${locale}: ${mode === 'apply' ? 'adding' : 'would add'} the card before ${demos.cards.length} others`)
        if (mode === 'check') continue

        const { title, description, buttonLabel, path } = copy[locale]
        const { id: image } = await payload.create({
          ...options, collection: 'media', data: { alt: `${title} · BookTime` },
          filePath: fileURLToPath(new URL(`./fixtures/platform-demos/nails-${locale}.jpg`, import.meta.url)),
        })
        const card = { title, description, icon: 'beauty' as const, image, url: `${site}${path}`, buttonLabel }
        await payload.update({
          ...options, collection: 'pages', id: page.id, locale, draft: false,
          data: { layout: page.layout.map((block) => block === demos ? { ...demos, cards: [card, ...demos.cards] } : block) },
        })
      }
      if (mode === 'apply') await payload.db.commitTransaction(transaction)
      else await payload.db.rollbackTransaction(transaction)
    } catch (error) {
      await payload.db.rollbackTransaction(transaction)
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

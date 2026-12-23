/**
 * Adds the "Live demos" block to the platform home page in uk and en, right after the stats strip.
 * A language that already has the block is left alone, so later edits in the admin are never overwritten.
 *
 * Run after deploying the block, locally or in the bookingtime staging service:
 *   node --no-deprecation --import=tsx/esm scripts/add-platform-demos.ts check
 *   node --no-deprecation --import=tsx/esm scripts/add-platform-demos.ts apply
 */
import { fileURLToPath } from 'node:url'
import { createLocalReq, getPayload } from 'payload'

import config from '../src/payload.config.js'
import type { DemosBlock, Page } from '../src/payload-types.js'

const copy = {
  uk: {
    label: 'Живі демо',
    heading: 'Подивіться, що побачать ваші клієнти',
    description: 'Відкрийте робочий сайт на BookTime, оберіть послугу та вільний час так, як це зробить ваш клієнт.',
    buttonLabel: 'Переглянути демо',
    path: '',
    tire: ['Шиномонтаж', 'Послуги з цінами й тривалістю, вибір боксу та вільного часу.'],
    barber: ['Барбершоп', 'Стрижки й догляд за бородою, вибір крісла та вільного часу.'],
  },
  en: {
    label: 'Live demos',
    heading: 'See what your clients will see',
    description: 'Open a working BookTime website, then pick a service and a free time the way your client would.',
    buttonLabel: 'View demo',
    path: 'en',
    tire: ['Tire service', 'Services with prices and durations, plus a choice of bay and free time.'],
    barber: ['Barbershop', 'Haircuts and beard care, plus a choice of chair and free time.'],
  },
} as const

const demos = [
  { key: 'barber', icon: 'barber', site: 'demo-barbershop', image: 'barbershop' },
  { key: 'tire', icon: 'tire', site: 'demo-tire-service', image: 'tire-service' },
] as const

async function main() {
  const mode = process.argv[2]
  if (mode !== 'check' && mode !== 'apply') throw new Error('Choose check or apply.')
  const local = ['127.0.0.1', 'localhost'].includes(new URL(process.env.DATABASE_URL ?? '').hostname)
  const staging = process.env.RAILWAY_PROJECT_ID === '27809391-9686-44e4-9629-624ca80d171a' &&
    process.env.RAILWAY_SERVICE_NAME === 'bookingtime'
  if (!local && !staging) throw new Error('Run this script locally or in the bookingtime staging service.')

  const payload = await getPayload({ config })
  try {
    const req = await createLocalReq({ context: { disableRevalidate: true } }, payload)
    const transaction = await payload.db.beginTransaction()
    if (!transaction) throw new Error('A database transaction is required.')
    req.transactionID = transaction
    const options = { req, overrideAccess: true, depth: 0 } as const
    try {
      for (const locale of ['uk', 'en'] as const) {
        const { docs: [page] } = await payload.find({
          ...options, collection: 'pages', locale, fallbackLocale: false, draft: false, limit: 1,
          where: { slug: { equals: 'home' }, tenant: { exists: false }, _status: { equals: 'published' } },
        })
        if (!page?.layout?.length) throw new Error(`Missing published platform home (${locale}).`)
        if (page.layout.some((block) => block.blockType === 'demos')) {
          console.log(`${locale}: the block is already there, nothing to do`)
          continue
        }
        const stats = page.layout.findIndex((block) => block.blockType === 'content' && block.blockName === 'stats')
        if (stats < 0) throw new Error(`Missing the stats block on home (${locale}).`)
        console.log(`${locale}: ${mode === 'apply' ? 'adding' : 'would add'} ${demos.length} demos after block ${stats + 1} of ${page.layout.length}`)
        if (mode === 'check') continue

        const labels = copy[locale]
        const cards: DemosBlock['cards'] = []
        for (const { key, icon, site, image } of demos) {
          const [title, description] = labels[key]
          const { id } = await payload.create({
            ...options, collection: 'media', data: { alt: `${title} · BookTime` },
            filePath: fileURLToPath(new URL(`./fixtures/platform-demos/${image}-${locale}.jpg`, import.meta.url)),
          })
          cards.push({
            title, description, icon, image: id, buttonLabel: labels.buttonLabel,
            url: `https://${site}.booktime.site/${labels.path}`,
          })
        }
        const block: DemosBlock = {
          blockType: 'demos', label: labels.label, heading: labels.heading, description: labels.description, cards,
        }
        const layout: Page['layout'] = [...page.layout.slice(0, stats + 1), block, ...page.layout.slice(stats + 1)]
        await payload.update({
          ...options, collection: 'pages', id: page.id, locale, draft: false, data: { layout },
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

/**
 * Renames the old "Coldman" brand to "BookTime" in the platform `booking` landing page
 * (layout text and SEO fields, both languages) and in the titles of its lead forms.
 * Safe to run more than once. Tenant pages are never read or written.
 *
 * Run from the project root:
 *   NODE_OPTIONS="--no-deprecation --import=tsx/esm" node --env-file=.env scripts/rename-booking-brand.ts
 */
import { getPayload } from 'payload'

import config from '../src/payload.config.js'

const rename = <T,>(value: T): T => JSON.parse(JSON.stringify(value).replace(/Coldman/g, 'BookTime'))

async function main() {
  const payload = await getPayload({ config })
  for (const locale of ['uk', 'en'] as const) {
    const { docs: [page] } = await payload.find({
      collection: 'pages', locale, fallbackLocale: false, depth: 0, limit: 1, draft: true, overrideAccess: true,
      where: { and: [{ tenant: { exists: false } }, { slug: { equals: 'booking' } }] },
    })
    if (!page) throw new Error('The platform booking page does not exist.')
    const { hero, layout, meta } = page
    if (!JSON.stringify({ hero, layout, meta }).includes('Coldman')) {
      payload.logger.info(`Booking page (${locale}) has no Coldman mentions.`)
      continue
    }
    await payload.update({
      collection: 'pages', id: page.id, locale, depth: 0, overrideAccess: true, draft: false,
      // Next.js cache revalidation only works inside the app; restart or redeploy to see the change.
      context: { disableRevalidate: true },
      data: { hero: rename(hero), layout: rename(layout), meta: rename(meta), _status: 'published' },
    })
    payload.logger.info(`Booking page (${locale}) renamed to BookTime.`)
  }

  const { docs: forms } = await payload.find({
    collection: 'forms', depth: 0, pagination: false, overrideAccess: true, where: { title: { like: 'Coldman' } },
  })
  for (const form of forms) {
    await payload.update({ collection: 'forms', id: form.id, depth: 0, overrideAccess: true, data: { title: rename(form.title) } })
    payload.logger.info(`Form ${form.id} renamed to "${rename(form.title)}".`)
  }
  process.exit(0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

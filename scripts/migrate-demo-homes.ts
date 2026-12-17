// Run with the staging service environment and Node's --import=tsx/esm.
import { fileURLToPath } from 'node:url'
import { createLocalReq, getPayload } from 'payload'
import config from '../src/payload.config.js'
import type { Page } from '../src/payload-types.js'
import fixture from './fixtures/demo-homes.json' with { type: 'json' }

async function main() {
  if (process.env.RAILWAY_PROJECT_ID !== '27809391-9686-44e4-9629-624ca80d171a' ||
      process.env.RAILWAY_SERVICE_NAME !== 'bookingtime') {
    throw new Error('Run this data migration in the bookingtime staging service.')
  }
  const payload = await getPayload({ config })
  try {
    const req = await createLocalReq({ context: { disableRevalidate: true } }, payload)
    const transaction = await payload.db.beginTransaction()
    if (!transaction) throw new Error('A database transaction is required.')
    req.transactionID = transaction
    const options = { req, depth: 0, overrideAccess: true } as const
    try {
      for (const [slug, source] of Object.entries(fixture)) {
        const { docs: tenants } = await payload.find({
          ...options, collection: 'tenants', where: { slug: { equals: slug } }, limit: 2,
        })
        if (tenants.length !== 1) throw new Error(`Expected one tenant for ${slug}`)
        const tenant = tenants[0].id
        const ownership = { tenant: { equals: tenant } }
        const { docs: homes } = await payload.find({
          ...options, collection: 'pages', draft: true, where: { and: [ownership, { slug: { equals: 'home' } }] }, limit: 1,
        })
        if (homes.length) {
          payload.logger.info(`Skipping ${slug}: Home already exists.`)
          continue
        }

        const resources = new Map<number, number>()
        for (const { id, name, description, active } of source.resources) {
          const { docs } = await payload.find({
            ...options, collection: 'resources', where: { and: [ownership, { name: { equals: name } }] }, limit: 2,
          })
          if (docs.length > 1) throw new Error(`Ambiguous resource ${slug}/${name}`)
          const resource = docs[0] ?? await payload.create({
            ...options, collection: 'resources', data: { tenant, name, description, active },
          })
          resources.set(id, resource.id)
        }

        const services = new Map<number, number>()
        const addService = async (id: number): Promise<number> => {
          const mapped = services.get(id)
          if (mapped !== undefined) return mapped
          const uk = source.services.uk.find((item) => item.id === id)
          const en = source.services.en.find((item) => item.id === id)
          if (!uk || !en) throw new Error(`Missing service translations for ${slug}/${id}`)
          const parent = uk.parent == null ? null : await addService(uk.parent)
          const { docs } = await payload.find({
            ...options, collection: 'services', locale: 'uk', limit: 2,
            where: { and: [ownership, { name: { equals: uk.name } }, { level: { equals: uk.level } },
              parent === null ? { parent: { exists: false } } : { parent: { equals: parent } }] },
          })
          if (docs.length > 1) throw new Error(`Ambiguous service ${slug}/${uk.name}`)
          const resourceIDs = uk.resources.map((key: number) => {
            const mappedResource = resources.get(key)
            if (mappedResource === undefined) throw new Error(`Missing resource ${slug}/${key}`)
            return mappedResource
          })
          const { name, description, durationMinutes, bufferMinutes, sortOrder, active, bookable, price } = uk
          const service = docs[0] ?? await payload.create({
            ...options, collection: 'services', locale: 'uk',
            data: { tenant, name, description, level: uk.level as 'group' | 'service' | 'subservice',
              parent, resources: resourceIDs, durationMinutes, bufferMinutes, sortOrder, active, bookable, price },
          })
          if (!docs.length) await payload.update({
            ...options, collection: 'services', locale: 'en', id: service.id,
            data: { name: en.name, description: en.description },
          })
          services.set(id, service.id)
          return service.id
        }

        const media = new Map<number, number>()
        for (const { id, filename } of source.media) {
          if (!filename) continue
          const { docs } = await payload.find({
            ...options, collection: 'media', where: { and: [ownership, { filename: { equals: filename } }] }, limit: 2,
          })
          if (docs.length > 1) throw new Error(`Ambiguous media ${slug}/${filename}`)
          const asset = docs[0] ?? await payload.create({
            ...options, collection: 'media', data: { tenant },
            filePath: fileURLToPath(new URL('./fixtures/' + filename, import.meta.url)),
          })
          media.set(id, asset.id)
        }

        let pageID: number | undefined
        for (const locale of ['uk', 'en'] as const) {
          const page = structuredClone(source[locale]) as unknown as Pick<Page, 'title' | 'hero' | 'layout' | 'brand' | 'contact' | 'meta'>
          if (typeof page.meta?.image === 'number') page.meta.image = media.get(page.meta.image) ?? null
          page.layout = page.layout.filter((block) => block.blockType !== 'mediaBlock' ||
            (typeof block.media === 'number' && media.has(block.media)))
          for (const block of page.layout) {
            if (block.blockType === 'mediaBlock' && typeof block.media === 'number') {
              block.media = media.get(block.media)!
            }
            if (block.blockType !== 'serviceCatalog') continue
            for (const group of block.groups ?? []) {
              if (typeof group.service === 'number') group.service = await addService(group.service)
              for (const item of group.services ?? []) {
                if (typeof item.service === 'number') item.service = await addService(item.service)
                for (const child of item.subservices ?? []) {
                  if (typeof child.service === 'number') child.service = await addService(child.service)
                }
              }
            }
          }
          const data = { ...page, tenant, slug: 'home', generateSlug: false, _status: 'published' as const }
          const write = { ...options, collection: 'pages' as const, locale, draft: false as const, data }
          const result = pageID === undefined
            ? await payload.create(write)
            : await payload.update({ ...write, id: pageID })
          pageID = result.id
        }
      }
      await payload.db.commitTransaction(transaction)
    } catch (error) {
      await payload.db.rollbackTransaction(transaction)
      throw error
    }
  } finally {
    await payload.destroy()
  }
}

main().then(() => process.exit(0)).catch((error) => {
  console.error(error)
  process.exit(1)
})

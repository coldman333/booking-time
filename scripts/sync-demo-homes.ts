// Carries the demo tenants' content between databases. Run with Node's --import=tsx/esm.
//   export  save the local demo content to fixtures/demo-homes-sync.json
//   check   list what apply would change, without writing
//   apply   write the saved content in one transaction
import { readFileSync, writeFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import config from '../src/payload.config.js'
import type { Page, Schedule, Service } from '../src/payload-types.js'

const slugs = ['demo-barbershop', 'demo-tire-service']
const locales = ['uk', 'en'] as const
const file = new URL('./fixtures/demo-homes-sync.json', import.meta.url)

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

/** Row IDs differ between databases. */
function withoutIDs(value: unknown): Json {
  if (Array.isArray(value)) return value.map(withoutIDs)
  if (!value || typeof value !== 'object') return (value ?? null) as Json
  return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'id').map(([key, item]) => [key, withoutIDs(item)]))
}

const relationID = (value: unknown) =>
  Number(value && typeof value === 'object' && 'id' in value ? value.id : value) || 0

/** Zones keep their number when renamed: "Bay 2" and "Бокс 2" are the same zone. */
function zoneNumber(name: string) {
  const number = /(\d+)\s*$/.exec(name)?.[1]
  if (!number) throw new Error(`Zone "${name}" has no number at the end; rename it before syncing.`)
  return number
}

async function read(payload: Payload, req: PayloadRequest, slug: string) {
  const options = { req, depth: 0, overrideAccess: true } as const
  const { docs: tenants } = await payload.find({ ...options, collection: 'tenants', where: { slug: { equals: slug } }, limit: 2 })
  if (tenants.length !== 1) throw new Error(`Expected one tenant for ${slug}`)
  const tenant = tenants[0].id
  const all = { ...options, pagination: false as const, where: { tenant: { equals: tenant } } }
  const { docs: resources } = await payload.find({ ...all, collection: 'resources' })
  const { docs: schedules } = await payload.find({ ...all, collection: 'schedules' })
  const { docs: services } = await payload.find({ ...all, collection: 'services', locale: 'uk' })
  const { docs: homes } = await payload.find({
    ...options, collection: 'pages', limit: 2, where: { and: [{ tenant: { equals: tenant } }, { slug: { equals: 'home' } }] },
  })
  if (homes.length !== 1) throw new Error(`Expected one Home page for ${slug}`)

  const zones = new Map(resources.map((resource) => [zoneNumber(resource.name), resource]))
  if (zones.size !== resources.length) throw new Error(`Zone numbers repeat in ${slug}`)
  const numbers = new Map(resources.map((resource) => [resource.id, zoneNumber(resource.name)]))
  const serviceKey = (service: Service) => `${service.level}: ${service.name}`
  const byKey = new Map(services.map((service) => [serviceKey(service), service]))
  if (byKey.size !== services.length) throw new Error(`Service names repeat in ${slug}`)
  const scheduleOf = (resource: number) => schedules.find((schedule) => relationID(schedule.resource) === resource)

  const pages = {} as Record<(typeof locales)[number], Page>
  for (const locale of locales) {
    pages[locale] = await payload.findByID({ ...options, collection: 'pages', id: homes[0].id, locale, fallbackLocale: false })
  }

  const content = {
    zones: Object.fromEntries([...zones].sort().map(([number, { id, name, description }]) => {
      const schedule = scheduleOf(id)
      return [number, {
        name, description: description ?? null,
        schedule: schedule ? withoutIDs({
          slotDuration: schedule.slotDuration, bufferBetweenSlots: schedule.bufferBetweenSlots ?? 0, weeklyHours: schedule.weeklyHours,
        }) : null,
      }]
    })),
    services: Object.fromEntries([...byKey].sort().map(([key, service]) => [key, {
      durationMinutes: service.durationMinutes ?? null,
      bufferMinutes: service.bufferMinutes ?? 0,
      zones: (service.resources ?? []).map((resource) => numbers.get(relationID(resource)) ?? '?').sort(),
    }])),
    contact: withoutIDs({ email: pages.uk.contact?.email, phone: pages.uk.contact?.phone, address: pages.uk.contact?.address }),
    pages: Object.fromEntries(locales.map((locale) => {
      const { hero, layout, meta } = pages[locale]
      const booking = layout.find((block) => block.blockType === 'booking')
      const faq = layout.find((block) => block.blockType === 'faq')
      if (hero.media && relationID(hero.media) !== relationID(meta?.image)) {
        throw new Error(`${slug}/${locale}: the hero picture must match the SEO picture to be carried over.`)
      }
      return [locale, {
        hero: withoutIDs({ type: hero.type, richText: hero.richText, links: hero.links ?? [], picture: Boolean(hero.media) }),
        booking: withoutIDs({ title: booking?.title, richText: booking?.richText }),
        faq: withoutIDs({ heading: faq?.heading, items: faq?.items ?? [] }),
        pictureBlock: layout.some((block) => block.blockType === 'mediaBlock'),
      }]
    })),
  }
  return { content, tenant, zones, byKey, pages, pageID: homes[0].id, scheduleOf, options }
}

type State = Awaited<ReturnType<typeof read>>
type Content = State['content']

function differences(from: unknown, to: unknown, path: string): string[] {
  if (isDeepStrictEqual(from, to)) return []
  const nested = (value: unknown): value is Record<string, unknown> =>
    Boolean(value) && typeof value === 'object' && !Array.isArray(value) && !('root' in (value as object))
  if (nested(from) && nested(to)) {
    return [...new Set([...Object.keys(from), ...Object.keys(to)])]
      .flatMap((key) => differences(from[key], to[key], `${path} / ${key}`))
  }
  const short = (value: unknown) => {
    const text = JSON.stringify(value) ?? 'missing'
    return text.length > 90 ? `${text.slice(0, 90)}…` : text
  }
  return [`${path}: ${short(from)} -> ${short(to)}`]
}

async function write(payload: Payload, state: State, target: Content) {
  const { tenant, zones, byKey, pages, pageID, scheduleOf, options } = state
  for (const [number, { name, description, schedule }] of Object.entries(target.zones)) {
    const resource = zones.get(number)
    if (!resource) throw new Error(`Zone ${number} is missing`)
    await payload.update({ ...options, collection: 'resources', id: resource.id, data: { name, description } })
    if (!schedule) continue
    const data = schedule as unknown as Pick<Schedule, 'slotDuration' | 'bufferBetweenSlots' | 'weeklyHours'>
    const existing = scheduleOf(resource.id)
    if (existing) await payload.update({ ...options, collection: 'schedules', id: existing.id, data })
    else await payload.create({ ...options, collection: 'schedules', data: { ...data, tenant, resource: resource.id } })
  }
  // Groups first: a service may only use zones of its group.
  for (const [key, service] of Object.entries(target.services).sort(([a], [b]) => a.localeCompare(b))) {
    const existing = byKey.get(key)
    if (!existing) throw new Error(`Service "${key}" is missing`)
    await payload.update({
      ...options, collection: 'services', id: existing.id, locale: 'uk',
      data: {
        durationMinutes: service.durationMinutes, bufferMinutes: service.bufferMinutes,
        resources: service.zones.map((number) => zones.get(number)!.id),
      },
    })
  }
  for (const locale of locales) {
    const page = pages[locale]
    const { hero, booking, faq, pictureBlock } = target.pages[locale]
    const { picture, ...heroData } = hero as { picture: boolean }
    const media = picture ? relationID(page.meta?.image) : null
    if (picture && !media) throw new Error(`${locale}: the page has no SEO picture for the hero`)
    const layout = page.layout
      .filter((block) => pictureBlock || block.blockType !== 'mediaBlock')
      .map((block) => block.blockType === 'booking' ? { ...block, ...(booking as object) }
        : block.blockType === 'faq' ? { ...block, ...(faq as object) } : block)
    await payload.update({
      ...options, collection: 'pages', id: pageID, locale, draft: false,
      data: {
        hero: { ...heroData, media } as Page['hero'], layout: layout as Page['layout'],
        contact: target.contact as Page['contact'], _status: 'published',
      },
    })
  }
}

async function main() {
  const mode = process.argv[2]
  if (!mode || !['export', 'check', 'apply'].includes(mode)) throw new Error('Choose export, check or apply.')
  const local = ['127.0.0.1', 'localhost'].includes(new URL(process.env.DATABASE_URL ?? '').hostname)
  const staging = process.env.RAILWAY_PROJECT_ID === '27809391-9686-44e4-9629-624ca80d171a' &&
    process.env.RAILWAY_SERVICE_NAME === 'bookingtime'
  if (!(local || (staging && mode !== 'export'))) {
    throw new Error('Run export locally, and check or apply locally or in the bookingtime staging service.')
  }

  const payload = await getPayload({ config })
  try {
    const req = await createLocalReq({ context: { disableRevalidate: true } }, payload)
    if (mode === 'export') {
      const content: Record<string, Content> = {}
      for (const slug of slugs) content[slug] = (await read(payload, req, slug)).content
      writeFileSync(file, `${JSON.stringify(content, null, 2)}\n`)
      console.log(`Saved ${slugs.join(', ')}`)
      return
    }
    const saved = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Content>
    const transaction = await payload.db.beginTransaction()
    if (!transaction) throw new Error('A database transaction is required.')
    req.transactionID = transaction
    try {
      for (const slug of slugs) {
        const state = await read(payload, req, slug)
        const changes = differences(state.content, saved[slug], slug)
        console.log(changes.length ? changes.join('\n') : `${slug}: no differences`)
        if (mode === 'check' || !changes.length) continue
        await write(payload, state, saved[slug])
        const left = differences((await read(payload, req, slug)).content, saved[slug], slug)
        if (left.length) throw new Error(`Not everything was applied:\n${left.join('\n')}`)
        console.log(`${slug}: applied`)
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

main().then(() => process.exit(0)).catch((error) => {
  console.error(error)
  process.exit(1)
})

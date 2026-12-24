/**
 * Creates the nail studio demo: tenant, three technicians with hours, services and the uk/en Home page.
 * Only the demo-nails tenant is touched. Anything that already exists is left alone, so later edits
 * in the admin are never overwritten and the script can be run again.
 *
 * Locally:
 *   node --no-deprecation --require dotenv/config --import=tsx/esm scripts/seed-demo-nails.ts check
 *   node --no-deprecation --require dotenv/config --import=tsx/esm scripts/seed-demo-nails.ts apply
 * In the bookingtime Railway service, name the environment as well: ... apply staging | production
 */
import { fileURLToPath } from 'node:url'
import { createLocalReq, getPayload } from 'payload'

import config from '../src/payload.config.js'
import type { Page } from '../src/payload-types.js'

const slug = 'demo-nails'
const brand = 'Demo Nail Studio'
// Photo by Giorgio Trovato, Unsplash License: https://unsplash.com/photos/gb6gtiTZKB8
// fixtures/demo-nails-studio.jpg is our own drawing, kept as a replacement.
const picture = 'demo-nails-photo.jpg'
const pictureAlt = 'Майстриня працює над нігтями клієнтки у студії'
const slotDuration = 30

const zones = [
  { name: 'Аліна · стіл 1', description: 'Манікюр і нарощування', startTime: '10:00', endTime: '19:00' },
  { name: 'Марта · стіл 2', description: 'Манікюр, нарощування та педикюр', startTime: '09:00', endTime: '18:00' },
  { name: 'Софія · стіл 3', description: 'Манікюр і педикюр', startTime: '11:00', endTime: '20:00' },
]

type Text = { uk: string; en: string }
/** Prices are in hryvnias. Durations are whole slots. `zones` narrows the group's list, counted from 1. */
type ServiceData = { name: Text; description: Text; price: number; minutes: number; zones?: number[] }
const groups: { name: Text; services: ServiceData[] }[] = [
  {
    name: { uk: 'Манікюр', en: 'Manicure' },
    services: [
      { name: { uk: 'Манікюр із покриттям гель-лаком', en: 'Gel polish manicure' }, price: 750, minutes: 120,
        description: { uk: 'Зняття, обробка, вирівнювання та покриття в один тон.', en: 'Removal, nail care, levelling and a one-color coat.' } },
      { name: { uk: 'Манікюр без покриття', en: 'Manicure without polish' }, price: 450, minutes: 60,
        description: { uk: 'Форма, обробка кутикули та догляд олією.', en: 'Shaping, cuticle care and nourishing oil.' } },
      { name: { uk: 'Зняття покриття', en: 'Polish removal' }, price: 200, minutes: 30,
        description: { uk: 'Обережне зняття гель-лаку без манікюру.', en: 'Gentle gel polish removal without a manicure.' } },
      { name: { uk: 'Дизайн нігтів', en: 'Nail design' }, price: 250, minutes: 30,
        description: { uk: 'Френч, малюнок або втирка на готове покриття.', en: 'French tips, artwork or chrome over a finished coat.' } },
    ],
  },
  {
    name: { uk: 'Нарощування та педикюр', en: 'Extensions & pedicure' },
    services: [
      { name: { uk: 'Нарощування нігтів', en: 'Nail extensions' }, price: 1400, minutes: 180, zones: [1, 2],
        description: { uk: 'Моделювання гелем і покриття в один тон.', en: 'Gel sculpting with a one-color coat.' } },
      { name: { uk: 'Корекція нарощених нігтів', en: 'Extension refill' }, price: 1000, minutes: 150, zones: [1, 2],
        description: { uk: 'Оновлення довжини, форми та покриття.', en: 'Refreshed length, shape and color.' } },
      { name: { uk: 'Педикюр із покриттям гель-лаком', en: 'Gel polish pedicure' }, price: 950, minutes: 120, zones: [2, 3],
        description: { uk: 'Обробка стоп і пальців, покриття в один тон.', en: 'Foot and toe care with a one-color coat.' } },
      { name: { uk: 'Педикюр без покриття', en: 'Pedicure without polish' }, price: 700, minutes: 90, zones: [2, 3],
        description: { uk: 'Обробка стоп і пальців, догляд кремом.', en: 'Foot and toe care finished with cream.' } },
    ],
  },
]

const contact = { email: 'info@demo-nails.example', phone: '+38 (067) 000-00-00', address: 'вул. Демонстраційна, 1, Київ' }

const copy = {
  uk: {
    title: 'Манікюр у зручний для вас час',
    intro: 'Доглянуті нігті, спокійна атмосфера та майстриня, яку ви обираєте самі. Запишіться онлайн за хвилину, без дзвінків і листування.',
    book: 'Записатися онлайн', prices: 'Дивитись ціни',
    booking: 'Запис на манікюр і педикюр',
    bookingText: [
      'Оберіть послугу, майстриню, день і час, а потім залиште контакти.',
      'Календар показує лише той час, якого вистачить на обрану послугу.',
    ],
    catalog: 'Послуги та ціни', catalogIntro: 'Натисніть на послугу, щоб одразу обрати час.',
    about: 'Про студію', aboutHeading: 'Невелика студія, де все продумано',
    aboutText: 'Три майстрині, три робочі місця та запис без черг.',
    cards: [
      ['beauty', 'Ваша майстриня', 'Аліна й Марта роблять нарощування, Марта й Софія — педикюр. Манікюр виконує кожна.'],
      ['confirmation', 'Чисті інструменти', 'Інструменти стерилізуємо після кожної клієнтки, а пилки беремо нові.'],
      ['calendar', 'Час без поспіху', 'На кожну послугу відведено достатньо часу, тож ваш візит починається вчасно.'],
    ],
    faq: 'Часті запитання',
    questions: [
      ['Як записатися?', 'Оберіть послугу, майстриню, день і час. Залиште телефон та електронну пошту й надішліть заявку.'],
      ['Чи входить зняття старого покриття?', 'Так, у манікюр із покриттям гель-лаком зняття вже входить. Окремо його варто обирати, якщо нове покриття не потрібне.'],
      ['Скільки триває манікюр?', 'Манікюр із покриттям займає 2 години, без покриття — 1 годину. Тривалість указана біля кожної послуги.'],
      ['Коли запис підтверджено?', 'Після надсилання заявка очікує підтвердження. Про зміну статусу повідомимо електронною поштою.'],
    ],
  },
  en: {
    title: 'A manicure at a time that suits you',
    intro: 'Well-kept nails, a calm studio and a technician you choose yourself. Book online in a minute, with no calls or messages.',
    book: 'Book online', prices: 'View prices',
    booking: 'Book a manicure or pedicure',
    bookingText: [
      'Choose a service, technician, day and time, then leave your contact details.',
      'The calendar only shows times long enough for the selected service.',
    ],
    catalog: 'Services and prices', catalogIntro: 'Tap a service to choose a time right away.',
    about: 'About the studio', aboutHeading: 'A small studio with every detail in place',
    aboutText: 'Three technicians, three tables and no waiting in line.',
    cards: [
      ['beauty', 'Your technician', 'Alina and Marta do extensions, Marta and Sofiia do pedicures. All three do manicures.'],
      ['confirmation', 'Clean tools', 'We sterilize the tools after every client and use new nail files.'],
      ['calendar', 'No rush', 'Every service has enough time set aside, so your visit starts on schedule.'],
    ],
    faq: 'Frequently asked questions',
    questions: [
      ['How do I book?', 'Choose a service, technician, day and time. Enter your phone and email, then submit your request.'],
      ['Is removing the old polish included?', 'Yes, a gel polish manicure includes removal. Choose it separately only if you do not need a new coat.'],
      ['How long does a manicure take?', 'A gel polish manicure takes 2 hours, and one without polish takes 1 hour. The duration is shown next to each service.'],
      ['When is my booking confirmed?', 'After you submit your request, it is pending confirmation. We will email you when its status changes.'],
    ],
  },
} as const

const node = { format: '' as const, indent: 0, version: 1, direction: 'ltr' as const }
const textNode = (text: string) => ({ type: 'text', mode: 'normal', style: '', detail: 0, format: 0, version: 1, text })
const heading = (tag: 'h1' | 'h2' | 'h3', text: string) => ({ ...node, type: 'heading', tag, children: [textNode(text)] })
const paragraph = (text: string) => ({ ...node, type: 'paragraph', textFormat: 0, children: [textNode(text)] })
const richText = (...children: { type: string; version: number }[]) => ({ root: { ...node, type: 'root', children } })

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
    const options = { req, depth: 0, overrideAccess: true } as const

    const { docs: [found] } = await payload.find({ ...options, collection: 'tenants', where: { slug: { equals: slug } }, limit: 1 })
    if (mode === 'check') {
      if (!found) {
        console.log(`${slug} is missing: apply would create the tenant, ${zones.length} technicians, ` +
          `${groups.flatMap(({ services }) => services).length} services, a picture and the Home page (uk, en)`)
        return
      }
      const where = { tenant: { equals: found.id } }
      const { totalDocs: resources } = await payload.count({ ...options, collection: 'resources', where })
      const { totalDocs: services } = await payload.count({ ...options, collection: 'services', where: { ...where, level: { equals: 'service' } } })
      const { totalDocs: pages } = await payload.count({ ...options, collection: 'pages', where: { ...where, slug: { equals: 'home' } } })
      console.log(`${slug} exists: ${resources} technicians, ${services} services, ${pages} Home page`)
      return
    }

    const transaction = await payload.db.beginTransaction()
    if (!transaction) throw new Error('A database transaction is required.')
    req.transactionID = transaction
    try {
      const tenant = found?.id ?? (await payload.create({
        ...options, collection: 'tenants',
        data: { name: brand, slug, status: 'active', tier: 'free', timeZone: 'Europe/Kyiv', currency: 'UAH', maxResources: zones.length },
      })).id
      const ownership = { tenant: { equals: tenant } }
      const report = (what: string, exists: unknown) => console.log(`${exists ? 'kept   ' : 'created'} ${what}`)
      report(`tenant ${slug}`, found)

      const resourceIDs: number[] = []
      for (const { name, description, startTime, endTime } of zones) {
        const { docs: [existing] } = await payload.find({
          ...options, collection: 'resources', limit: 1, where: { ...ownership, name: { equals: name } },
        })
        const id = existing?.id ?? (await payload.create({
          ...options, collection: 'resources', data: { tenant, name, description, active: true },
        })).id
        resourceIDs.push(id)
        report(`technician ${name}`, existing)
        const { totalDocs } = await payload.count({ ...options, collection: 'schedules', where: { ...ownership, resource: { equals: id } } })
        if (!totalDocs) await payload.create({
          ...options, collection: 'schedules',
          data: {
            tenant, resource: id, slotDuration, bufferBetweenSlots: 0,
            weeklyHours: (['1', '2', '3', '4', '5', '6', '7'] as const).map((day) => ({ day, startTime, endTime })),
          },
        })
      }

      const addService = async (
        level: 'group' | 'service', parent: number | null, sortOrder: number, name: Text, extra: object, description?: Text,
      ) => {
        const { docs: [existing] } = await payload.find({
          ...options, collection: 'services', locale: 'uk', limit: 1,
          where: { ...ownership, level: { equals: level }, name: { equals: name.uk } },
        })
        report(`${level} ${name.uk}`, existing)
        if (existing) return existing.id
        const { id } = await payload.create({
          ...options, collection: 'services', locale: 'uk',
          data: { tenant, level, parent, sortOrder, name: name.uk, description: description?.uk, active: true, bufferMinutes: 0, ...extra },
        })
        await payload.update({ ...options, collection: 'services', id, locale: 'en', data: { name: name.en, description: description?.en } })
        return id
      }
      const catalog: { name: Text; service: number; services: { service: number; price: number }[] }[] = []
      for (const [index, group] of groups.entries()) {
        const parent = await addService('group', null, index, group.name, { resources: resourceIDs, bookable: false })
        const services: { service: number; price: number }[] = []
        for (const { name, description, price, minutes, zones: own } of group.services) {
          const service = await addService('service', parent, (index + 1) * 10 + services.length, name, {
            price: price * 100, durationMinutes: minutes, bookable: true, resources: (own ?? []).map((number) => resourceIDs[number - 1]),
          }, description)
          services.push({ service, price })
        }
        catalog.push({ name: group.name, service: parent, services })
      }

      const { docs: [home] } = await payload.find({
        ...options, collection: 'pages', draft: true, limit: 1, where: { ...ownership, slug: { equals: 'home' } },
      })
      report('Home page', home)
      if (!home) {
        const { docs: [asset] } = await payload.find({
          ...options, collection: 'media', limit: 1, where: { ...ownership, filename: { equals: picture } },
        })
        const media = asset?.id ?? (await payload.create({
          ...options, collection: 'media', data: { tenant, alt: pictureAlt },
          filePath: fileURLToPath(new URL(`./fixtures/${picture}`, import.meta.url)),
        })).id

        let pageID: number | undefined
        for (const locale of ['uk', 'en'] as const) {
          const text = copy[locale]
          const link = (label: string, url: string, appearance: 'default' | 'outline') =>
            ({ link: { type: 'custom' as const, label, url, appearance } })
          const layout: Page['layout'] = [
            { blockType: 'booking', title: text.booking, richText: richText(...text.bookingText.map(paragraph)) },
            {
              blockType: 'serviceCatalog', title: text.catalog, intro: text.catalogIntro, showBooking: true,
              groups: catalog.map(({ name, service, services }) => ({ name: name[locale], service, services })),
            },
            {
              blockType: 'content', blockName: 'about', subtitle: text.about, cardLayout: 'three',
              columns: [
                { size: 'full', richText: richText(heading('h2', text.aboutHeading), paragraph(text.aboutText)) },
                ...text.cards.map(([icon, title, description]) => ({
                  size: 'oneThird' as const, icon, richText: richText(heading('h3', title), paragraph(description)),
                })),
              ],
            },
            { blockType: 'faq', heading: text.faq, items: text.questions.map(([question, answer]) => ({ question, answer })) },
          ]
          const data = {
            tenant, slug: 'home', generateSlug: false, title: text.title, layout, contact, _status: 'published' as const,
            brand: { name: brand, primaryColor: '#9b2c4f' },
            hero: {
              type: 'highImpact' as const, media, richText: richText(heading('h1', text.title), paragraph(text.intro)),
              links: [link(text.book, '#booking', 'default'), link(text.prices, '#pricing', 'outline')],
            },
            meta: { title: `${text.title} | ${brand}`, description: text.intro, image: media },
          }
          const write = { ...options, collection: 'pages' as const, locale, draft: false as const, data }
          pageID = (pageID === undefined ? await payload.create(write) : await payload.update({ ...write, id: pageID })).id
        }
      }
      await payload.db.commitTransaction(transaction)
      console.log('Applied')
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

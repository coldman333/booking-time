/**
 * Fills the platform home page (`/`, slug `home`, no tenant) with the BookTime landing content.
 *
 * Run from the project root:
 *   NODE_OPTIONS="--no-deprecation --import=tsx/esm" node --env-file=.env scripts/seed-platform-home.ts
 *
 * Pricing cards, FAQ and the lead form are copied from the platform `booking` page, so the billing
 * plans and the form stay the ones already configured there. The existing "Booking demos" call to
 * action on the home page is kept. Tenant pages are never read or written.
 */
import { getPayload } from 'payload'

import config from '../src/payload.config.js'
import type { Page } from '../src/payload-types.js'

type Layout = NonNullable<Page['layout']>
type Block = Layout[number]
type Locale = 'uk' | 'en'
type Inline = string | { text: string; bold?: boolean; italic?: boolean }

const text = (value: Inline) => {
  const { text, bold, italic } = typeof value === 'string' ? { text: value } : value
  return { type: 'text', text, mode: 'normal', style: '', detail: 0, format: (bold ? 1 : 0) | (italic ? 2 : 0), version: 1 }
}
const heading = (tag: 'h1' | 'h2' | 'h3', ...children: Inline[]) =>
  ({ type: 'heading', tag, format: '', indent: 0, version: 1, direction: 'ltr', children: children.map(text) })
const paragraph = (...children: Inline[]) =>
  ({ type: 'paragraph', format: '', indent: 0, version: 1, direction: 'ltr', textFormat: 0, children: children.map(text) })
const list = (items: Inline[][]) => ({
  type: 'list', listType: 'bullet', tag: 'ul', start: 1, format: '', indent: 0, version: 1, direction: 'ltr',
  children: items.map((children, index) => ({ type: 'listitem', value: index + 1, format: '', indent: 0, version: 1, direction: 'ltr', children: children.map(text) })),
})
const richText = (...children: object[]) =>
  ({ root: { type: 'root', format: '', indent: 0, version: 1, direction: 'ltr', children } }) as never

type Column = { icon?: string; subtitle?: string; size?: 'full' | 'half' | 'oneThird'; body: object[] }
const content = (blockName: string, columns: Column[], options: { cardLayout?: 'three' | 'four'; subtitle?: string } = {}): Block => ({
  blockType: 'content',
  blockName,
  subtitle: options.subtitle ?? null,
  cardLayout: options.cardLayout ?? null,
  columns: columns.map(({ icon, subtitle, size, body }) => ({
    size: size ?? 'oneThird', icon: (icon ?? null) as never, subtitle: subtitle ?? null, enableLink: false, richText: richText(...body),
  })),
} as Block)

const card = (title: string, body: string, extra: Omit<Column, 'body'> = {}): Column =>
  ({ ...extra, body: [heading('h3', title), paragraph(body)] })

const copy = {
  uk: {
    title: 'BookTime — онлайн-запис для локального бізнесу',
    description: 'BookTime — платформа онлайн-бронювання для шиномонтажів, СТО, барбершопів і салонів краси. Сайт із записом на вільні слоти, адмін-панель і нагадування клієнтам за фіксовану щомісячну ціну.',
    hero: [heading('h1', 'Клієнти ', { text: 'записуються', italic: true }, ' самі. Ви — ', { text: 'працюєте.', bold: true }),
      paragraph('BookTime — платформа онлайн-бронювання для шиномонтажів, СТО, барбершопів і салонів. Власний сайт із записом на вільні слоти, адмін-панель і нагадування клієнтам — за фіксовану щомісячну ціну.')],
    eyebrow: 'Онлайн-запис для локального бізнесу',
    demo: 'Запросити демо', prices: 'Дивитись тарифи',
    stats: [['2–3 тиж.', 'від заявки до запуску сайту'], ['від $9.99', 'на місяць, без оплати за запуск'], ['до 10', 'зон: боксів, крісел, майстрів'], ['24/7', 'клієнти записуються без дзвінків']],
    industries: {
      eyebrow: 'Для кого', title: 'Для бізнесу, де день вимірюється записами',
      lead: 'Одна платформа — різні сценарії. Налаштовуємо тривалість послуг, зони та графік під вашу реальну потужність. Також працюємо зі SPA, грумінгом, клініками та іншими локальними сервісами.',
      cards: [['tire', 'Шиномонтаж', 'Сезонна заміна, балансування, зберігання шин. Пікові тижні без черг.', '4 бокси'],
        ['garage', 'СТО та автосервіси', 'Підйомники, механіки, діагностика. Різна тривалість робіт.', '3 механіки'],
        ['barber', 'Барбершопи', 'Майстри, крісла, постійні клієнти і запис до «свого» барбера.', '5 барберів'],
        ['beauty', 'Салони краси', 'Манікюр, брови, вії, SPA. Кілька майстрів і кабінетів.', '8 робочих місць']],
    },
    how: {
      eyebrow: 'Як це працює', title: 'Від заявки до підтвердженого запису — 5 кроків',
      steps: [['Обирає послугу', 'Клієнт бачить ціни й тривалість і вибирає потрібне.'], ['Бере вільний слот', 'Тільки реальні вікна з урахуванням графіка та перерв.'],
        ['Заявка в панелі', 'Ви бачите клієнта, послугу, авто чи майстра.'], ['Підтверджуєте', 'Одним кліком або переносите запис на інший час.'],
        ['Нагадування', 'Email, Telegram або SMS — за добу до візиту.']],
    },
    product: {
      eyebrow: 'Адмін-панель', title: 'Увесь день — на одному екрані',
      lead: 'Календар по зонах, статуси, історія клієнтів. Працює з телефона, планшета й комп’ютера.',
      items: [['Календар по боксах і майстрах', 'Кожна зона має свій графік і перерви'], ['Ручні та онлайн-записи разом', 'Додавайте дзвінки без подвійних бронювань'],
        ['Портал клієнта', 'Перегляд, перенесення і скасування за посиланням']],
    },
    features: {
      eyebrow: 'Можливості', title: 'Усе, щоб запис працював як бізнес-процес',
      cards: [['calendar', 'Базово', 'Тайм-слоти', 'Тривалість, графік, перерви, вихідні та буфери між записами.'],
        ['zones', 'Базово', 'Зони обслуговування', 'Бокси, крісла, кабінети: до 3 у Standard, до 10 у Premium.'],
        ['confirmation', 'Базово', 'Підтвердження', 'Автоматично або вручну: прийняти, відхилити, запропонувати інший час.'],
        ['telegram', 'Standard', 'Email та Telegram', 'Миттєві сповіщення про нові записи, скасування та неявки.'],
        ['phone', 'Premium', 'SMS-нагадування', '100 SMS на місяць включено — клієнти не забувають про візит.'],
        ['calendarSync', 'Premium', 'Google Calendar', 'Синхронізація підтверджених записів з вашим календарем.']],
    },
    compare: {
      eyebrow: 'Чому BookTime', title: 'Перестаньте вести запис у чатах і Direct',
      before: ['Запис вручну', 'Пропущені дзвінки та нічні повідомлення', 'Подвійні записи в пікові дні', 'Жодної історії клієнтів', 'Неявки без нагадувань', 'Власник — вузьке місце'],
      after: ['З BookTime', 'Клієнти записуються 24/7 на вільні слоти', 'Одне джерело правди для всієї команди', 'Повна історія клієнтів і послуг', 'Автоматичні нагадування перед візитом', 'Ви займаєтесь бізнесом, а не телефоном'],
    },
    pricing: { heading: 'Три тарифи BookTime', description: 'Без оплати за запуск і прихованих платежів. Власний домен на перший рік включено в Standard і Premium при річній передоплаті. Скасування будь-коли.' },
    faq: 'Питання, які власники ставлять насправді',
    demos: ['Спробуйте онлайн-запис', 'Відкрийте два демо-сайти. У кожного три ресурси і свій живий календар.', 'Шиномонтаж і барбершоп — запишіться на вільний слот так, як це зробить ваш клієнт.'],
    demoLabels: ['Демо: шиномонтаж', 'Демо: барбершоп'],
  },
  en: {
    title: 'BookTime — online booking for local businesses',
    description: 'BookTime is an online booking platform for tire shops, car services, barbershops and beauty salons. A website with slot booking, an admin panel and client reminders for a fixed monthly price.',
    hero: [heading('h1', 'Clients ', { text: 'book', italic: true }, ' themselves. You ', { text: 'get to work.', bold: true }),
      paragraph('BookTime is an online booking platform for tire shops, car services, barbershops and salons. Your own website with booking into free slots, an admin panel and client reminders — for a fixed monthly price.')],
    eyebrow: 'Online booking for local businesses',
    demo: 'Request a demo', prices: 'See pricing',
    stats: [['2–3 wks', 'from request to a live website'], ['from $9.99', 'per month, no setup fee'], ['up to 10', 'zones: bays, chairs, specialists'], ['24/7', 'bookings without phone calls']],
    industries: {
      eyebrow: 'Who it’s for', title: 'For businesses whose day runs on bookings',
      lead: 'One platform, many scenarios. We set service durations, zones and schedules to your real capacity. We also work with spas, pet grooming, clinics and other local services.',
      cards: [['tire', 'Tire service', 'Seasonal changes, balancing, tire storage. Peak weeks without queues.', '4 bays'],
        ['garage', 'Car service', 'Lifts, mechanics, diagnostics. Jobs of different length.', '3 mechanics'],
        ['barber', 'Barbershops', 'Barbers, chairs, regulars and booking with “their” barber.', '5 barbers'],
        ['beauty', 'Beauty salons', 'Nails, brows, lashes, spa. Several specialists and rooms.', '8 workstations']],
    },
    how: {
      eyebrow: 'How it works', title: 'From request to confirmed booking in 5 steps',
      steps: [['Picks a service', 'The client sees prices and durations and chooses.'], ['Takes a free slot', 'Only real openings, with schedules and breaks applied.'],
        ['Request in your panel', 'You see the client, service, car or specialist.'], ['You confirm', 'With one click, or move the booking to another time.'],
        ['Reminder', 'Email, Telegram or SMS the day before the visit.']],
    },
    product: {
      eyebrow: 'Admin panel', title: 'Your whole day on one screen',
      lead: 'Calendar by zone, statuses, client history. Works on phone, tablet and desktop.',
      items: [['Calendar by bay and specialist', 'Every zone has its own schedule and breaks'], ['Manual and online bookings together', 'Add phone bookings without double bookings'],
        ['Client portal', 'View, reschedule and cancel by link']],
    },
    features: {
      eyebrow: 'Features', title: 'Everything to run booking as a business process',
      cards: [['calendar', 'Core', 'Time slots', 'Durations, schedules, breaks, days off and buffers between bookings.'],
        ['zones', 'Core', 'Service zones', 'Bays, chairs, rooms: up to 3 on Standard, up to 10 on Premium.'],
        ['confirmation', 'Core', 'Confirmations', 'Automatic or manual: accept, decline or offer another time.'],
        ['telegram', 'Standard', 'Email and Telegram', 'Instant alerts about new bookings, cancellations and no-shows.'],
        ['phone', 'Premium', 'SMS reminders', '100 SMS a month included, so clients don’t forget their visit.'],
        ['calendarSync', 'Premium', 'Google Calendar', 'Confirmed bookings sync to your calendar.']],
    },
    compare: {
      eyebrow: 'Why BookTime', title: 'Stop taking bookings in chats and DMs',
      before: ['Manual booking', 'Missed calls and late-night messages', 'Double bookings on busy days', 'No client history', 'No-shows without reminders', 'The owner is the bottleneck'],
      after: ['With BookTime', 'Clients book free slots 24/7', 'One source of truth for the whole team', 'Full client and service history', 'Automatic reminders before visits', 'You run the business, not the phone'],
    },
    pricing: { heading: 'Three BookTime plans', description: 'No setup fee and no hidden payments. First year of a custom domain included with Standard and Premium annual prepayment. Cancel anytime.' },
    faq: 'Questions owners actually ask',
    demos: ['Try online booking', 'Explore two demo sites. Each has three resources and its own live calendar.', 'A tire service and a barbershop — book a free slot the way your client would.'],
    demoLabels: ['Tire Service demo', 'Barber Shop demo'],
  },
} satisfies Record<Locale, unknown>

const strip = <T,>(value: T): T => JSON.parse(JSON.stringify(value, (key, item) => (key === 'id' ? undefined : item)))

async function main() {
  const payload = await getPayload({ config })
  const platform = { tenant: { exists: false } } as const
  const find = (slug: string, locale: Locale) => payload.find({
    collection: 'pages', locale, fallbackLocale: false, depth: 0, limit: 1, draft: true, overrideAccess: true,
    where: { and: [platform, { slug: { equals: slug } }] },
  }).then(({ docs }) => docs[0])

  for (const locale of ['uk', 'en'] as const) {
    const c = copy[locale]
    const [home, booking] = await Promise.all([find('home', locale), find('booking', locale)])
    if (!home) throw new Error('The platform home page does not exist.')
    const source = booking?.layout ?? []
    const pricing = source.find((block) => block.blockType === 'pricing')
    const faq = source.find((block) => block.blockType === 'faq')
    const lead = source.find((block) => block.blockType === 'formBlock' && block.blockName === 'lead')
    const demos = home.layout?.find((block) => block.blockType === 'cta' && block.blockName === 'Booking demos')

    const layout: Layout = [
      { blockType: 'cta', richText: richText(paragraph(c.eyebrow)), links: [
        { link: { type: 'custom', url: '#lead', label: c.demo, appearance: 'default' } },
        { link: { type: 'custom', url: '#pricing', label: c.prices, appearance: 'outline' } },
      ] } as Block,
      content('stats', c.stats.map(([value, label]) => card(value, label)), { cardLayout: 'four' }),
      content('industries', [
        { size: 'full', body: [heading('h2', c.industries.title), paragraph(c.industries.lead)] },
        ...c.industries.cards.map(([icon, title, body, capacity]) => card(title, body, { icon, subtitle: capacity })),
      ], { cardLayout: 'four', subtitle: c.industries.eyebrow }),
      content('how', [
        { size: 'full', body: [heading('h2', c.how.title)] },
        ...c.how.steps.map(([title, body]) => card(title, body)),
      ], { cardLayout: 'three', subtitle: c.how.eyebrow }),
      content('product', [{ size: 'full', body: [heading('h2', c.product.title), paragraph(c.product.lead),
        list(c.product.items.map(([title, body]) => [{ text: title, bold: true }, body]))] }], { subtitle: c.product.eyebrow }),
      content('features', [
        { size: 'full', body: [heading('h2', c.features.title)] },
        ...c.features.cards.map(([icon, plan, title, body]) => card(title, body, { icon, subtitle: plan })),
      ], { cardLayout: 'three', subtitle: c.features.eyebrow }),
      content('compare', [
        { size: 'full', body: [heading('h2', c.compare.title)] },
        ...[c.compare.before, c.compare.after].map(([title, ...items]): Column =>
          ({ size: 'half', body: [heading('h3', title), list(items.map((item) => [item]))] })),
      ], { subtitle: c.compare.eyebrow }),
      ...(pricing ? [{ ...strip(pricing), ...c.pricing, blockName: 'pricing' } as Block] : []),
      ...(demos?.blockType === 'cta' ? [{
        ...strip(demos),
        richText: richText(heading('h2', c.demos[0]), paragraph(c.demos[1]), paragraph(c.demos[2])),
        links: strip(demos.links ?? []).map(({ link }, index) => ({ link: { ...link, label: c.demoLabels[index] ?? link.label } })),
      } as Block] : []),
      ...(faq ? [{ ...strip(faq), heading: c.faq } as Block] : []),
      ...(lead ? [strip(lead)] : []),
    ]

    await payload.update({
      collection: 'pages', id: home.id, locale, depth: 0, overrideAccess: true, draft: false,
      // Next.js cache revalidation only works inside the app; restart or redeploy to see the change.
      context: { disableRevalidate: true },
      data: {
        title: c.title,
        hero: { ...home.hero, type: 'lowImpact', richText: richText(...c.hero), links: [] },
        layout,
        meta: { ...home.meta, title: c.title, description: c.description },
        _status: 'published',
      },
    })
    payload.logger.info(`Platform home (${locale}) updated with ${layout.length} blocks.`)
  }
  process.exit(0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

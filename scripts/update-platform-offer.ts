/**
 * Updates the platform home and booking pages in uk and en: what each plan includes, reminders,
 * launch times, the zones answer and the starting price in the stats strip.
 * Features that do not work yet are marked as coming soon. Once one works, change its text here,
 * move the old text to the list of known ones and run the script again.
 * Texts that were edited in the admin since are reported and stop the run, so nothing is overwritten blindly.
 *
 * Deploy the code first: the stats strip then fills `{price}` with the current hryvnia price.
 *   node --no-deprecation --import=tsx/esm scripts/update-platform-offer.ts check
 *   node --no-deprecation --import=tsx/esm scripts/update-platform-offer.ts apply
 */
import { createLocalReq, getPayload } from 'payload'

import { getRelationshipID } from '../src/access/tenantAccess.js'
import config from '../src/payload.config.js'
import type { Page } from '../src/payload-types.js'

type Copy = {
  /** New text, then the known texts it replaces. Whole text nodes only. */
  texts: [string, ...string[]][]
  /** Wording inside the hero and the search description: current, new. */
  phrases: [string, string][]
  /** Feature cards that every plan has, by card title. */
  coreFeatures: { titles: string[]; labels: Record<'home' | 'booking', string> }
  /** Question, new answer, then the known answers it replaces. */
  answers: [string, string, ...string[]][]
  plans: Record<'solo' | 'standard' | 'premium', string[]>
}

const copy: Record<'uk' | 'en', Copy> = {
  uk: {
    texts: [
      ['1–2 дні', '2–3 тиж.'],
      ['запуск Solo. Standard і Premium — 2–3 тижні', 'від заявки до запуску сайту'],
      ['від {price}', 'від $9.99'],
      ['Листи про статус запису. Скоро: нагадування за добу до візиту.', 'За добу до візиту: email і Telegram у всіх тарифах, SMS — у Premium.', 'Email, Telegram або SMS — за добу до візиту.'],
      ['Бокси, крісла, кабінети: 1 у Solo, до 3 у Standard, до 10 у Premium.', 'Бокси, крісла, кабінети: до 3 у Standard, до 10 у Premium.'],
      ['Бокси, столи, крісла, спеціалісти, кімнати, робочі місця. 1 у Solo, до 3 у Standard, до 10 у Premium.', 'Бокси, столи, крісла, спеціалісти, кімнати, робочі місця. До 3 у Standard, до 10 у Premium.'],
      ['Клієнт отримує сповіщення', 'Нагадування'],
      ['Листи клієнту про підтвердження чи скасування запису. Скоро: Telegram і нагадування за добу до візиту.', 'Миттєві сповіщення про нові записи, скасування та неявки.'],
      ['Скоро: 100 SMS на місяць, щоб клієнти не забували про візит.', '100 SMS на місяць включено — клієнти не забувають про візит.'],
      ['Скоро: синхронізація підтверджених записів з вашим календарем.', 'Синхронізація підтверджених записів з вашим календарем.'],
      ['Прийміть чи відхиліть заявку або перенесіть запис на інший час.', 'Автоматично або вручну: прийняти, відхилити, запропонувати інший час.'],
      ['Клієнт бачить свої записи за кодом з email', 'Перегляд, перенесення і скасування за посиланням'],
      ['Листи клієнтам про статус запису', 'Автоматичні нагадування перед візитом'],
      ['Листи про статус запису. Скоро: Telegram, SMS (Premium) і нагадування напередодні візиту.', 'Email, Telegram і (на Premium) SMS — з нагадуванням напередодні візиту.'],
      ['Брендовані листи клієнту про статус запису. Скоро: нагадування перед візитом.', 'Брендовані листи клієнту: запис, нагадування, follow-up. Вам — копія кожного запиту.'],
      ['Скоро: сповіщення в Telegram для вас і ваших клієнтів.', 'Миттєві алерти в Telegram: нові заявки, скасування, неявки. Власнику не треба заходити в панель.'],
      ['Скоро: 100 SMS на місяць для клієнтів, які не читають пошту.', '100 SMS у Premium. Для клієнтів, які не читають пошту — ідеально для нагадувань у день візиту.'],
      ['Скоро: підтверджені записи у вашому Google Calendar, поруч з особистими подіями.', 'Усі підтверджені записи потрапляють у ваш Google Calendar. Робочий день — поруч з особистими подіями.'],
      ['Схвалюйте чи відхиляйте заявки або переносьте їх на інший слот — без дзвінків.', 'Автоматичне або ручне підтвердження. Схвалюйте, відхиляйте або пропонуйте інший слот — без дзвінків.'],
      ['Листи клієнтам про статус запису.', 'Автоматичні нагадування перед візитом.'],
    ],
    phrases: [['нагадування клієнтам', 'сповіщення клієнтам'], ['сповіщення в email і Telegram', 'сповіщення в email']],
    coreFeatures: {
      titles: ['Email та Telegram', 'Email-сповіщення', 'Telegram-сповіщення'],
      labels: { home: 'Базово', booking: 'Базове' },
    },
    answers: [
      ['Чи можна вести записи для кількох спеціалістів чи зон?',
        'Так. Solo має 1 зону, Standard — до 3, Premium — до 10. Це можуть бути бокси, столи, крісла, спеціалісти, кімнати чи робочі місця. У кожної зони свій графік і доступність.',
        'Так. Standard підтримує 1–3 зони, Premium — до 10. Це можуть бути бокси, столи, крісла, спеціалісти, кімнати чи робочі місця. У кожної зони свій графік і доступність.'],
      ['Чи отримують клієнти нагадування?',
        'Зараз клієнт отримує листи про підтвердження чи скасування запису. Скоро в усіх тарифах, також у Solo, з’являться нагадування в email і Telegram за добу до візиту, а в Premium — ще й SMS.',
        'Так. Нагадування в email і Telegram є в усіх тарифах, також у Solo. Premium додає 100 SMS на місяць для клієнтів, які не читають пошту.',
        'Так. Standard включає нагадування в email і Telegram. Premium додає 100 SMS на місяць для клієнтів, які не читають пошту — це дуже ефективно проти неявок.'],
      ['Чи інтегруєте ви Google Calendar?',
        'Синхронізація з Google Calendar скоро з’явиться в тарифі Premium. Уже зараз клієнт може додати підтверджений запис у свій календар з листа.',
        'Так — у тарифі Premium. Усі підтверджені записи синхронізуються з вашим Google Calendar: робочий день видно поруч з особистими подіями.'],
      ['Скільки часу займає запуск?',
        'Solo запускаємо за 1–2 дні: беремо готовий шаблон, вносимо ваші послуги й ціни та налаштовуємо доступи. Standard і Premium — зазвичай 2–3 тижні: домен, дизайн, контент, налаштування бронювання і тестування. Ви погоджуєте ключові етапи, далі запускаємось разом.',
        'Зазвичай 2–3 тижні від старту. Ми беремо на себе домен, дизайн, контент, налаштування бронювання і тестування. Ви погоджуєте ключові етапи, далі запускаємось разом.'],
    ],
    plans: {
      solo: ['Сайт на готовому шаблоні та піддомені BookTime', 'Один календар і один потік записів', 'Email-сповіщення про статус запису', 'Скоро: нагадування в email і Telegram', 'Працівники можуть працювати позмінно', 'Запуск за 1–2 дні'],
      standard: ['Розширений лендінг і власний домен', 'Email-сповіщення про статус запису', 'Скоро: нагадування в email і Telegram', 'Перший рік домену включено при річній передоплаті', 'З другого року продовження домену оплачується окремо за фактичною ціною', 'Запуск за 2–3 тижні'],
      premium: ['Усе зі Standard', 'Скоро: 100 SMS-нагадувань на місяць', 'Скоро: синхронізація з Google Calendar', 'Пріоритетна підтримка: відповідь того ж робочого дня', 'Індивідуальний сайт — за запитом, умови узгоджуємо окремо', 'Запуск за 2–3 тижні'],
    },
  },
  en: {
    texts: [
      ['1–2 days', '2–3 wks'],
      ['to launch Solo. Standard and Premium take 2–3 weeks', 'from request to a live website'],
      ['from {price}', 'from $9.99'],
      ['Emails about the booking status. Coming soon: a reminder the day before the visit.', 'The day before the visit: email and Telegram on every plan, SMS on Premium.', 'Email, Telegram or SMS the day before the visit.'],
      ['Bays, chairs, rooms: 1 on Solo, up to 3 on Standard, up to 10 on Premium.', 'Bays, chairs, rooms: up to 3 on Standard, up to 10 on Premium.'],
      ['Client gets a notification', 'Reminder'],
      ['Emails to the client when a booking is confirmed or cancelled. Coming soon: Telegram and a reminder the day before the visit.', 'Instant alerts about new bookings, cancellations and no-shows.'],
      ['Coming soon: 100 SMS a month, so clients don’t forget their visit.', '100 SMS a month included, so clients don’t forget their visit.'],
      ['Coming soon: confirmed bookings sync to your calendar.', 'Confirmed bookings sync to your calendar.'],
      ['Accept or decline a request, or move the booking to another time.', 'Automatic or manual: accept, decline or offer another time.'],
      ['Clients see their bookings with a code sent by email', 'View, reschedule and cancel by link'],
      ['Emails to clients about the booking status', 'Automatic reminders before visits'],
      ['Emails about the booking status. Coming soon: Telegram, SMS (Premium) and a reminder before the visit.', 'Email, Telegram and (on Premium) SMS — including a reminder before the visit.'],
      ['Branded emails to the client about the booking status. Coming soon: reminders before the visit.', 'Branded booking, reminder and follow-up emails to the client. You get a copy for every request.'],
      ['Coming soon: Telegram notifications for you and your clients.', "Instant alerts in your Telegram: new requests, cancellations, no-shows. The owner doesn't need to log in."],
      ["Coming soon: 100 SMS a month for clients who don't check email.", "100 SMS included with Premium. Reach clients who don't check email — ideal for last-minute reminders."],
      ['Coming soon: confirmed bookings in your Google Calendar, alongside personal events.', 'Every confirmed booking lands in your Google Calendar. See your day alongside personal events.'],
      ['Approve or reject requests, or move them to a different slot — without phone calls.', 'Auto or manual confirmations. Approve, reject, or suggest a different slot — without phone calls.'],
      ['Emails to clients about the booking status.', 'Automatic reminders before the visit.'],
      ['Boxes, tables, chairs, specialists, rooms or workstations. 1 on Solo, up to 3 on Standard, up to 10 on Premium.', 'Boxes, tables, chairs, specialists, rooms or workstations. Up to 3 on Standard, up to 10 on Premium.'],
    ],
    phrases: [['client reminders', 'client notifications'], ['email and Telegram notifications', 'email notifications']],
    coreFeatures: {
      titles: ['Email and Telegram', 'Email notifications', 'Telegram notifications'],
      labels: { home: 'Core', booking: 'Core' },
    },
    answers: [
      ['Can I use this for multiple specialists or work zones?',
        'Yes. Solo has 1 zone, Standard up to 3 and Premium up to 10: boxes, tables, chairs, specialists, rooms or workstations. Each zone has its own availability and schedule.',
        'Yes. Standard supports 1–3 zones, Premium supports up to 10 — boxes, tables, chairs, specialists, rooms or workstations. Each zone has its own availability and schedule.'],
      ['Can clients receive reminders?',
        'Today clients get emails when a booking is confirmed or cancelled. Email and Telegram reminders the day before the visit are coming soon to every plan, including Solo, with SMS on Premium.',
        "Yes. Email and Telegram reminders come with every plan, including Solo. Premium adds 100 SMS per month for clients who don't check email.",
        "Yes. Standard includes email and Telegram reminders. Premium also includes 100 SMS per month for clients who don't check email — very effective for no-show reduction."],
      ['Do you connect Google Calendar?',
        'Google Calendar sync is coming soon to the Premium plan. Clients can already add a confirmed booking to their own calendar from the email.',
        'Yes — on the Premium plan. Every confirmed booking is synced to your Google Calendar so your day is visible alongside personal events.'],
      ['How long does launch take?',
        'Solo goes live in 1–2 days: we take a ready template, add your services and prices, and set up your accounts. Standard and Premium typically take 2–3 weeks: domain, design, content, booking setup and testing. You approve at key milestones and we go live together.',
        'Typically 2–3 weeks from kickoff. We handle domain, design, content, booking setup, and testing. You approve at key milestones and we go live together.'],
    ],
    plans: {
      solo: ['Website from a ready template on a BookTime subdomain', 'One calendar and one booking stream', 'Emails about the booking status', 'Coming soon: email and Telegram reminders', 'Staff can share the zone across shifts', 'Launch in 1–2 days'],
      standard: ['Expanded landing page and a custom domain', 'Emails about the booking status', 'Coming soon: email and Telegram reminders', 'First year of the domain included with annual prepayment', 'From year two, domain renewal is charged separately at actual cost', 'Launch in 2–3 weeks'],
      premium: ['Everything from Standard', 'Coming soon: 100 SMS reminders a month', 'Coming soon: Google Calendar sync', 'Priority support: a reply the same business day', 'Custom website on request, with scope and pricing agreed separately', 'Launch in 2–3 weeks'],
    },
  },
}

function headingText(column: unknown): string {
  const nodes = (column as { richText?: { root?: { children?: { type?: string; children?: { text?: string }[] }[] } } }).richText?.root?.children
  return nodes?.find(({ type }) => type === 'heading')?.children?.map(({ text }) => text ?? '').join('').trim() ?? ''
}

function replacePhrases<T>(value: T, phrases: Copy['phrases'], changes: string[]): T {
  if (value == null) return value
  return JSON.parse(JSON.stringify(value, (key, item) => {
    if (!['text', 'description'].includes(key) || typeof item !== 'string') return item
    const next = phrases.reduce((text, [current, replacement]) => text.replace(current, replacement), item)
    if (next !== item) changes.push(`${item} => ${next}`)
    return next
  })) as T
}

function updateLayout(layout: NonNullable<Page['layout']>, slug: 'home' | 'booking', { texts, coreFeatures, answers, plans }: Copy, codes: Map<number, string>) {
  const seen = new Set<string>()
  const problems: string[] = []
  const changes: string[] = []
  const replacements = new Map(texts.flatMap(([next, ...known]) => known.map((text) => [text, next] as const)))
  const results = new Set(texts.map(([next]) => next))
  const updated = layout.map((block) => {
    if (block.blockType === 'content') {
      const next = JSON.parse(JSON.stringify(block, (key, value) => {
        if (key !== 'text' || typeof value !== 'string') return value
        if (results.has(value)) seen.add(value)
        const replacement = replacements.get(value)
        if (replacement === undefined) return value
        seen.add(replacement)
        changes.push(`${value} => ${replacement}`)
        return replacement
      })) as typeof block
      const label = coreFeatures.labels[slug]
      return {
        ...next,
        columns: next.columns?.map((column) => {
          const title = headingText(column)
          if (!coreFeatures.titles.includes(title) || column.subtitle === label) return column
          changes.push(`${title}: ${column.subtitle} => ${label}`)
          return { ...column, subtitle: label }
        }),
      }
    }
    if (block.blockType === 'faq') {
      return {
        ...block,
        items: block.items.map((item) => {
          const answer = answers.find(([question]) => question === item.question)
          if (!answer) return item
          const [question, next, ...known] = answer
          seen.add(question)
          if (item.answer === next) return item
          if (!known.includes(item.answer)) problems.push(`edited answer: ${question}`)
          changes.push(`${question} => ${next}`)
          return { ...item, answer: next }
        }),
      }
    }
    if (block.blockType === 'pricing') {
      return {
        ...block,
        cards: block.cards.map((card) => {
          const code = codes.get(getRelationshipID(card.billingPlan) ?? 0) as keyof Copy['plans'] | undefined
          if (!code || !plans[code]) return card
          seen.add(code)
          const current = card.features?.map(({ text }) => text) ?? []
          if (current.join('\n') === plans[code].join('\n')) return card
          changes.push(`${code}: ${current.join(' | ')} => ${plans[code].join(' | ')}`)
          return { ...card, features: plans[code].map((text) => ({ text })) }
        }),
      }
    }
    return block
  })
  for (const code of Object.keys(plans)) if (!seen.has(code)) problems.push(`missing plan card: ${code}`)
  for (const [question] of answers) if (!seen.has(question)) problems.push(`missing question: ${question}`)
  return { updated, changes, problems, seen }
}

async function main() {
  const mode = process.argv[2]
  if (mode !== 'check' && mode !== 'apply') throw new Error('Choose check or apply.')
  const local = ['127.0.0.1', 'localhost'].includes(new URL(process.env.DATABASE_URL ?? '').hostname)
  const railway = process.env.RAILWAY_PROJECT_ID === '27809391-9686-44e4-9629-624ca80d171a' &&
    process.env.RAILWAY_SERVICE_NAME === 'bookingtime'
  if (!local && !railway) throw new Error('Run this script locally or in the bookingtime service.')
  console.log(`Environment: ${local ? 'local' : process.env.RAILWAY_ENVIRONMENT_NAME}`)

  const payload = await getPayload({ config })
  try {
    const req = await createLocalReq({ context: { disableRevalidate: true } }, payload)
    const transaction = await payload.db.beginTransaction()
    if (!transaction) throw new Error('A database transaction is required.')
    req.transactionID = transaction
    const options = { req, overrideAccess: true, depth: 0 } as const
    try {
      const { docs: plans } = await payload.find({ ...options, collection: 'billing-plans', pagination: false, select: { code: true } })
      const codes = new Map(plans.map(({ id, code }) => [id, code]))
      const problems: string[] = []
      for (const locale of ['uk', 'en'] as const) {
        const seen = new Set<string>()
        for (const slug of ['home', 'booking'] as const) {
          const { docs: [page] } = await payload.find({
            ...options, collection: 'pages', locale, fallbackLocale: false, draft: false, limit: 1,
            where: { slug: { equals: slug }, tenant: { exists: false }, _status: { equals: 'published' } },
          })
          if (!page?.layout?.length) throw new Error(`Missing published ${slug} page (${locale}).`)
          const result = updateLayout(page.layout, slug, copy[locale], codes)
          const hero = replacePhrases(page.hero, copy[locale].phrases, result.changes)
          const meta = replacePhrases(page.meta, copy[locale].phrases, result.changes)
          for (const text of result.seen) seen.add(text)
          console.log(`\n${slug} (${locale}): ${result.changes.length} changes`)
          for (const change of result.changes) console.log(`  ${change}`)
          problems.push(...result.problems.map((problem) => `${slug} (${locale}) ${problem}`))
          if (mode === 'apply' && result.changes.length) {
            await payload.update({
              ...options, collection: 'pages', id: page.id, locale, draft: false, data: { layout: result.updated, hero, meta },
            })
          }
        }
        for (const [next, current] of copy[locale].texts) {
          if (!seen.has(next)) problems.push(`(${locale}) missing text: ${current}`)
        }
      }
      if (problems.length) throw new Error(`Review these texts first:\n${problems.join('\n')}`)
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

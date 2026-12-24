/* eslint-disable @next/next/no-html-link-for-pages -- Full navigation refreshes the request-scoped language on <html>. */
import type { ReactNode } from 'react'
import { Manrope, Unbounded } from 'next/font/google'

import { RenderBlocks } from '@/blocks/RenderBlocks'
import { ContentIcon } from '@/blocks/Content/ContentIcon'
import { CMSLink } from '@/components/Link'
import RichText from '@/components/RichText'
import { RenderHero } from '@/heros/RenderHero'
import { getStartingPrice } from '@/billing/startingPrice'
import type { ContentBlock, Page } from '@/payload-types'
import { getSupportTelegram, supportEmail } from '@/site/contacts'
import type { TenantLanguage } from '@/site/sitePaths'

import styles from './platform-home.module.css'

const display = Unbounded({ subsets: ['latin', 'cyrillic'], weight: ['500', '600', '700'], variable: '--font-display' })
const text = Manrope({ subsets: ['latin', 'cyrillic'], weight: ['400', '500', '600', '700', '800'], variable: '--font-text' })

const sections = [
  { id: 'demos', uk: 'Демо', en: 'Demos' },
  { id: 'industries', uk: 'Для кого', en: 'Who it’s for' },
  { id: 'how', uk: 'Як працює', en: 'How it works' },
  { id: 'features', uk: 'Можливості', en: 'Features' },
  { id: 'pricing', uk: 'Тарифи', en: 'Pricing' },
  { id: 'faq', uk: 'FAQ', en: 'FAQ' },
] as const

type RichTextData = NonNullable<NonNullable<ContentBlock['columns']>[number]['richText']>

function plainText(data: RichTextData | null | undefined, tag?: string): string {
  const node = data?.root.children.find((child) => (tag ? child.tag === tag : child.type === 'heading'))
  return Array.isArray(node?.children) ? node.children.map((child) => child.text ?? '').join('').trim() : ''
}

const slotsCopy = {
  uk: {
    service: 'Сезонна заміна шин', duration: '45 хв', place: 'Шиномонтаж · бокс 1–3',
    days: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'], book: 'Записатись на 10:30',
    notice: 'Новий запис · 10:30', noticeText: 'Заміна шин R17 · бокс 2',
    today: 'Сьогодні', count: '12 записів', confirmed: 'Підтв.', fresh: 'Нова',
    rows: [['09:45', 'Ірина К.', 'Стрижка + борода'], ['10:30', 'Олег М.', 'Заміна шин R17'], ['11:15', 'Анна Т.', 'Манікюр']],
    kpi: 'запис без дзвінків і переписок',
  },
  en: {
    service: 'Seasonal tire change', duration: '45 min', place: 'Tire service · bays 1–3',
    days: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'], book: 'Book 10:30',
    notice: 'New booking · 10:30', noticeText: 'Tire change R17 · bay 2',
    today: 'Today', count: '12 bookings', confirmed: 'Confirmed', fresh: 'New',
    rows: [['09:45', 'Iryna K.', 'Haircut + beard'], ['10:30', 'Oleh M.', 'Tire change R17'], ['11:15', 'Anna T.', 'Manicure']],
    kpi: 'bookings without calls or chats',
  },
}

const slots = [['09:00', 'taken'], ['09:45', ''], ['10:30', 'selected'], ['11:15', 'taken'], ['12:00', ''], ['12:45', 'taken'], ['14:00', ''], ['14:45', '']] as const

function HeroVisual({ language }: { language: TenantLanguage }) {
  const copy = slotsCopy[language]
  return (
    <div className={styles.visual} aria-hidden="true">
      <div className={styles.blob} />
      <div className={`${styles.card} ${styles.notice}`}>
        <span className={styles.noticeIcon}>✈</span>
        <p><strong>{copy.notice}</strong><small>{copy.noticeText}</small></p>
      </div>
      <div className={`${styles.card} ${styles.widget}`}>
        <div className={styles.widgetHead}><strong>{copy.service}</strong><span>{copy.duration}</span></div>
        <small>{copy.place}</small>
        <div className={styles.days}>
          {copy.days.map((day, index) => (
            <span key={day} data-active={index === 2 || undefined}>{day}<b>{14 + index}</b></span>
          ))}
        </div>
        <div className={styles.slots}>
          {slots.map(([time, state]) => <span key={time} data-state={state || undefined}>{time}</span>)}
        </div>
        <span className={styles.book}>{copy.book}</span>
      </div>
      <div className={`${styles.card} ${styles.today}`}>
        <div className={styles.todayHead}><strong>{copy.today}</strong><span>{copy.count}</span></div>
        {copy.rows.map(([time, name, service], index) => (
          <div key={time} className={styles.todayRow}>
            <b>{time}</b>
            <p>{name}<small>{service}</small></p>
            <span data-status={index === 1 ? 'new' : 'ok'}>{index === 1 ? copy.fresh : copy.confirmed}</span>
          </div>
        ))}
      </div>
      <div className={styles.kpi}><b>24/7</b><span>{copy.kpi}</span></div>
    </div>
  )
}

const dashboardCopy = {
  uk: { tabs: ['День', 'Тиждень', 'Клієнти'], date: 'Ср, 16 грудня', zone: 'Бокс', free: '+ вільно' },
  en: { tabs: ['Day', 'Week', 'Clients'], date: 'Wed, Dec 16', zone: 'Bay', free: '+ free' },
}

const schedule = [
  [['Заміна шин', 'Tire change', 'Ford Focus', 1], null, ['Балансування', 'Balancing', 'BMW X5', 2], null],
  [null, ['Діагностика', 'Diagnostics', 'Toyota RAV4', 3], ['Зберігання', 'Storage', 'Skoda', 2], ['Заміна шин', 'Tire change', 'Kia Ceed', 1]],
  [['Ремонт диска', 'Rim repair', 'VW Golf', 1], ['Діагностика', 'Diagnostics', 'Toyota RAV4', 3], null, 'free'],
  [null, 'free', ['Заміна шин', 'Tire change', 'Renault', 1], null],
  [['Шиномонтаж', 'Tire fitting', 'Mazda 6', 2], null, null, ['Розвал', 'Alignment', 'Audi A4', 3]],
] as const

function Dashboard({ language }: { language: TenantLanguage }) {
  const copy = dashboardCopy[language]
  return (
    <div className={styles.dashboard} aria-hidden="true">
      <div className={styles.dashboardTop}>
        <span className={styles.dots}><i /><i /><i /></span>
        <span className={styles.tabs}>{copy.tabs.map((tab, index) => <span key={tab} data-active={index === 1 || undefined}>{tab}</span>)}</span>
        <b>{copy.date}</b>
      </div>
      <div className={styles.calendar}>
        <span />
        {[1, 2, 3, 4].map((zone) => <span key={zone} className={styles.zone}>{copy.zone} {zone}</span>)}
        {schedule.map((row, hour) => [
          <span key={`t${hour}`} className={styles.time}>{`${9 + hour}:00`}</span>,
          ...row.map((cell, zone) => (
            <span key={`${hour}-${zone}`} className={styles.cell}
              data-tone={cell === 'free' ? 'free' : cell ? cell[3] : undefined}>
              {cell === 'free' ? copy.free : cell && <>{language === 'uk' ? cell[0] : cell[1]}<small>{cell[2]}</small></>}
            </span>
          )),
        ])}
      </div>
    </div>
  )
}

function ProductSection({ block, language }: { block: ContentBlock; language: TenantLanguage }) {
  const [intro] = block.columns ?? []
  if (!intro?.richText) return null
  return (
    <section id="product" className={styles.product}>
      <div className="container">
        <div>
          {block.subtitle && <p className={styles.eyebrow}>{block.subtitle}</p>}
          <RichText data={intro.richText} enableGutter={false} enableProse={false} />
          {intro.enableLink && <CMSLink {...intro.link} />}
        </div>
        <Dashboard language={language} />
      </div>
    </section>
  )
}

function Wordmark({ language }: { language: TenantLanguage }) {
  return (
    <a className={styles.wordmark} href={language === 'en' ? '/en' : '/'} aria-label="BookTime">
      <span className={styles.mark}><span /></span>BookTime<small>.site</small>
    </a>
  )
}

const priceToken = '{price}'

/** Fills `{price}` in the stats strip; a stat that needs a price is dropped when there is none. */
function withStartingPrice(block: ContentBlock, price: string | null): ContentBlock {
  const columns = block.columns?.flatMap((column) => {
    const text = JSON.stringify(column)
    if (!text.includes(priceToken)) return [column]
    return price ? [JSON.parse(text.replaceAll(priceToken, price)) as typeof column] : []
  })
  return { ...block, columns }
}

function Contacts({ telegram }: { telegram: string | null }) {
  return (
    <>
      <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
      {telegram && <a href={telegram} target="_blank" rel="noopener noreferrer">Telegram</a>}
    </>
  )
}

export async function PlatformHome({ page, language, translated, children }: {
  page: Page
  language: TenantLanguage
  translated: boolean
  children: ReactNode
}) {
  const uk = language === 'uk'
  const layout = page.layout ?? []
  const firstBlock = layout[0]
  const firstDemos = layout.find((block) => block.blockType === 'demos')
  const firstPricing = layout.find((block) => block.blockType === 'pricing')
  const heroText = page.hero?.type === 'lowImpact' ? page.hero.richText : null
  const heroCTA = heroText && firstBlock?.blockType === 'cta' && !firstBlock.blockName ? firstBlock : null
  const links = sections.filter(({ id }) => layout.some((block) => block.blockName === id || block.blockType === id))
  const hasLead = layout.some((block) => block.blockType === 'formBlock' && block.blockName === 'lead')
  const industries = layout.find((block): block is ContentBlock => block.blockType === 'content' && block.blockName === 'industries')
  const niches = (industries?.columns ?? []).filter((column) => column.size !== 'full').slice(0, 4)
    .map((column) => ({ id: column.id, icon: column.icon, label: plainText(column.richText, 'h3') }))
    .filter(({ label }) => label)
  const telegram = getSupportTelegram()
  const needsPrice = layout.some((block) => block.blockName === 'stats' && JSON.stringify(block).includes(priceToken))
  const startingPrice = needsPrice ? await getStartingPrice(language) : null
  const demoLabel = heroCTA?.links?.find(({ link }) => link.url === '#lead')?.link.label

  return (
    <div className={`${styles.home} ${display.variable} ${text.variable}`}>
      {children}
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Wordmark language={language} />
          {links.length > 0 && (
            <nav className={styles.nav} aria-label={uk ? 'Головна навігація' : 'Main navigation'}>
              {links.map(({ id, ...label }) => <a key={id} href={`#${id}`}>{label[language]}</a>)}
            </nav>
          )}
          <div className={styles.headerActions}>
            {translated && (
              <nav className={styles.languages} aria-label={uk ? 'Мова' : 'Language'}>
                <a href="/" hrefLang="uk" lang="uk" aria-label="Українська" aria-current={uk ? 'page' : undefined}>UA</a>
                <a href="/en" hrefLang="en" lang="en" aria-label="English" aria-current={!uk ? 'page' : undefined}>EN</a>
              </nav>
            )}
            {hasLead && <a className={styles.headerButton} href="#lead">{demoLabel ?? (uk ? 'Запросити демо' : 'Request a demo')}</a>}
          </div>
        </div>
      </header>

      <main>
        {heroText ? (
          <section className={styles.hero}>
            <div className={styles.heroInner}>
              <div>
                {heroCTA?.richText && <RichText className={styles.eyebrow} data={heroCTA.richText} enableGutter={false} enableProse={false} />}
                <RichText className={styles.heroCopy} data={heroText} enableGutter={false} enableProse={false} />
                {heroCTA?.links?.length ? (
                  <div className={styles.heroActions}>
                    {heroCTA.links.map(({ id, link }, index) => <CMSLink key={id ?? index} {...link} size="lg" />)}
                  </div>
                ) : null}
                {niches.length > 0 && (
                  <ul className={styles.niches} role="list">
                    {niches.map(({ id, icon, label }) => (
                      <li key={id ?? label}>{icon && <ContentIcon icon={icon} />}{label}</li>
                    ))}
                  </ul>
                )}
              </div>
              <HeroVisual language={language} />
            </div>
          </section>
        ) : (
          page.hero?.type && page.hero.type !== 'none'
            ? <RenderHero {...page.hero} tenantSite />
            : <h1 className="container py-12">{page.title}</h1>
        )}
        {(heroCTA ? layout.slice(1) : layout).map((block, index) => {
          if (block.blockType === 'content' && block.blockName === 'product') {
            return <ProductSection key={block.id ?? index} block={block} language={language} />
          }
          const shown = block.blockType === 'content' && block.blockName === 'stats' ? withStartingPrice(block, startingPrice) : block
          return (
            <RenderBlocks key={`${block.blockType}-${block.id ?? index}`} blocks={[shown]} language={language}
              demosAnchor={block.blockType === 'demos' && block !== firstDemos ? `demos-${block.id ?? index}` : undefined}
              pricingAnchor={block.blockType === 'pricing' && block !== firstPricing ? `pricing-${block.id ?? index}` : undefined}
              pricingLeadHref={hasLead ? '#lead' : undefined}
              bookingLead={block.blockType === 'formBlock' && block.blockName === 'lead'} />
          )
        })}
        {hasLead && (
          <p className={`container ${styles.contacts}`}>
            {uk ? 'Зручніше написати?' : 'Prefer to write?'} <Contacts telegram={telegram} />
          </p>
        )}
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div>
            <Wordmark language={language} />
            <p>{uk ? 'Онлайн-запис і сайт для локального сервісного бізнесу.' : 'Online booking and a website for local service businesses.'}</p>
          </div>
          <nav aria-label={uk ? 'Посилання внизу сторінки' : 'Footer navigation'}>
            {links.map(({ id, ...label }) => <a key={id} href={`#${id}`}>{label[language]}</a>)}
          </nav>
          <address className={styles.footerContacts}>
            <strong>{uk ? 'Контакти' : 'Contact'}</strong>
            <Contacts telegram={telegram} />
          </address>
        </div>
        <p className={styles.copyright}>© {new Date().getFullYear()} BookTime</p>
      </footer>
    </div>
  )
}

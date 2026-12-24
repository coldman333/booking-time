/* eslint-disable @next/next/no-html-link-for-pages -- Full navigation refreshes the request-scoped language on <html>. */
import type { ReactNode } from 'react'

import { RenderBlocks } from '@/blocks/RenderBlocks'
import { CMSLink } from '@/components/Link'
import RichText from '@/components/RichText'
import { RenderHero } from '@/heros/RenderHero'
import type { ContentBlock, Page } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'

import styles from './booking-landing.module.css'

const sections = [
  { id: 'industries', uk: 'Ніші', en: 'Industries' },
  { id: 'how', uk: 'Як це працює', en: 'How it works' },
  { id: 'features', uk: 'Можливості', en: 'Features' },
  { id: 'pricing', uk: 'Ціни', en: 'Pricing' },
  { id: 'faq', uk: 'FAQ', en: 'FAQ' },
] as const

const sampleSlots = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00']

const zoneCopy = {
  uk: { heading: 'Налаштування під вашу фактичну потужність.', subtitle: 'Реальні конфігурації' },
  en: { heading: 'Set up to your actual capacity.', subtitle: 'Real configurations' },
}

function renderZoneExamples(block: ContentBlock, language: TenantLanguage) {
  const [intro, examples, ...rest] = block.columns ?? []
  if (!intro?.richText || intro.subtitle || intro.icon || !examples?.richText || rest.length || examples.enableLink ||
    examples.subtitle || examples.icon || block.cardLayout) return null

  const copy = zoneCopy[language]
  const title = intro.richText.root.children.find((node) => node.tag === 'h2')
  const heading = Array.isArray(title?.children)
    ? title.children.map((node) => node.text ?? '').join('').trim()
    : ''
  if (block.blockName !== 'zones' && heading !== copy.heading) return null

  const [line, ...otherLines] = examples.richText.root.children
  if (line?.type !== 'paragraph' || otherLines.length || !Array.isArray(line.children)) return null
  const [text, ...otherText] = line.children
  const paragraph: unknown = text?.text
  if (text?.type !== 'text' || text.format || otherText.length || typeof paragraph !== 'string') return null

  // The import stored the examples as one middot-delimited paragraph.
  const badges = paragraph.split(' · ').map((item) => /^(\d+)\s+(.+)$/.exec(item.trim()))
  if (!badges.every((item) => item !== null)) return null

  return (
    <section id="zones" data-block="content" key={block.id ?? 'zones'}>
      <div className="container">
        <div className={styles.zonesIntro}>
          <p className={styles.eyebrow}>{block.subtitle ?? copy.subtitle}</p>
          <RichText data={intro.richText} enableGutter={false} />
          {intro.enableLink && <CMSLink {...intro.link} />}
        </div>
        <ul className={styles.zoneBadges} role="list">
          {badges.map(([, count, label], index) => (
            <li key={index}><strong>{count}</strong> {label}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function BookingExample({ language }: { language: TenantLanguage }) {
  const uk = language === 'uk'
  return (
    <div className={styles.example} aria-hidden="true">
      <div className={styles.exampleBar}>
        <span /> <span /> <span />
        <code>yourbusiness.com/book</code>
      </div>
      <div className={styles.exampleBody}>
        <ol>
          <li><strong>{uk ? 'Оберіть послугу' : 'Choose a service'}</strong><small>{uk ? 'Шиномонтаж · від 30 хв' : 'Tire service · from 30 min'}</small></li>
          <li><strong>{uk ? 'Оберіть дату і час' : 'Choose a date and time'}</strong><small>{uk ? 'Завтра' : 'Tomorrow'}</small></li>
        </ol>
        <div className={styles.slots}>
          {sampleSlots.map((time) => (
            <span key={time} className={time === '11:00' ? styles.selected : time === '09:00' || time === '14:00' ? styles.taken : undefined}>
              {time}
            </span>
          ))}
        </div>
        <div className={styles.legend}>
          <span>{uk ? 'Вільно' : 'Available'}</span>
          <span>{uk ? 'Зайнято' : 'Taken'}</span>
          <span>{uk ? 'Обрано' : 'Selected'}</span>
        </div>
      </div>
    </div>
  )
}

export function BookingLanding({ page, language, translated, children }: {
  page: Page
  language: TenantLanguage
  translated: boolean
  children: ReactNode
}) {
  const uk = language === 'uk'
  const layout = page.layout ?? []
  const firstBlock = layout[0]
  const firstPricing = layout.find((block) => block.blockType === 'pricing')
  const showExample = page.hero?.type === 'lowImpact' && page.hero.richText
  const heroCTA = showExample && firstBlock?.blockType === 'cta' &&
    !firstBlock.blockName && firstBlock.links?.some(({ link }) => link.url === '#lead')
    ? firstBlock
    : null
  const links = sections.filter(({ id }) => layout.some((block) =>
    block.blockName === id || block.blockType === id))
  const demo = heroCTA?.links?.find(({ link }) => link.url === '#lead')?.link
  const hasLead = layout.some((block) => block.blockType === 'formBlock' && block.blockName === 'lead')

  return (
    <div className={styles.landing}>
      {children}
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <a className={styles.wordmark} href={uk ? '/' : '/en'}>BookTime<span>.</span></a>
          {links.length > 0 && (
            <nav className={styles.nav} aria-label={uk ? 'Головна навігація' : 'Main navigation'}>
              {links.map(({ id, ...label }) => <a key={id} href={`#${id}`}>{label[language]}</a>)}
            </nav>
          )}
          <div className={styles.headerActions}>
            {translated && (
              <nav className={styles.languages} aria-label={uk ? 'Мова' : 'Language'}>
                <a href="/en/booking" hrefLang="en" lang="en" aria-label="English" aria-current={!uk ? 'page' : undefined}>EN</a>
                <a href="/booking" hrefLang="uk" lang="uk" aria-label="Українська" aria-current={uk ? 'page' : undefined}>UK</a>
              </nav>
            )}
            {demo?.label && hasLead && <a className={styles.headerButton} href="#lead">{demo.label}</a>}
          </div>
        </div>
      </header>

      <main>
        {showExample && page.hero.richText ? (
          <section className={styles.hero}>
            <div>
              {heroCTA?.richText && <RichText className={styles.eyebrow} data={heroCTA.richText} enableGutter={false} enableProse={false} />}
              <RichText className={styles.heroCopy} data={page.hero.richText} enableGutter={false} />
              {heroCTA && (
                <div className={styles.heroActions}>
                  {heroCTA.links?.map(({ id, link }, index) => (
                    <CMSLink key={id ?? index} {...link} size="lg" />
                  ))}
                </div>
              )}
            </div>
            <BookingExample language={language} />
          </section>
        ) : (
          page.hero?.type && page.hero.type !== 'none'
            ? <RenderHero {...page.hero} tenantSite />
            : <h1 className="container py-12">{page.title}</h1>
        )}
        {(heroCTA ? layout.slice(1) : layout).map((block, index) => {
          const zones = block.blockType === 'content' && renderZoneExamples(block, language)
          return zones || (
            <RenderBlocks key={`${block.blockType}-${block.id ?? index}`} blocks={[block]} language={language}
              pricingAnchor={block.blockType === 'pricing' && block !== firstPricing ? `pricing-${block.id ?? index}` : undefined}
              pricingLeadHref={hasLead ? '#lead' : undefined} bookingLead={block.blockType === 'formBlock' && block.blockName === 'lead'} />
          )
        })}
      </main>
      <footer className={styles.footer}>
        <a className={styles.wordmark} href={uk ? '/' : '/en'}>BookTime<span>.</span></a>
        <nav aria-label={uk ? 'Посилання внизу сторінки' : 'Footer navigation'}>
          <a href={uk ? '/' : '/en'}>{uk ? 'Головна BookTime' : 'BookTime home'}</a>
          {hasLead && <a href="#lead">{uk ? 'Контакти' : 'Contact'}</a>}
          {links.some(({ id }) => id === 'pricing') && <a href="#pricing">{uk ? 'Ціни' : 'Pricing'}</a>}
        </nav>
      </footer>
    </div>
  )
}

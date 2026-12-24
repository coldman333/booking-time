'use client'

import { useEffect, useId, useRef, useState } from 'react'

import type { CatalogItem } from '@/booking/catalog'
import { BookingWidget } from '@/booking/client'
import type { TenantLanguage } from '@/site/sitePaths'

import styles from './catalog.module.css'

const copy = {
  uk: { title: 'Послуги', empty: 'Каталог готується до публікації.', time: 'хв', booking: 'Онлайн-запис', close: 'Закрити запис', unavailable: 'Онлайн-запис зараз недоступний.' },
  en: { title: 'Services', empty: 'The catalog is being prepared.', time: 'min', booking: 'Book online', close: 'Close booking', unavailable: 'Online booking is currently unavailable.' },
}

type DisplayEntry = Omit<CatalogItem, 'price'> & { priceLabel?: string }
type Selection = { entry: DisplayEntry; groupId: CatalogItem['id'] }

export function CatalogView({ catalogID, demoSlug, entries, intro, language, showBooking, timeZone, title }: {
  catalogID?: string
  demoSlug?: string
  entries: DisplayEntry[]
  intro?: string | null
  language: TenantLanguage
  showBooking: boolean
  timeZone: string
  title?: string | null
}) {
  const [selection, setSelection] = useState<Selection | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const messages = copy[language]
  const groups = entries.filter((entry) => !entry.parent)
  const rows = Array.from({ length: Math.ceil(groups.length / 2) }, (_, index) => groups.slice(index * 2, index * 2 + 2))

  useEffect(() => {
    if (selection) {
      closeButton.current?.focus({ preventScroll: window.matchMedia('(min-width: 900px)').matches })
    }
  }, [selection])

  function closeBooking() {
    setSelection(null)
    trigger.current?.focus()
  }

  function row(entry: DisplayEntry, groupId: CatalogItem['id'], isHeading = false) {
    const Meta = isHeading ? 'span' : 'strong'
    const details = (
      <>
        <span className={styles.details}>
          <Meta>{entry.name}</Meta>
          {entry.description && <span className={styles.description}>{entry.description}</span>}
        </span>
        <span className={styles.specs}>
          {entry.priceLabel && <span className={styles.price}>{entry.priceLabel}</span>}
          {entry.durationMinutes != null && <span>{entry.durationMinutes} {messages.time}</span>}
        </span>
      </>
    )
    if (!showBooking || !entry.bookable || !entry.serviceId) return <span className={styles.row}>{details}</span>
    const expanded = selection?.entry.id === entry.id
    return (
      <button
        aria-controls={expanded ? panelId : undefined}
        aria-expanded={expanded}
        className={styles.row}
        onClick={(event) => {
          if (expanded) {
            closeBooking()
          } else {
            trigger.current = event.currentTarget
            setSelection({ entry, groupId })
          }
        }}
        type="button"
      >
        {details}
      </button>
    )
  }

  return (
    <section
      className={`container ${styles.section}`}
      data-block="serviceCatalog"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && selection) {
          event.stopPropagation()
          closeBooking()
        }
      }}
    >
      <header className={styles.header}>
        <h2>{title || messages.title}</h2>
        {intro && <p>{intro}</p>}
      </header>
      {!groups.length && <p>{messages.empty}</p>}
      <div className={styles.menu}>
        {rows.map(([left, right]) => {
          const opened = showBooking && selection &&
            (selection.groupId === left.id || selection.groupId === right?.id) ? selection : null
          const origin = opened?.groupId === left.id ? 'left' : 'right'
          return (
            <div className={styles.pair} key={left.id} data-origin={opened ? origin : undefined}>
              {[left, right].map((group, index) => group && (
                <section key={group.id} className={styles.group} data-column={index === 0 ? 'left' : 'right'}>
                  <h3 className={styles.groupTitle}>{row(group, group.id, true)}</h3>
                  {entries.filter((entry) => entry.parent === group.id).map((service) => (
                    <div key={service.id}>
                      {row(service, group.id)}
                      {entries.filter((entry) => entry.parent === service.id).map((subservice) => (
                        <div className={styles.subservice} key={subservice.id}>{row(subservice, group.id)}</div>
                      ))}
                    </div>
                  ))}
                </section>
              ))}
              {opened && (
                <section aria-labelledby={`${panelId}-title`} className={styles.booking} id={panelId}>
                  <div className={styles.bookingHeader}>
                    <div>
                      <h3 id={`${panelId}-title`}>{messages.booking}</h3>
                      <p className={styles.selection}>{opened.entry.name}</p>
                    </div>
                    <button aria-label={messages.close} className={styles.close} onClick={closeBooking} ref={closeButton} type="button">
                      <span aria-hidden="true">×</span>
                    </button>
                  </div>
                  <BookingWidget
                    key={opened.entry.id}
                    apiBase="/api"
                    language={language}
                    serviceId={opened.entry.serviceId}
                    catalogID={catalogID}
                    demoSlug={demoSlug}
                    serviceName={opened.entry.name}
                    serviceResources={opened.entry.resources}
                    timeZone={timeZone}
                  />
                </section>
              )}
            </div>
          )
        })}
      </div>
      {showBooking && groups.length > 0 && !entries.some((entry) => entry.bookable) && <p role="status">{messages.unavailable}</p>}
    </section>
  )
}

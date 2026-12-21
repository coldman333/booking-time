import React, { useRef } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import type { TenantLanguage } from '@/site/sitePaths'

import { civilDate } from '../utils/civilTime'
import { bookingMessages } from './bookingMessages'
import styles from './booking-widget.module.css'

const DAYS = 7
const DAY_MS = 86_400_000

interface DatePickerSelectorProps {
  date: string
  language?: TenantLanguage
  timeZone?: string
  onPickDate: (d: string) => void
}

const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10)

const formatDate = (date: string, language: TenantLanguage, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString(language, { ...options, timeZone: 'UTC' })

export const DatePickerSelector: React.FC<DatePickerSelectorProps> = ({ date, language = 'uk', timeZone = 'UTC', onPickDate }) => {
  const picker = useRef<HTMLInputElement>(null)
  const messages = bookingMessages[language]
  const today = civilDate(new Date(), timeZone)

  // The strip shows the block of seven days, counted from today, that holds the selected date.
  const offset = Math.max(0, Math.round((Date.parse(date) - Date.parse(today)) / DAY_MS))
  const firstDay = addDays(today, offset - (offset % DAYS))
  const days = Array.from({ length: DAYS }, (_, index) => addDays(firstDay, index))
  const fullDate = (day: string) => formatDate(day, language, { weekday: 'long', day: 'numeric', month: 'long' })

  const openPicker = () => {
    try {
      picker.current?.showPicker()
    } catch {
      picker.current?.focus()
      picker.current?.click()
    }
  }

  return (
    <div>
      <div className={styles.dateHead}>
        <span aria-live="polite" className={styles.dateLabel}>{fullDate(date)}</span>
        <div className={styles.dateActions}>
          <button
            type="button"
            aria-label={messages.previousDays}
            className={styles.arrow}
            disabled={offset < DAYS}
            onClick={() => onPickDate(addDays(firstDay, -DAYS))}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={messages.nextDays}
            className={styles.arrow}
            onClick={() => onPickDate(addDays(firstDay, DAYS))}
          >
            <ChevronRight aria-hidden="true" />
          </button>
          <div className={styles.calendar}>
            <input
              ref={picker}
              aria-hidden="true"
              tabIndex={-1}
              type="date"
              min={today}
              value={date}
              onChange={(e) => {
                if (e.target.value >= today) onPickDate(e.target.value)
              }}
            />
            <button type="button" aria-label={messages.pickDate} className={styles.arrow} onClick={openPicker}>
              <CalendarDays aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <div className={styles.days}>
        {days.map((day) => (
          <button
            key={day}
            type="button"
            aria-label={fullDate(day)}
            aria-pressed={day === date}
            className={styles.day}
            onClick={() => onPickDate(day)}
          >
            <span>{formatDate(day, language, { weekday: 'short' })}</span>
            <b>{Number(day.slice(8))}</b>
          </button>
        ))}
      </div>
    </div>
  )
}

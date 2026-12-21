import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState, type CSSProperties } from 'react'

import { dateLabel, getWeek, moveDay } from './demoCalendar'
import styles from './calendar.module.css'
import type { WorkspaceMessages } from './workspaceMessages'

export function MiniCalendar({ date, today, select, copy, dailyLoad, partialLoad }: {
  date: string
  today: string
  select: (date: string) => void
  copy: WorkspaceMessages
  dailyLoad: ReadonlyMap<string, number>
  partialLoad?: boolean
}) {
  const [month, browse] = useState(date.slice(0, 7))
  const first = `${month}-01`
  const firstCell = getWeek(first)[0]
  const days = Array.from({ length: 42 }, (_, index) => moveDay(firstCell, index))
  const percent = new Intl.NumberFormat(copy.locale, { style: 'percent' })
  const changeMonth = (direction: number) => {
    const next = new Date(`${first}T12:00:00Z`)
    next.setUTCMonth(next.getUTCMonth() + direction)
    browse(next.toISOString().slice(0, 7))
  }

  return (
    <section className={styles.mini} aria-label={copy.mini}>
      <div className={styles.miniHeader}>
        <button type="button" aria-label={copy.previousMonth} onClick={() => changeMonth(-1)}><ChevronLeft /></button>
        <span>{dateLabel(first, { month: 'long', year: 'numeric' }, copy.locale)}</span>
        <button type="button" aria-label={copy.nextMonth} onClick={() => changeMonth(1)}><ChevronRight /></button>
      </div>
      <div className={styles.miniGrid}>
        {copy.weekdays.map((day) => <span key={day}>{day}</span>)}
        {days.map((day) => {
          const load = dailyLoad.get(day) ?? 0
          const description = partialLoad && !dailyLoad.has(day) ? undefined : `${copy.dailyLoad}: ${percent.format(load / 100)}`
          return (
            <button
              key={day}
              type="button"
              aria-label={dateLabel(day, { dateStyle: 'full' }, copy.locale)}
              title={description}
              aria-pressed={day === date}
              aria-current={day === today ? 'date' : undefined}
              data-outside={!day.startsWith(month)}
              data-load={load === 100 ? 'full' : load >= 75 ? 'high' : load >= 50 ? 'medium' : 'low'}
              style={{ '--daily-load': `${load}%` } as CSSProperties}
              onClick={() => { browse(day.slice(0, 7)); select(day) }}
            >
              {Number(day.slice(-2))}
            </button>
          )
        })}
      </div>
    </section>
  )
}

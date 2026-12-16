'use client'

import { useId, useRef, useState, type FormEvent } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  closing, customers, dateLabel, getDailyLoad, getDemoClock, isAvailable, moveDay, opening, step, timeLabel,
  type DemoBooking, type DemoCalendarData, type DemoClock, type Position,
} from './demoCalendar'
import { MiniCalendar } from './MiniCalendar'
import styles from './calendar.module.css'
import type { WorkspaceMessages } from './workspaceMessages'

export function BookingForm({ position, booking, bookings, clock, save, close, copy, resources, services }: Pick<DemoCalendarData, 'resources' | 'services'> & {
  position: Position
  booking?: DemoBooking
  bookings: DemoBooking[]
  clock: DemoClock
  save: (booking: Omit<DemoBooking, 'id'>) => void
  close: () => void
  copy: WorkspaceMessages
}) {
  const [target, setTarget] = useState(position)
  const [service, setService] = useState(booking?.service ?? '')
  const [customer, setCustomer] = useState(booking?.customer ?? '')
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [calendarOpen, setCalendarOpen] = useState(false)
  const calendarId = useId()
  const dateButton = useRef<HTMLButtonElement>(null)
  const duration = booking ? booking.end - booking.start : services.find(({ id }) => id === service)?.duration ?? step
  const matchingServices = services.filter(({ resourceIDs }) => resourceIDs.includes(target.resource))
  const slots = Array.from({ length: (closing - opening) / step }, (_, index) => opening + index * step)
    .filter((start) => isAvailable({ ...target, start }, duration, bookings, clock, booking?.id))
  const start = slots.includes(target.start) ? target.start : slots[0]
  const normalized = query.trim().toLowerCase()
  const digits = normalized.replace(/\D/g, '')
  const matches = normalized ? customers.filter(({ name, email, phone }) =>
    name.toLowerCase().includes(normalized) || email.includes(normalized) ||
    (/^[\d+()\s-]+$/.test(normalized) && digits && phone.replace(/\D/g, '').includes(digits)),
  ) : []

  function changeDate(date: string) {
    setTarget((current) => ({ ...current, date }))
    setCalendarOpen(false)
    setError('')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!customer.trim()) {
      setError(copy.selectCustomer)
      return
    }
    if (start === undefined || !isAvailable({ ...target, start }, duration, bookings, getDemoClock(), booking?.id)) {
      setError(copy.noTime)
      return
    }
    save({
      ...target,
      start,
      end: start + duration,
      service,
      customer: customer.trim(),
      status: booking?.status ?? 'confirmed',
      note: booking?.note,
    })
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      {!booking && (
        <div className={styles.customerSearch}>
          <label><span>{copy.customer}</span><span className={styles.searchInput}><Search /><input
            placeholder={copy.findCustomer}
            value={customer || query}
            onChange={(event) => { setQuery(event.target.value); setCustomer(''); setError('') }}
          /></span></label>
          {!customer && normalized && (
            <div className={styles.matches}>
              {matches.map((match) => (
                <button type="button" key={match.email} onClick={() => setCustomer(match.name)}>
                  <strong>{match.name}</strong><small>{match.email} · {match.phone}</small>
                </button>
              ))}
              {!matches.length && (
                <button type="button" onClick={() => setCustomer(query.trim())}>{copy.useName} “{query.trim()}”</button>
              )}
            </div>
          )}
        </div>
      )}
      <label><span>{copy.resource}</span><select aria-label={copy.resource} value={target.resource} onChange={(event) => {
        setTarget({ ...target, resource: event.target.value })
        if (!booking) setService('')
      }}>
        {resources.filter(({ id }) => !booking?.service || services.some((item) => item.id === booking.service && item.resourceIDs.includes(id)))
          .map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      {!booking && <label><span>{copy.service}</span><select aria-label={copy.service} value={service} onChange={(event) => setService(event.target.value)}>
        <option value="">{copy.noService}</option>
        {matchingServices.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
      </select></label>}
      <div
        className={styles.formDate}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setCalendarOpen(false)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !calendarOpen) return
          event.preventDefault()
          event.stopPropagation()
          setCalendarOpen(false)
          dateButton.current?.focus()
        }}
      >
        <div className={styles.formDateControls} role="group" aria-label={copy.date}>
          <Button type="button" variant="outline" size="icon" aria-label={copy.previousDay} onClick={() => changeDate(moveDay(target.date, -1))}><ChevronLeft /></Button>
          <Button
            ref={dateButton}
            type="button"
            variant="outline"
            className={styles.formDateButton}
            aria-expanded={calendarOpen}
            aria-controls={calendarOpen ? calendarId : undefined}
            onClick={() => setCalendarOpen(!calendarOpen)}
          >
            <CalendarDays /><span>{dateLabel(target.date, { weekday: 'long', day: 'numeric', month: 'long' }, copy.locale)}</span>
          </Button>
          <Button type="button" variant="outline" size="icon" aria-label={copy.nextDay} onClick={() => changeDate(moveDay(target.date, 1))}><ChevronRight /></Button>
        </div>
        {calendarOpen && (
          <div id={calendarId} className={styles.formCalendar}>
            <MiniCalendar
              date={target.date}
              today={clock.today}
              copy={copy}
              dailyLoad={getDailyLoad(bookings, target.resource, resources.length)}
              select={(date) => {
                changeDate(date)
                dateButton.current?.focus()
              }}
            />
          </div>
        )}
      </div>
      <fieldset className={styles.formSlots}>
        <legend>{copy.availableSlots}</legend>
        {slots.length > 0 ? (
          <div className={styles.formSlotGrid}>
            {slots.map((time) => (
              <Button
                key={time}
                type="button"
                size="sm"
                variant={time === start ? 'default' : 'outline'}
                aria-pressed={time === start}
                onClick={() => {
                  setTarget((current) => ({ ...current, start: time }))
                  setError('')
                }}
              >
                {timeLabel(time)}–{timeLabel(time + duration)}
              </Button>
            ))}
          </div>
        ) : <p role="status">{copy.noSlots}</p>}
      </fieldset>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.formActions}>
        <Button type="button" variant="outline" onClick={close}>{copy.close}</Button>
        <Button type="submit">{booking ? copy.move : copy.create}</Button>
      </div>
    </form>
  )
}

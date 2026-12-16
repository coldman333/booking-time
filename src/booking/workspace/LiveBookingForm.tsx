'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'

import { dateLabel, moveDay, type Position } from './demoCalendar'
import {
  getWorkspaceData, postWorkspaceData, wallMinute, writeErrorMessage,
  type CalendarBooking, type CalendarCustomer, type CalendarSlot, type LiveWorkspace,
} from './liveCalendar'
import styles from './calendar.module.css'
import type { WorkspaceMessages } from './workspaceMessages'

type SlotsResult = { key: string; slots: CalendarSlot[] | null }
type SearchResult = { key: string; customers: CalendarCustomer[] | null }

export function LiveBookingForm({ position, booking, live, copy, close, saved }: {
  position: Position
  booking?: CalendarBooking
  live: LiveWorkspace
  copy: WorkspaceMessages
  close: () => void
  saved: (id: number, position: Position) => void
}) {
  const destinationService = booking?.service
    ? live.services.find((item) => String(item.id) === booking.service)
    : undefined
  const resources = live.resources.filter(({ id, active }) =>
    active && (!booking?.service || destinationService?.resources.includes(Number(id))),
  )
  const [target, setTarget] = useState({
    ...position, resource: resources.some(({ id }) => id === position.resource) ? position.resource : resources[0]?.id ?? '',
  })
  const [service, setService] = useState('')
  const [slot, setSlot] = useState('')
  const [query, setQuery] = useState('')
  const [customer, setCustomer] = useState<CalendarCustomer>()
  const [newCustomer, setNewCustomer] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [slotsResult, setSlotsResult] = useState<SlotsResult>()
  const [searchResult, setSearchResult] = useState<SearchResult>()
  const [slotRevision, setSlotRevision] = useState(0)
  const [searchRevision, setSearchRevision] = useState(0)
  const [error, setError] = useState('')
  const { endpoint, timeZone, copy: text } = live
  const bookingId = booking?.id
  const trimmedQuery = query.trim()
  const matchingServices = live.services.filter((item) => item.resources.includes(Number(target.resource)))
  const searchKey = `${trimmedQuery}:${searchRevision}`
  const slotKey = `${target.date}:${target.resource}:${service}:${slotRevision}`
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const label = new Intl.DateTimeFormat(copy.locale, { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

  useEffect(() => {
    if (!target.resource) return
    const controller = new AbortController()
    const params = { action: 'slots', date: target.date, resource: target.resource }
    void getWorkspaceData<{ slots: CalendarSlot[] }>(endpoint, {
      ...params,
      ...(bookingId !== undefined ? { booking: String(bookingId) } : service ? { service } : {}),
    }, controller.signal).then(({ slots }) => {
      if (!controller.signal.aborted) setSlotsResult({ key: slotKey, slots })
    }).catch(() => {
      if (!controller.signal.aborted) setSlotsResult({ key: slotKey, slots: null })
    })
    return () => controller.abort()
  }, [bookingId, endpoint, service, slotKey, target.date, target.resource])

  useEffect(() => {
    if (bookingId !== undefined || customer || newCustomer || trimmedQuery.length < 2) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void postWorkspaceData<{ customers: CalendarCustomer[] }>(endpoint, { action: 'search', query: trimmedQuery }, controller.signal)
        .then(({ customers }) => {
          if (!controller.signal.aborted) setSearchResult({ key: searchKey, customers })
        }).catch(() => {
          if (!controller.signal.aborted) setSearchResult({ key: searchKey, customers: null })
        })
    }, 220)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [bookingId, customer, endpoint, newCustomer, searchKey, trimmedQuery])

  const slots = slotsResult?.key === slotKey ? slotsResult.slots : undefined
  const customers = searchResult?.key === searchKey ? searchResult.customers : undefined
  const chosen = slots?.find(({ start }) => start === slot) ??
    slots?.find(({ start }) => wallMinute(start, clock) >= target.start) ?? slots?.[0]
  const duplicateLabels = new Set<string>()
  const times = new Set<string>()
  for (const { start } of slots ?? []) {
    const time = label.format(new Date(start))
    if (times.has(time)) duplicateLabels.add(time)
    times.add(time)
  }
  const offsetLabel = new Intl.DateTimeFormat(copy.locale, {
    timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'shortOffset',
  })

  function changeTarget(patch: Partial<Position>) {
    setTarget((current) => ({ ...current, ...patch }))
    setSlot('')
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (live.busy || !chosen) return
    if (!booking && !customer && (!newCustomer || !email.trim())) {
      setError(text.chooseCustomer)
      return
    }
    const updatedAt = booking?.updatedAt
    if (booking && !updatedAt) {
      setError(text.saveFailed)
      return
    }
    setError('')
    const position = { ...target, start: wallMinute(chosen.start, clock) }
    const fields = { resource: Number(target.resource), startTime: chosen.start }
    try {
      const id = booking && updatedAt
        ? await live.save({ action: 'move', id: booking.id, updatedAt, ...fields })
        : await live.save({
          action: 'create', ...fields, ...(service ? { service: Number(service) } : {}),
          ...(customer ? { customerId: customer.id } : { customer: { name: name.trim(), email: email.trim(), phone: phone.trim() || undefined } }),
        })
      saved(id, position)
    } catch (error) {
      setError(writeErrorMessage(error, text))
      setSlotRevision((current) => current + 1)
    }
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      {!booking && (
        <div className={styles.customerSearch}>
          {!newCustomer ? <>
            <label><span>{copy.customer}</span><span className={styles.searchInput}><Search /><input
              placeholder={copy.findCustomer}
              value={customer?.name ?? customer?.email ?? query}
              onChange={(event) => { setQuery(event.target.value); setCustomer(undefined); setError('') }}
            /></span></label>
            {!customer && trimmedQuery.length >= 2 && (
              <div className={styles.matches}>
                {customers?.map((match) => (
                  <button type="button" key={match.id} onClick={() => { setCustomer(match); setError('') }}>
                    <strong>{match.name ?? match.email}</strong>{(match.name || match.phone) && <small>{[match.name && match.email, match.phone].filter(Boolean).join(' · ')}</small>}
                  </button>
                ))}
                {customers === undefined && <p className={styles.formStatus} role="status">{text.loading}</p>}
                {customers === null && <p className={styles.formStatus} role="alert">{text.customerSearchFailed} <button type="button" onClick={() => setSearchRevision((current) => current + 1)}>{text.retry}</button></p>}
                {customers?.length === 0 && <p className={styles.formStatus} role="status">{text.noCustomers}</p>}
              </div>
            )}
            {!customer && <div className={styles.customerActions}>
              <Button type="button" size="sm" variant="outline" onClick={() => { setNewCustomer(true); setError('') }}>{text.createCustomer}</Button>
            </div>}
          </> : <>
            <label>{text.name}<input autoComplete="name" maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label>{text.email}<input type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label>{text.phone}<input type="tel" autoComplete="tel" maxLength={80} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
            <div className={styles.customerActions}>
              <Button type="button" size="sm" variant="outline" onClick={() => { setNewCustomer(false); setError('') }}>{copy.back}</Button>
            </div>
          </>}
        </div>
      )}
      <label><span>{copy.resource}</span><select aria-label={copy.resource} value={target.resource} disabled={!resources.length} onChange={(event) => {
        changeTarget({ resource: event.target.value })
        setService('')
      }}>
        {resources.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      {!booking && <label><span>{copy.service}</span><select aria-label={copy.service} value={service} onChange={(event) => {
        setService(event.target.value)
        setSlot('')
        setError('')
      }}>
        <option value="">{copy.noService}</option>
        {matchingServices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select></label>}
      <div className={styles.formDateControls} role="group" aria-label={copy.date}>
        <Button type="button" variant="outline" size="icon" aria-label={copy.previousDay} onClick={() => changeTarget({ date: moveDay(target.date, -1) })}><ChevronLeft /></Button>
        <label className={styles.dateControl}>
          <CalendarDays aria-hidden="true" /><span>{dateLabel(target.date, { day: 'numeric', month: 'long' }, copy.locale)}</span>
          <input aria-label={copy.date} type="date" value={target.date} onChange={(event) => { if (event.target.value) changeTarget({ date: event.target.value }) }} />
        </label>
        <Button type="button" variant="outline" size="icon" aria-label={copy.nextDay} onClick={() => changeTarget({ date: moveDay(target.date, 1) })}><ChevronRight /></Button>
      </div>
      <fieldset className={styles.formSlots}>
        <legend>{copy.availableSlots}</legend>
        {slots?.length ? (
          <div className={styles.formSlotGrid}>
            {slots.map(({ start, end }) => {
              const startDate = new Date(start)
              const startLabel = label.format(startDate)
              return (
                <Button key={start} className={styles.liveSlot} type="button" size="sm" variant={start === chosen?.start ? 'default' : 'outline'} aria-pressed={start === chosen?.start}
                  onClick={() => { setSlot(start); setError('') }}>
                  {duplicateLabels.has(startLabel) ? offsetLabel.format(startDate) : startLabel}–{label.format(new Date(end))}
                </Button>
              )
            })}
          </div>
        ) : slots === null ? (
          <p role="alert">{text.slotsFailed} <button type="button" onClick={() => setSlotRevision((current) => current + 1)}>{text.retry}</button></p>
        ) : <p role="status">{slots === undefined && target.resource ? text.loading : copy.noSlots}</p>}
      </fieldset>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.formActions}>
        <Button type="button" variant="outline" onClick={close} disabled={live.busy}>{copy.close}</Button>
        <Button type="submit" disabled={!chosen || live.busy}>{live.busy ? text.saving : booking ? copy.move : copy.create}</Button>
      </div>
    </form>
  )
}

'use client'
import { Suspense, useEffect, useState } from 'react'
import { Check, Send } from 'lucide-react'
import { ResourceSelector } from './ResourceSelector'
import { DatePickerSelector } from './DatePickerSelector'
import { BookingForm } from './BookingForm'
import type { TenantLanguage } from '@/site/sitePaths'
import { trackEvent } from '@/site/analytics/trackEvent'
import { bookingMessages, formatBookingDay, formatBookingRange, formatBookingTime } from './bookingMessages'
import { civilDate } from '../utils/civilTime'
import styles from './booking-widget.module.css'
import { useAvailableSlots, type BookingResource, type BookingSlot } from './hooks/useAvailableSlots'

const NO_SERVICE = 0

export interface BookingServiceOption {
  id: number
  group: string
  name: string
  durationMinutes?: number | null
  priceLabel?: string
  resources: BookingResource[]
}

export interface BookingWidgetProps {
  apiBase: string
  language?: TenantLanguage
  serviceId?: number
  catalogID?: string
  serviceName?: string
  serviceResources?: BookingResource[]
  timeZone?: string
  /** Lets the visitor pick the service first; its zones and duration then define the free times. */
  services?: BookingServiceOption[]
  /** Set on BookTime's own demo sites only: counts a finished booking. */
  demoSlug?: string
}

export const BookingWidget = ({
  apiBase, language, catalogID, timeZone, services, demoSlug, ...fixed
}: BookingWidgetProps) => {
  const messages = bookingMessages[language ?? 'en']
  const [pickedServiceId, setServiceId] = useState(services?.[0]?.id)
  const option = pickedServiceId === NO_SERVICE ? undefined
    : services?.find(({ id }) => id === pickedServiceId) ?? services?.[0]
  const serviceId = fixed.serviceId ?? option?.id
  const serviceName = fixed.serviceName ?? option?.name ?? (services?.length ? messages.noService : undefined)
  const serviceResources = fixed.serviceResources ?? option?.resources
  const { resources, slots, units, slotsDate, loading, loadSlots, reload, error: slotsError } = useAvailableSlots(
    apiBase, serviceId ? { id: serviceId, catalogID, language, resources: serviceResources ?? [] } : undefined,
    Boolean(services?.length),
  )
  const [error, setError] = useState<string | null>(null)
  const [selectedResourceId, setResourceId] = useState('')
  const resourceId = resources.some(({ id }) => String(id) === selectedResourceId)
    ? selectedResourceId
    : resources[0] ? String(resources[0].id) : ''
  const [today] = useState(() => civilDate(new Date(), timeZone ?? 'UTC'))
  // Until the visitor picks a day, show the nearest one with free time.
  const [pickedDate, setDate] = useState<string | null>(null)
  const date = pickedDate ?? slotsDate ?? today
  const [selected, setSelected] = useState<BookingSlot | null>(null)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [receipt, setReceipt] = useState<{ start: string; end: string; resourceName?: string; serviceName?: string; telegramURL?: string } | null>(null)

  useEffect(() => {
    if (resourceId) loadSlots(resourceId, pickedDate ?? today, !pickedDate)
  }, [resourceId, pickedDate, today, loadSlots])

  const starts = new Map(slots.map((slot) => [slot.start, slot]))
  const times = [...new Map([...slots, ...units].map((slot) => [slot.start, slot])).values()]
    .sort((a, b) => a.start.localeCompare(b.start))

  const onPickService = (id: number) => {
    setServiceId(id)
    setError(null)
    setSelected(null)
  }

  const onPickResource = (id: string) => {
    setResourceId(id)
    setError(null)
    setSelected(null)
  }

  const onPickDate = (d: string) => {
    setDate(d)
    setError(null)
    setSelected(null)
  }


  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selected) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch(`${apiBase}/booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resource: parseInt(resourceId),
          startTime: selected.start,
          endTime: selected.end,
          service: serviceId,
          catalog: serviceId ? catalogID : undefined,
          language,
          customer: { email, name, phone },
        }),
      })
      if (!res.ok) {
        const data = language === 'uk' ? {} : await res.json().catch(() => ({}))
        if (res.status === 409) {
          await reload()
          setSelected(null)
          setError(messages.slotTaken)
        } else {
          setError(data.error ?? messages.bookingError)
        }
        return
      }
      const data = await res.json().catch(() => null) as { booking?: { serviceSnapshot?: { name?: string } }; telegramURL?: string } | null
      setReceipt({
        start: selected.start,
        end: selected.end,
        resourceName: resources.find(({ id }) => String(id) === resourceId)?.name,
        serviceName: data?.booking?.serviceSnapshot?.name ?? (serviceId ? undefined : serviceName),
        telegramURL: data?.telegramURL,
      })
      setSelected(null)
      if (demoSlug) trackEvent('demo_booking_submitted', { tenant: demoSlug })
      reload()
    } catch {
      setError(messages.bookingError)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={fixed.serviceId ? styles.widget : `${styles.widget} ${styles.card}`}>
      {services && services.length > 0 && (
        <label className={styles.service}>
          <span>{messages.service}</span>
          <select value={option?.id ?? NO_SERVICE} onChange={(e) => onPickService(Number(e.target.value))}>
            {[...new Set(services.map(({ group }) => group))].map((group) => (
              <optgroup key={group} label={group}>
                {services.filter((entry) => entry.group === group).map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {[entry.name, entry.durationMinutes && `${entry.durationMinutes} ${messages.minutes}`, entry.priceLabel]
                      .filter(Boolean).join(' · ')}
                  </option>
                ))}
              </optgroup>
            ))}
            <optgroup label={messages.otherGroup}>
              <option value={NO_SERVICE}>{messages.noService}</option>
            </optgroup>
          </select>
        </label>
      )}
      <Suspense fallback={<p className={styles.resource}>{messages.loadingResources}</p>}>
        {resources.length > 0 && (
          <ResourceSelector
            resources={resources}
            resourceId={resourceId}
            language={language}
            onPickResource={onPickResource}
          />
        )}
      </Suspense>
      <DatePickerSelector
        date={date}
        language={language}
        timeZone={timeZone}
        onPickDate={onPickDate}
      />

      {slotsError ? <p className={styles.message} role="status">{messages.loadingError}</p> : loading ? (
        <div aria-label={messages.loadingSlots} className={styles.slots} role="status">
          {Array.from({ length: 12 }, (_, index) => <span key={index} className={styles.skeleton} />)}
        </div>
      ) : slots.length === 0 ? (
        <p className={styles.message}>{messages.noSlots}</p>
      ) : (
        <div className={styles.slots}>
          {times.map((time) => {
            const start = starts.get(time.start)
            return (
              <button
                key={time.start}
                type="button"
                aria-pressed={selected?.start === time.start}
                data-in-visit={(selected && time.start < selected.end && time.end > selected.start) || undefined}
                disabled={!start}
                onClick={() => {
                  setError(null)
                  if (start) setSelected(start)
                }}
                className={styles.slot}
              >
                {formatBookingTime(time.start, language, timeZone)}
              </button>
            )
          })}
        </div>
      )}
      {!loading && !slotsError && slots.length > 0 && times.length > slots.length && (
        <p className={styles.note}>{messages.tooShort}</p>
      )}

      {selected?.ends && (
        <div className={styles.lengths} role="group" aria-label={messages.slotCount}>
          <p>{messages.slotCount}</p>
          {messages.slots.map((label, index) => {
            const end = selected.ends?.[index]
            return (
              <button
                key={label}
                type="button"
                aria-pressed={end === selected.end}
                disabled={!end}
                onClick={() => end && setSelected({ ...selected, end })}
                className={styles.slot}
              >
                {label}
              </button>
            )
          })}
        </div>
      )}

      {selected && (
        <BookingForm
          selected={selected}
          language={language}
          timeZone={timeZone}
          serviceName={serviceName}
          email={email}
          name={name}
          phone={phone}
          setEmail={setEmail}
          setName={setName}
          setPhone={setPhone}
          onSubmit={submit}
          submitting={submitting}
          error={error}
        />
      )}

      {!selected && error && <p className={styles.error} role="alert">{error}</p>}

      {receipt && !selected && (
        <div role="status" className={styles.receipt}>
          <span className={styles.receiptIcon}><Check aria-hidden="true" /></span>
          <div>
            <p className={styles.receiptTitle}>{messages.received}</p>
            <p className={styles.receiptDetails}>
              <span>{formatBookingDay(receipt.start, language, timeZone)}, {formatBookingRange(receipt, language, timeZone)}</span>
              {[receipt.resourceName, receipt.serviceName].filter(Boolean).map((detail) => (
                <span key={detail}>{detail}</span>
              ))}
            </p>
            <p className={styles.receiptNote}>{messages.receivedNote}</p>
            {receipt.telegramURL && (
              <a className={styles.receiptLink} href={receipt.telegramURL} target="_blank" rel="noopener noreferrer">
                <Send aria-hidden="true" />{messages.telegram}
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

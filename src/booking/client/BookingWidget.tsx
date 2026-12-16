'use client'
import { Suspense, useEffect, useState } from 'react'
import { ResourceSelector } from './ResourceSelector'
import { DatePickerSelector } from './DatePickerSelector'
import { BookingForm } from './BookingForm'
import type { TenantLanguage } from '@/site/sitePaths'
import { bookingMessages, formatBookingTime } from './bookingMessages'
import { civilDate } from '../utils/civilTime'
import { useAvailableSlots, type BookingResource } from './hooks/useAvailableSlots'

export interface BookingWidgetProps {
  apiBase: string
  language?: TenantLanguage
  serviceId?: number
  catalogID?: string
  serviceName?: string
  serviceResources?: BookingResource[]
  timeZone?: string
}

export const BookingWidget = ({ apiBase, language, serviceId, catalogID, serviceName, serviceResources, timeZone }: BookingWidgetProps) => {
  const messages = bookingMessages[language ?? 'en']
  const { resources, slots, loading, loadSlots, reload, error: slotsError } = useAvailableSlots(
    apiBase, serviceId ? { id: serviceId, catalogID, language, resources: serviceResources ?? [] } : undefined,
  )
  const [error, setError] = useState<string | null>(null)
  const [selectedResourceId, setResourceId] = useState('')
  const resourceId = selectedResourceId || (resources[0] ? String(resources[0].id) : '')
  const [date, setDate] = useState(() => civilDate(new Date(), timeZone ?? 'UTC'))
  const [selected, setSelected] = useState<{ start: string; end: string } | null>(null)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [receipt, setReceipt] = useState<{ serviceName?: string } | null>(null)

  useEffect(() => {
    if (resourceId && date) loadSlots(resourceId, date)
  }, [resourceId, date, loadSlots])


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
          catalog: catalogID,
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
      const data = await res.json().catch(() => null) as { booking?: { serviceSnapshot?: { name?: string } } } | null
      setReceipt({ serviceName: data?.booking?.serviceSnapshot?.name })
      setSelected(null)
      reload()
    } catch {
      setError(messages.bookingError)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={serviceId ? 'rounded-xl bg-white text-gray-800 p-3 sm:p-4' : 'max-w-2xl mx-auto p-6 bg-white border border-gray-200 rounded-xl shadow-lg'}>
      <div className="flex flex-wrap justify-center items-center gap-4 mb-8">
        <Suspense fallback={<p className="text-gray-500 animate-pulse text-center py-4">{messages.loadingResources}</p>}>
          {resources.length > 0 && (
            <ResourceSelector
              resources={resources}
              resourceId={resourceId}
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
      </div>

      {slotsError ? <p role="status">{messages.loadingError}</p> : loading ? (
        <p className="text-gray-500 animate-pulse text-center py-4">{messages.loadingSlots}</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mt-6">
          {slots.map((s) => (
            <button
              key={s.start}
              onClick={() => {
                setError(null)
                setSelected(s)
              }}
              className={`px-4 py-2 text-sm font-medium border rounded-md transition-all duration-200 ${
                selected?.start === s.start
                  ? 'bg-primary text-white border-primary hover:opacity-90 shadow-sm'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {formatBookingTime(s.start, language, timeZone)}
            </button>
          ))}
          {slots.length === 0 && <p className="text-gray-500 text-center py-8 italic col-span-full">{messages.noSlots}</p>}
        </div>
      )}

      {selected && (
        <div className="mt-8 flex justify-center">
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
        </div>
      )}

      {!selected && error && <p className="mt-4 text-sm text-red-600" role="alert">{error}</p>}

      {receipt && (
        <div role="status" className="p-4 mt-6 bg-green-50 text-green-700 border border-green-200 rounded-md text-center font-medium">
          <p>{messages.received}</p>
          {receipt.serviceName && <p>{messages.service} <strong>{receipt.serviceName}</strong></p>}
        </div>
      )}
    </div>
  )
}

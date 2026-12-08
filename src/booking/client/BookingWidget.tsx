'use client'
import { Suspense, useEffect, useState } from 'react'
import { ResourceSelector } from './ResourceSelector'
import { DatePickerSelector } from './DatePickerSelector'
import { BookingForm } from './BookingForm'
import type { TenantLanguage } from '@/site/sitePaths'
import { bookingMessages, formatBookingTime } from './bookingMessages'
import { useAvailableSlots } from './hooks/useAvailableSlots'

export interface BookingWidgetProps {
  apiBase: string
  language?: TenantLanguage
}

export const BookingWidget = ({ apiBase, language }: BookingWidgetProps) => {
  const messages = bookingMessages[language ?? 'en']
  const { resources, slots, loading, loadSlots, reload } = useAvailableSlots(apiBase)
  const [error, setError] = useState<string | null>(null)
  const [selectedResourceId, setResourceId] = useState('')
  const resourceId = selectedResourceId || (resources[0] ? String(resources[0].id) : '')
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10))
  const [selected, setSelected] = useState<{ start: string; end: string } | null>(null)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (resourceId && date) loadSlots(resourceId, date)
  }, [resourceId, date, loadSlots])


  const onPickResource = (id: string) => {
    setResourceId(id)
    setSelected(null)
  }

  const onPickDate = (d: string) => {
    setDate(d)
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
          customer: { email, name, phone },
        }),
      })
      if (!res.ok) {
        const data = language === 'uk' ? {} : await res.json().catch(() => ({}))
        setError(data.error ?? messages.bookingError)
        return
      }
      setSubmitted(true)
      setSelected(null)
      reload()
    } catch {
      setError(messages.bookingError)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto p-6 bg-white border border-gray-200 rounded-xl shadow-lg">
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
          onPickDate={onPickDate}
        />
      </div>

      {loading ? (
        <p className="text-gray-500 animate-pulse text-center py-4">{messages.loadingSlots}</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 mt-6">
          {slots.map((s) => (
            <button
              key={s.start}
              onClick={() => setSelected(s)}
              className={`px-4 py-2 text-sm font-medium border rounded-md transition-all duration-200 ${
                selected?.start === s.start
                  ? 'bg-primary text-white border-primary hover:opacity-90 shadow-sm'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {formatBookingTime(s.start, language)}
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

      {submitted && (
        <div className="p-4 mt-6 bg-green-50 text-green-700 border border-green-200 rounded-md text-center font-medium">
          {messages.received}
        </div>
      )}
    </div>
  )
}

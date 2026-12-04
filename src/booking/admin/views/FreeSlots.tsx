'use client'
import { useEffect, useState } from 'react'
import { useConfig, toast } from '@payloadcms/ui'
import { formatAdminURL } from 'payload/shared'

interface Resource {
  id: string | number
  name: string
  active?: boolean
}

interface Slot {
  start: string
  end: string
}

interface Availability {
  query: string
  slots: Slot[]
  error?: string
}

const formatTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export const FreeSlotsView = () => {
  const { config } = useConfig()
  const [resources, setResources] = useState<Resource[]>([])
  const [resourceId, setResourceId] = useState<string>('')
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10))
  const apiBase = `${config.serverURL || ''}${config.routes.api}`
  const query = resourceId && date
    ? `${apiBase}/booking/available-slots?resource=${resourceId}&date=${date}`
    : null
  const [availability, setAvailability] = useState<Availability | null>(null)
  const [formError, setError] = useState<string | null>(null)
  const currentAvailability = availability?.query === query ? availability : null
  const slots = currentAvailability?.slots ?? []
  const loading = Boolean(query && !currentAvailability)
  const error = formError ?? currentAvailability?.error

  const [bookingSlot, setBookingSlot] = useState<Slot | null>(null)
  const [customerEmail, setCustomerEmail] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    fetch(`${apiBase}/resources`)
      .then((r) => r.json())
      .then((data) => {
        setResources(data.docs ?? [])
        if (data.docs?.[0]) setResourceId(String(data.docs[0].id))
      })
      .catch(() => setResources([]))
  }, [apiBase])

  useEffect(() => {
    if (!query) return
    const controller = new AbortController()

    fetch(query, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`Could not load slots (HTTP ${res.status})`)
        return res.json() as Promise<{ slots?: Slot[] }>
      })
      .then(({ slots }) => {
        if (!controller.signal.aborted) setAvailability({ query, slots: slots ?? [] })
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setAvailability({ query, slots: [], error: String(err) })
      })

    return () => controller.abort()
  }, [query])

  const openBookingForm = (slot: Slot) => {
    setBookingSlot(slot)
    setCustomerEmail('')
    setCustomerName('')
    setCustomerPhone('')
    setError(null)
  }

  const closeBookingForm = () => {
    if (submitting) return
    setBookingSlot(null)
  }

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bookingSlot || !customerEmail.trim()) return
    setSubmitting(true)
    setError(null)
    try {
      const email = customerEmail.trim().toLowerCase()
      const findRes = await fetch(
        `${apiBase}/customers?where[email][equals]=${encodeURIComponent(email)}&limit=1`,
        { credentials: 'include' },
      )
      if (!findRes.ok) {
        setError(`Customer lookup failed: ${findRes.status}`)
        return
      }
      const findData = await findRes.json()
      let customerId: string | number | undefined = findData.docs?.[0]?.id

      if (!customerId) {
        const createRes = await fetch(`${apiBase}/customers`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            email,
            name: customerName.trim() || undefined,
            phone: customerPhone.trim() || undefined,
          }),
        })
        if (!createRes.ok) {
          console.log(await createRes.text())
          setError(`Customer create failed: ${createRes.status}`)
          return
        }
        const created = await createRes.json()
        customerId = created.doc?.id ?? created.id
      }

      if (!customerId) {
        setError('Customer ID missing after upsert')
        return
      }

      const res = await fetch(`${apiBase}/booking`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          resource: parseInt(resourceId) as number,
          startTime: bookingSlot.start,
          // endTime: bookingSlot.end,
          customer: {
            email: customerEmail.trim() || undefined,
          },
          status: 'confirmed',
        }),
      })
      if (!res.ok) {
        console.log(await res.text())
        const msg = `Booking failed: ${res.status}`
        setError(msg)
        toast.error(msg)
        return
      }
      setAvailability((current) =>
        current && current.query === query
          ? { ...current, slots: current.slots.filter((slot) => slot.start !== bookingSlot.start) }
          : current,
      )
      setBookingSlot(null)
      toast.success(`Booking confirmed for ${formatTime(bookingSlot.start)}`)
    } catch (err) {
      setError(String(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="freeslots-root">
      <h1>Free Slots</h1>
      <div className="freeslots-toolbar">
        <label>
          Resource:&nbsp;
          <select
            value={resourceId}
            onChange={(e) => {
              setResourceId(e.target.value)
              setError(null)
            }}
          >
            {resources.map((r) => (
              <option key={r.id} value={r.id}>
                {r.id} - {r.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Date:&nbsp;
          <input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value)
              setError(null)
            }}
          />
        </label>
      </div>
      {error && !bookingSlot && <p className="freeslots-error">{error}</p>}
      {loading ? (
        <p>Loading…</p>
      ) : slots.length === 0 ? (
        <p>No available slots.</p>
      ) : (
        <div className="freeslots-grid">
          {slots.map((s) => (
            <button
              key={s.start}
              onClick={() => openBookingForm(s)}
              className="freeslots-slot"
            >
              {formatTime(s.start)}
            </button>
          ))}
        </div>
      )}

      {bookingSlot && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={closeBookingForm}
          className="freeslots-modal-overlay"
        >
          <form
            onSubmit={submitBooking}
            onClick={(e) => e.stopPropagation()}
            className="freeslots-modal-form"
          >
            <h2>
              Book {formatTime(bookingSlot.start)}–{formatTime(bookingSlot.end)}
            </h2>

            {error && <p className="freeslots-modal-error">{error}</p>}

            <label className="freeslots-field">
              <span>Email *</span>
              <input
                type="email"
                required
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                autoFocus
                disabled={submitting}
              />
            </label>

            <label className="freeslots-field">
              <span>Name</span>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                disabled={submitting}
              />
            </label>

            <label className="freeslots-field">
              <span>Phone</span>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                disabled={submitting}
              />
            </label>

            <div className="freeslots-modal-actions">
              <button
                type="button"
                onClick={closeBookingForm}
                disabled={submitting}
                className="freeslots-btn freeslots-btn--secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !customerEmail.trim()}
                className="freeslots-btn freeslots-btn--primary"
              >
                {submitting ? 'Booking…' : 'Book'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export const _link = formatAdminURL

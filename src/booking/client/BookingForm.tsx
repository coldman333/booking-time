'use client'

import React from 'react'

interface BookingFormProps {
  selected: { start: string; end: string }
  email: string
  name: string
  phone: string
  setEmail: (val: string) => void
  setName: (val: string) => void
  setPhone: (val: string) => void
  onSubmit: (e: React.FormEvent) => void
  submitting: boolean
  error: string | null
}

const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export const BookingForm = ({
  selected,
  email,
  name,
  phone,
  setEmail,
  setName,
  setPhone,
  onSubmit,
  submitting,
  error,
}: BookingFormProps) => {
  return (
    <div className="p-6 border border-gray-200 rounded-lg bg-white shadow-sm max-w-md w-full">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <h3 className="text-lg font-semibold text-gray-800">
          Забронювати {formatTime(selected.start)}
        </h3>

        <div className="flex flex-col gap-1">
          <input
            type="email"
            required
            placeholder="Емейл"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary transition-all"
          />
        </div>

        <div className="flex flex-col gap-1">
          <input
            placeholder="Імʼя"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary transition-all"
          />
        </div>

        <div className="flex flex-col gap-1">
          <input
            placeholder="Телефон"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary transition-all"
          />
        </div>

        {error && (
          <p className="text-sm text-red-600">{error}</p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2 px-4 bg-primary text-white font-medium rounded-md hover:opacity-90 disabled:opacity-50 transition-colors"
        >
          {submitting ? 'Submitting…' : ' Відправити'}
        </button>
      </form>
    </div>
  )
}

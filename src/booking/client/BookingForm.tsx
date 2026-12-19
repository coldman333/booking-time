'use client'

import React from 'react'
import type { TenantLanguage } from '@/site/sitePaths'
import { bookingMessages, formatBookingRange } from './bookingMessages'
import styles from './booking-widget.module.css'

interface BookingFormProps {
  selected: { start: string; end: string }
  language?: TenantLanguage
  timeZone?: string
  serviceName?: string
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

export const BookingForm = ({
  selected,
  language,
  timeZone,
  serviceName,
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
  const messages = bookingMessages[language ?? 'uk']
  return (
    <form onSubmit={onSubmit} className={styles.form}>
      <h3>{messages.reserve} {formatBookingRange(selected, language, timeZone)}</h3>
      {serviceName && <p>{messages.service} <strong>{serviceName}</strong></p>}
      <input
        type="tel"
        required
        autoComplete="tel"
        pattern="(?:[^0-9]*[0-9]){9,}[^0-9]*"
        title={messages.phone}
        aria-label={messages.phone}
        placeholder={messages.phone}
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
      />
      <input
        type="email"
        required
        autoComplete="email"
        aria-label={messages.email}
        placeholder={messages.email}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <input
        autoComplete="name"
        aria-label={messages.name}
        placeholder={messages.name}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button type="submit" disabled={submitting} className={styles.submit}>
        {submitting ? messages.submitting : messages.submit}
      </button>
    </form>
  )
}

'use client'
import { useState } from 'react'

export interface CustomerPortalProps {
  apiBase: string
}

interface Booking {
  id: string | number
  startTime: string
  endTime: string
  status: string
  resource: { id: string | number } | string | number
}

const formatTime = (iso: string) => new Date(iso).toLocaleString()

const TOKEN_KEY = 'booking-refresh-token'

export const CustomerPortal = ({ apiBase }: CustomerPortalProps) => {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code' | 'list'>('email')
  const [error, setError] = useState<string | null>(null)
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(false)

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch(`${apiBase}/booking/request-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (!res.ok) {
        setError('Failed to send code')
        return
      }
      setStep('code')
    } finally {
      setLoading(false)
    }
  }

  const verify = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await fetch(`${apiBase}/booking/verify-access`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      })
      const data = await res.json()
      if (!res.ok || !data.refreshToken) {
        setError(data.error ?? 'Invalid code')
        return
      }
      localStorage.setItem(TOKEN_KEY, data.refreshToken)
      await loadBookings(data.refreshToken)
    } finally {
      setLoading(false)
    }
  }

  const loadBookings = async (token: string) => {
    const res = await fetch(`${apiBase}/booking/my-bookings`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) {
      setError('Failed to load bookings')
      return
    }
    const data = await res.json()
    setBookings(data.bookings ?? [])
    setStep('list')
  }

  const logout = async () => {
    const token = localStorage.getItem(TOKEN_KEY)
    if (token) {
      await fetch(`${apiBase}/booking/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
    }
    localStorage.removeItem(TOKEN_KEY)
    setStep('email')
    setBookings([])
  }

  if (step === 'list') {
    return (
      <div style={{ maxWidth: 720, margin: '0 auto', padding: 16, fontFamily: 'system-ui' }}>
        <h2>My bookings</h2>
        <button onClick={logout} style={{ marginBottom: 12 }}>Sign out</button>
        {bookings.length === 0 ? (
          <p>No bookings yet.</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th align="left">When</th>
                <th align="left">Status</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id} style={{ borderTop: '1px solid #eee' }}>
                  <td>{formatTime(b.startTime)}</td>
                  <td style={{ textTransform: 'capitalize' }}>{b.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    )
  }

  if (step === 'code') {
    return (
      <form onSubmit={verify} style={{ maxWidth: 360, margin: '0 auto', padding: 16, display: 'grid', gap: 8 }}>
        <h2>Enter code</h2>
        <p>We sent a 6-digit code to {email}.</p>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" required />
        {error && <p style={{ color: 'red' }}>{error}</p>}
        <button type="submit" disabled={loading}>{loading ? 'Verifying…' : 'Verify'}</button>
      </form>
    )
  }

  return (
    <form onSubmit={sendCode} style={{ maxWidth: 360, margin: '0 auto', padding: 16, display: 'grid', gap: 8 }}>
      <h2>Sign in</h2>
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="you@example.com"
      />
      {error && <p style={{ color: 'red' }}>{error}</p>}
      <button type="submit" disabled={loading}>{loading ? 'Sending…' : 'Send code'}</button>
    </form>
  )
}

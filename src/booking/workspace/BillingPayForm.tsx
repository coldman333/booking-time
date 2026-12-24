'use client'

import { useEffect, useState, type FormEvent } from 'react'

import type { BillingInterval } from '@/billing/period'
import { Button } from '@/components/ui/button'
import { supportEmail } from '@/site/contacts'
import type { TenantLanguage } from '@/site/sitePaths'

import styles from './calendar.module.css'
import { workspaceBillingMessages } from './workspaceMessages'

export type PayOption = {
  interval: BillingInterval
  price: string
  note: string | null
  payable: boolean
}

export function BillingPayForm({ language, tenant, options, initial, online }: {
  language: TenantLanguage; tenant: string; options: PayOption[]; initial?: BillingInterval; online: boolean
}) {
  const copy = workspaceBillingMessages[language]
  const [interval, selectInterval] = useState(initial ?? options[0].interval)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<'failed' | 'inProgress' | 'noRate' | 'noToken' | null>(null)
  const selected = options.find((option) => option.interval === interval) ?? options[0]
  const email = <a href={`mailto:${supportEmail}`}>{supportEmail}</a>

  // The browser may restore this page from memory after a visit to the payment page.
  useEffect(() => {
    const reload = (event: PageTransitionEvent) => { if (event.persisted) window.location.reload() }
    window.addEventListener('pageshow', reload)
    return () => window.removeEventListener('pageshow', reload)
  }, [])

  async function pay(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const response = await fetch(`/api/workspace/${tenant}/billing?lang=${language}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ interval }),
      })
      const data: { url?: string; error?: string } = await response.json()
      if (response.ok && data.url) {
        window.location.assign(data.url)
        return
      }
      setError(data.error === 'in-progress' ? 'inProgress' : data.error === 'no-rate' ? 'noRate'
        : data.error === 'unavailable' ? 'noToken' : 'failed')
    } catch {
      setError('failed')
    }
    setBusy(false)
  }

  return (
    <form className="grid gap-3.5" onSubmit={pay}>
      <fieldset className={styles.periods} disabled={busy}>
        <legend>{copy.period}</legend>
        {options.map((option) => (
          <label key={option.interval}>
            <input type="radio" name="interval" value={option.interval} checked={option.interval === interval} onChange={() => selectInterval(option.interval)} />
            <span>{copy[option.interval]}</span>
            <strong>{option.price}</strong>
          </label>
        ))}
      </fieldset>
      {!online ? <p className={styles.settingsAlert}>{copy.noToken} {email}.</p>
        : !selected.payable ? <p className={styles.settingsAlert}>{copy.noRate} {email}.</p>
          : <>
            <Button type="submit" disabled={busy}>{busy ? copy.opening : `${copy.pay} ${selected.price.replace('*', '')}`}</Button>
            <p className={styles.settingsNote}>{copy.howItWorks}</p>
          </>}
      {error && <p className={styles.error} role="alert">{copy[error]}{error !== 'inProgress' && <> {email}.</>}</p>}
      {selected.note && <p className={styles.settingsNote}>* {selected.note}</p>}
    </form>
  )
}

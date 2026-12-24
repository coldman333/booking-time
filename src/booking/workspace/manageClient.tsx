'use client'

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import type { TenantLanguage } from '@/site/sitePaths'

import styles from './calendar.module.css'
import manage from './manage.module.css'
import { manageMessages, type ManageMessages } from './manageMessages'

export const endpoint = (tenant: string) => `/api/workspace/${encodeURIComponent(tenant)}/manage`

/** Loads a section again after each query change and each `reload`, keeping the last data on screen meanwhile. */
export function useManageData<T>(tenant: string, query: string) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ data?: T; failed: boolean }>({ failed: false })
  useEffect(() => {
    const controller = new AbortController()
    void fetch(`${endpoint(tenant)}?${query}`, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error()
        const data = await response.json() as T
        if (!controller.signal.aborted) setResult({ data, failed: false })
      })
      .catch(() => { if (!controller.signal.aborted) setResult(({ data }) => ({ data, failed: true })) })
    return () => controller.abort()
  }, [tenant, query, revision])
  const reload = useCallback(() => setRevision((current) => current + 1), [])
  return { ...result, reload }
}

export function LoadState({ failed, reload, copy }: { failed: boolean; reload: () => void; copy: ManageMessages }) {
  return failed
    ? <p className={styles.notice} role="alert">{copy.loadFailed} <Button size="sm" variant="outline" onClick={reload}>{copy.retry}</Button></p>
    : <p className={styles.notice} role="status">{copy.loading}</p>
}

/** Saves one record. Returns the refusal in words, or nothing after a success. */
export async function saveRecord(language: TenantLanguage, tenant: string, body: Record<string, unknown>): Promise<string | undefined> {
  const { errors } = manageMessages[language]
  try {
    const response = await fetch(endpoint(tenant), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    if (response.ok) return undefined
    const { error, details } = await response.json() as { error: string; details?: Record<string, unknown> }
    const message = Object.hasOwn(errors, error) ? errors[error as keyof typeof errors] : errors.failed
    return message(details)
  } catch {
    return errors.failed()
  }
}

/** A form that saves one record, shows the refusal in words and reports the success to the page. */
export function ManageForm({ language, tenant, body, saved, close, onBusy, children }: {
  language: TenantLanguage; tenant: string
  body: () => Record<string, unknown>
  saved: () => void; close: () => void; onBusy: (busy: boolean) => void
  children: ReactNode
}) {
  const copy = manageMessages[language]
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    onBusy(true)
    setError('')
    const refusal = await saveRecord(language, tenant, body())
    setBusy(false)
    onBusy(false)
    if (refusal) setError(refusal)
    else saved()
  }

  return (
    <form className={`${styles.form} ${manage.form}`} onSubmit={submit}>
      {children}
      <div className={`${styles.formActions} ${manage.formActions}`}>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <Button type="button" variant="outline" disabled={busy} onClick={close}>{copy.close}</Button>
        <Button type="submit" disabled={busy}>{busy ? copy.saving : copy.save}</Button>
      </div>
    </form>
  )
}

export function Toggle({ label, hint, checked, change }: {
  label: string; hint?: string; checked: boolean; change: (checked: boolean) => void
}) {
  return (
    <label className={manage.check}>
      <input type="checkbox" checked={checked} onChange={(event) => change(event.target.checked)} />
      <span>{label}{hint && <small>{hint}</small>}</span>
    </label>
  )
}

export const toggled = <T,>(list: T[], item: T, on: boolean) => on ? [...list, item] : list.filter((other) => other !== item)

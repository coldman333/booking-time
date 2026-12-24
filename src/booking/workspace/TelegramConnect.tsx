'use client'

import { Send } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import type { TenantLanguage } from '@/site/sitePaths'

import { CalendarDialog } from './CalendarWorkspace'
import styles from './calendar.module.css'

const messages = {
  uk: {
    title: 'Сповіщення в Telegram',
    intro: 'Нові, змінені та скасовані записи цієї організації надходитимуть вам у Telegram.',
    connected: 'Підключено:', paused: 'сповіщення вимкнено в боті', create: 'Підключити Telegram', open: 'Відкрити Telegram',
    hint: 'У боті натисніть «Старт». Посилання одноразове й діє 30 хвилин.',
    disconnect: 'Відключити', failed: 'Не вдалося виконати дію. Спробуйте ще раз.', loading: 'Завантаження…', close: 'Закрити',
  },
  en: {
    title: 'Telegram notifications',
    intro: 'New, changed and cancelled bookings of this organization will reach you in Telegram.',
    connected: 'Connected:', paused: 'notifications are off in the bot', create: 'Connect Telegram', open: 'Open Telegram',
    hint: 'Press “Start” in the bot. The link works once, for 30 minutes.',
    disconnect: 'Disconnect', failed: 'Something went wrong. Please try again.', loading: 'Loading…', close: 'Close',
  },
}

type Status = { connections: { name: string | null; username: string | null; active: boolean }[] }

export function TelegramConnect({ language, tenant }: { language: TenantLanguage; tenant: string }) {
  const copy = messages[language]
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}><Send />Telegram</Button>
      {open && (
        <CalendarDialog title={copy.title} closeLabel={copy.close} close={() => setOpen(false)}>
          <Connection copy={copy} endpoint={`/api/workspace/${encodeURIComponent(tenant)}?lang=${language}`} />
        </CalendarDialog>
      )}
    </>
  )
}

function Connection({ copy, endpoint }: { copy: (typeof messages)['uk']; endpoint: string }) {
  const [status, setStatus] = useState<Status>()
  const [url, setURL] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(`${endpoint}&action=telegram`, { cache: 'no-store', signal })
      if (!response.ok) throw new Error()
      const next = await response.json() as Status
      setStatus(next)
      setFailed(false)
      if (next.connections.length) setURL(undefined)
    } catch {
      if (!signal?.aborted) setFailed(true)
    }
  }, [endpoint])

  // People return to this page after pressing Start in Telegram.
  useEffect(() => {
    const controller = new AbortController()
    const refresh = () => { if (document.visibilityState === 'visible') void load(controller.signal) }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      controller.abort()
      window.removeEventListener('focus', refresh)
    }
  }, [load])

  async function post(action: 'telegram-connect' | 'telegram-disconnect') {
    setBusy(true)
    setFailed(false)
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }),
      })
      if (!response.ok) throw new Error()
      const data = await response.json() as Status & { url?: string | null }
      if (action === 'telegram-disconnect') setStatus(data)
      else if (data.url) setURL(data.url)
      else throw new Error()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const connected = Boolean(status?.connections.length)
  return (
    <div className={styles.form}>
      <p>{copy.intro}</p>
      {!status && !failed && <p role="status" className={styles.formStatus}>{copy.loading}</p>}
      {connected && status?.connections.map(({ name, username, active }, index) => (
        <p key={index}>
          {copy.connected} <strong>{[name, username && `@${username}`].filter(Boolean).join(' · ') || 'Telegram'}</strong>
          {!active && <span className={styles.formStatus}> ({copy.paused}: /bookings_on)</span>}
        </p>
      ))}
      {url && !connected && <p className={styles.formStatus}>{copy.hint}</p>}
      {failed && <p role="alert" className={styles.error}>{copy.failed}</p>}
      <div className={styles.formActions}>
        {connected ? (
          <Button type="button" variant="outline" disabled={busy} onClick={() => void post('telegram-disconnect')}>{copy.disconnect}</Button>
        ) : url ? (
          <Button asChild><a href={url} target="_blank" rel="noopener noreferrer"><Send />{copy.open}</a></Button>
        ) : status && (
          <Button type="button" disabled={busy} onClick={() => void post('telegram-connect')}>{copy.create}</Button>
        )}
      </div>
    </div>
  )
}

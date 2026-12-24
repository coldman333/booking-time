import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'

import type { TenantLanguage } from '@/site/sitePaths'
import { currencyScale } from '@/booking/money'

import { getWeek, moveDay, type DemoBooking, type DemoClock } from './demoCalendar'
import { workspaceLiveMessages } from './workspaceMessages'
import { getWorkspaceClock } from './workspaceClock'

type Tenant = { slug: string; name: string; timeZone: string }
type BookingStatus = DemoBooking['status'] | 'rejected' | 'expired'
type RemoteCustomer = { id: number; name: string | null; email: string; phone?: string | null }
type RemoteBooking = {
  id: number; resource: number; customerName: string | null; startTime: string; endTime: string
  occupiedUntil?: string | null; status: BookingStatus; updatedAt: string
  employees: number[]
  serviceSnapshot?: { serviceId?: number | null; name?: string | null; price?: number | null; currency?: string | null } | null
}
type RemoteDay = { date: string; start: string; end: string }
type RemoteWindow = RemoteDay & { resource: number }
type RemoteService = { id: number; name: string; price: number | null; durationMinutes: number; resources: number[] }
type RemoteCalendar = {
  timeZone: string; currency: string
  resources: { id: number; name: string; active: boolean }[]
  services: RemoteService[]
  days: RemoteDay[]
  windows: RemoteWindow[]
  employees: { id: number; name: string; active: boolean; resources: number[] }[]
  bookings: RemoteBooking[]
}

export type CalendarBooking = Omit<DemoBooking, 'status'> & {
  status: BookingStatus
  serviceName?: string
  priceLabel?: string
  updatedAt?: string
  employees?: number[]
}
export type CalendarResource = { id: string; name: string; tone: string; initials: string; active: boolean }
type CalendarWindow = { resource: string; date: string; instant: string; start: number; end: number }
type Result<T> = { key: string; data: T | null }
export type CalendarSlot = { start: string; end: string }
export type CalendarCustomer = RemoteCustomer
type CustomerInput = { name: string; email: string; phone?: string }
type BookingWrite =
  | ({ action: 'create'; resource: number; startTime: string; service?: number } & ({ customerId: number } | { customer: CustomerInput }))
  | { action: 'move'; id: number; resource: number; startTime: string; updatedAt: string }
  | { action: 'employees'; id: number; employees: number[]; updatedAt: string }
  | { action: 'status'; id: number; status: 'confirmed' | 'cancelled'; updatedAt: string }

class WorkspaceRequestError extends Error {
  constructor(readonly status: number) {
    super(`Workspace request failed (${status})`)
  }
}

export async function getWorkspaceData<T>(endpoint: string, query: Record<string, string>, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${endpoint}&${new URLSearchParams(query)}`, { cache: 'no-store', signal })
  if (!response.ok) throw new WorkspaceRequestError(response.status)
  return response.json() as Promise<T>
}

export async function postWorkspaceData<T>(endpoint: string, body: BookingWrite | { action: 'search'; query: string }, signal?: AbortSignal): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  })
  if (!response.ok) throw new WorkspaceRequestError(response.status)
  return response.json() as Promise<T>
}

export function writeErrorMessage(error: unknown, copy: (typeof workspaceLiveMessages)[TenantLanguage]) {
  if (error instanceof WorkspaceRequestError) {
    if (error.status === 409) return copy.conflict
    if (error.status === 401 || error.status === 403) return copy.forbidden
    if (error.status === 400 || error.status === 422) return copy.invalidBooking
  }
  return copy.saveFailed
}

/** How often an open calendar looks for new requests from the site. */
const refreshInterval = 15_000
const tones = ['mint', 'lilac', 'sky', 'sand']
const clockFor = (timeZone: string) => new Intl.DateTimeFormat('en-GB', {
  timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
export function wallMinute(instant: string, clock: Intl.DateTimeFormat) {
  const [hour, minute] = clock.format(new Date(instant)).split(':').map(Number)
  return hour * 60 + minute
}

function getBoundaries(date: string) {
  const [from] = getWeek(date)
  return { from, to: moveDay(from, 7) }
}

function scheduleView(schedule: RemoteCalendar, language: TenantLanguage, date: string, week: boolean) {
  const clock = clockFor(schedule.timeZone)
  const days = new Map(schedule.days.map((day) => [day.date, day]))
  const resources: CalendarResource[] = schedule.resources.map((item) => ({
    ...item, id: String(item.id), tone: tones[item.id % tones.length],
    initials: item.name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase(),
  }))
  const windows = schedule.windows.flatMap((window): CalendarWindow[] => {
    const day = days.get(window.date)
    if (!day) return []
    return [{
      resource: String(window.resource), date: window.date, instant: window.start,
      start: window.start <= day.start ? 0 : wallMinute(window.start, clock),
      end: window.end >= day.end ? 1440 : wallMinute(window.end, clock),
    }]
  })
  const bookings = schedule.bookings.flatMap((booking): CalendarBooking[] => {
    const snapshot = booking.serviceSnapshot
    const currency = snapshot?.currency ?? schedule.currency
    const priceLabel = snapshot?.price && snapshot.price > 0
      ? new Intl.NumberFormat(language, { style: 'currency', currency }).format(snapshot.price / currencyScale(currency))
      : undefined
    return schedule.days.filter((day) => booking.startTime < day.end && booking.endTime > day.start).map((day) => {
      const start = booking.startTime <= day.start ? 0 : wallMinute(booking.startTime, clock)
      const displayedEnd = booking.endTime >= day.end ? 1440 : wallMinute(booking.endTime, clock)
      const elapsed = (Date.parse(booking.endTime) - Date.parse(booking.startTime)) / 60_000
      return {
        id: booking.id, date: day.date, resource: String(booking.resource), status: booking.status,
        customer: booking.customerName ?? workspaceLiveMessages[language].unnamedCustomer, start, end: displayedEnd <= start ? Math.min(1440, start + elapsed) : displayedEnd,
        updatedAt: booking.updatedAt, employees: booking.employees, service: String(snapshot?.serviceId ?? ''),
        serviceName: snapshot?.name ?? undefined, priceLabel,
      }
    })
  })
  const visibleDates = new Set(week ? getWeek(date) : [date])
  const intervals = [...windows, ...bookings].filter((item) => visibleDates.has(item.date))
  const gridStart = Math.min(480, ...intervals.map((item) => Math.floor(item.start / 60) * 60))
  const gridEnd = Math.max(1200, ...intervals.map((item) => Math.ceil(item.end / 60) * 60))
  const occupied = new Map<number, RemoteBooking[]>()
  for (const booking of schedule.bookings) {
    if (booking.status !== 'pending' && booking.status !== 'confirmed') continue
    const list = occupied.get(booking.resource) ?? []
    list.push(booking)
    occupied.set(booking.resource, list)
  }
  function getDailyLoad(resource: string) {
    const capacity = new Map<string, number>()
    const used = new Map<string, number>()
    for (const window of windows) {
      if (resource && window.resource !== resource) continue
      capacity.set(window.date, (capacity.get(window.date) ?? 0) + window.end - window.start)
      for (const booking of occupied.get(Number(window.resource)) ?? []) {
        const day = days.get(window.date)!
        const instant = booking.occupiedUntil ?? booking.endTime
        if (booking.startTime >= day.end || instant <= day.start) continue
        const start = booking.startTime <= day.start ? 0 : wallMinute(booking.startTime, clock)
        const end = instant >= day.end ? 1440 : wallMinute(instant, clock)
        const overlap = Math.max(0, Math.min(end, window.end) - Math.max(start, window.start))
        used.set(window.date, (used.get(window.date) ?? 0) + overlap)
      }
    }
    return new Map([...capacity].filter(([, minutes]) => minutes > 0)
      .map(([day, minutes]) => [day, Math.min(100, 100 * (used.get(day) ?? 0) / minutes)]))
  }
  return { bookings, resources, windows, gridStart, gridEnd, getDailyLoad }
}

export function useLiveCalendar({ tenant, language, date, mode, selected, setClock }: {
  tenant?: Tenant; language: TenantLanguage; date: string; mode: 'day' | 'week'; selected: number | null
  setClock: Dispatch<SetStateAction<DemoClock>>
}) {
  const [calendar, setCalendar] = useState<Result<RemoteCalendar>>()
  const [detail, setDetail] = useState<Result<RemoteCustomer | false>>()
  const [revision, setRevision] = useState(0)
  const [refresh, setRefresh] = useState(0)
  const [detailRevision, setDetailRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<{ id: number; message: string }>()
  const mutation = useRef(false)
  const timeZone = tenant?.timeZone
  const endpoint = tenant && `/api/workspace/${encodeURIComponent(tenant.slug)}?lang=${language}`
  const { from, to } = getBoundaries(date)
  const key = `${endpoint}:${from}`
  const detailKey = `${endpoint}:${selected}:${revision}:${detailRevision}`
  const copy = workspaceLiveMessages[language]

  useEffect(() => {
    if (!timeZone) return
    let timer: number
    const refreshClock = () => {
      window.clearTimeout(timer)
      const now = new Date()
      setClock(getWorkspaceClock(timeZone, now))
      timer = window.setTimeout(refreshClock, 60_000 - now.getTime() % 60_000)
    }
    timer = window.setTimeout(refreshClock, 0)
    document.addEventListener('visibilitychange', refreshClock)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refreshClock)
    }
  }, [setClock, timeZone])

  useEffect(() => {
    if (!endpoint) return
    const controller = new AbortController()
    void getWorkspaceData<RemoteCalendar>(endpoint, { action: 'calendar', from, to }, controller.signal)
      .then((data) => { if (!controller.signal.aborted) setCalendar({ key, data }) })
      .catch(() => {
        // A failed background refresh keeps the calendar that is already on screen.
        if (!controller.signal.aborted) setCalendar((current) => current?.key === key && current.data ? current : { key, data: null })
      })
    return () => controller.abort()
  }, [endpoint, from, key, refresh, revision, to])

  useEffect(() => {
    if (!endpoint) return
    const update = () => {
      if (document.visibilityState === 'visible' && !mutation.current) setRefresh((current) => current + 1)
    }
    const timer = window.setInterval(update, refreshInterval)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [endpoint])

  useEffect(() => {
    if (!endpoint || selected === null) return
    const controller = new AbortController()
    void getWorkspaceData<{ booking: RemoteBooking & { customer: RemoteCustomer | null } }>(
      endpoint, { action: 'details', id: String(selected) }, controller.signal,
    ).then(({ booking }) => {
      if (!controller.signal.aborted) setDetail({ key: detailKey, data: booking.customer ?? false })
    }).catch(() => { if (!controller.signal.aborted) setDetail({ key: detailKey, data: null }) })
    return () => controller.abort()
  }, [detailKey, endpoint, selected])

  const status = calendar?.key !== key ? 'loading' : calendar.data ? 'ready' : 'error'
  const data = calendar?.key === key ? calendar.data : null
  const view = useMemo(() => data && scheduleView(data, language, date, mode === 'week'), [data, language, date, mode])
  if (!endpoint || !tenant || !timeZone) return undefined
  const mutationEndpoint = endpoint

  async function save(body: BookingWrite) {
    if (mutation.current) throw new WorkspaceRequestError(409)
    mutation.current = true
    setBusy(true)
    setFailure(undefined)
    try {
      const { booking } = await postWorkspaceData<{ booking: RemoteBooking }>(mutationEndpoint, body)
      setCalendar((current) => {
        if (!current?.data) return current
        const bookings = current.data.bookings.filter(({ id }) => id !== booking.id)
        return { ...current, data: { ...current.data, bookings: [...bookings, booking] } }
      })
      setRevision((current) => current + 1)
      return booking.id
    } catch (error) {
      if (error instanceof WorkspaceRequestError && error.status === 409) setRevision((current) => current + 1)
      throw error
    } finally {
      mutation.current = false
      setBusy(false)
    }
  }

  async function change(id: number, body: (updatedAt: string) => BookingWrite) {
    const booking = data?.bookings.find((item) => item.id === id)
    if (!booking || mutation.current) return
    try {
      await save(body(booking.updatedAt))
    } catch (error) {
      setFailure({ id, message: writeErrorMessage(error, copy) })
    }
  }

  const updateStatus = (id: number, status: 'confirmed' | 'cancelled') =>
    change(id, (updatedAt) => ({ action: 'status', id, status, updatedAt }))
  const setEmployees = (id: number, employees: number[]) =>
    change(id, (updatedAt) => ({ action: 'employees', id, employees, updatedAt }))

  return {
    copy, endpoint, timeZone, status, busy, save, updateStatus, setEmployees,
    bookings: view?.bookings ?? [], resources: view?.resources ?? [], windows: view?.windows ?? [],
    services: data?.services ?? [], employees: data?.employees ?? [], gridStart: view?.gridStart ?? 480, gridEnd: view?.gridEnd ?? 1200,
    getDailyLoad: view?.getDailyLoad ?? (() => new Map<string, number>()),
    retry: () => setRevision((current) => current + 1),
    retryDetails: () => setDetailRevision((current) => current + 1),
    detailStatus: detail?.key !== detailKey ? 'loading' : detail.data === null ? 'error' : 'ready',
    contact: detail?.key === detailKey && detail.data ? detail.data : null,
    writeError: failure?.id === selected ? failure.message : undefined,
  }
}

export type LiveWorkspace = NonNullable<ReturnType<typeof useLiveCalendar>>

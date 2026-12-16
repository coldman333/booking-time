import {
  addMinutes,
  format,
  isSameDay,
  parse,
  startOfDay,
} from 'date-fns'
import type { ScheduleException, WeeklyHour } from '../types'

export interface ScheduleLike {
  weeklyHours?: (Omit<WeeklyHour, 'day'> & { day: WeeklyHour['day'] | `${WeeklyHour['day']}` })[] | null
  slotDuration: number
  bufferBetweenSlots?: number | null
  exceptions?: ScheduleException[] | null
}

export interface SlotRange {
  start: Date
  end: Date
}

const timeToMinutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

const dayOfWeek = (date: Date): number => {
  const js = date.getDay()
  return js === 0 ? 7 : js
}

const getException = (exceptions: ScheduleLike['exceptions'], dayStart: Date) => {
  if (!exceptions) return null
  return exceptions.find((e) => {
    try {
      const d = parse(e.date, 'yyyy-MM-dd', new Date())
      return isSameDay(d, dayStart)
    } catch {
      return false
    }
  }) ?? null
}

export const generateAvailableSlots = (
  schedule: ScheduleLike,
  date: Date,
  taken: SlotRange[] = [],
): SlotRange[] => {
  const dayStart = startOfDay(date)
  const exception = getException(schedule.exceptions, dayStart)
  let windows: { start: number; end: number }[] = []

  if (exception?.type === 'blocked') {
    return []
  }

  if (exception?.type === 'custom-hours' && exception.customHours) {
    windows = [{
      start: timeToMinutes(exception.customHours.startTime),
      end: timeToMinutes(exception.customHours.endTime),
    }]
  } else {
    const dow = dayOfWeek(dayStart)
    windows = (schedule.weeklyHours || [])
      .filter((w) => Number(w.day) === dow)
      .map((w) => ({ start: timeToMinutes(w.startTime), end: timeToMinutes(w.endTime) }))
  }

  if (windows.length === 0) return []

  const slot = schedule.slotDuration
  const buffer = schedule.bufferBetweenSlots ?? 0
  const step = slot + buffer
  if (slot <= 0 || step <= 0) return []
  const slots: SlotRange[] = []

  for (const win of windows) {
    for (let m = win.start; m + slot <= win.end; m += step) {
      const start = addMinutes(dayStart, m)
      const end = addMinutes(start, slot)

      if (start < new Date()) continue

      const conflict = taken.some((t) => start < t.end && end > t.start)
      if (!conflict) slots.push({ start, end })
    }
  }

  return slots
}

export const formatSlotLabel = (date: Date): string => format(date, 'HH:mm')

export function getCivilWorkingWindows(
  schedule: ScheduleLike,
  date: Date,
  clock: ReturnType<typeof import('./civilTime').civilClock>,
) {
  const dateKey = date.toISOString().slice(0, 10)
  const exception = schedule.exceptions?.find((entry) => entry.date.slice(0, 10) === dateKey)
  if (exception?.type === 'blocked') return []
  const windows = exception?.type === 'custom-hours' && exception.customHours
    ? [exception.customHours]
    : (schedule.weeklyHours ?? []).filter(({ day }) => Number(day) === (date.getUTCDay() || 7))
  return windows.flatMap((window) => {
    const opening = timeToMinutes(window.startTime)
    const closing = timeToMinutes(window.endTime)
    if (opening < 0 || closing > 1440 || closing <= opening) return []
    const start = clock.boundary(opening)
    const end = clock.boundary(closing, true)
    return start && end && start < end ? [{ opening, closing, start, end }] : []
  })
}

export function generateServiceSlots(
  schedule: ScheduleLike,
  date: Date,
  clock: ReturnType<typeof import('./civilTime').civilClock>,
  duration: number,
  buffer: number,
  taken: SlotRange[],
  step = schedule.slotDuration,
): SlotRange[] {
  if (!Number.isSafeInteger(step) || step < 1 || !Number.isFinite(duration) || duration <= 0) return []
  const slots = new Map<number, SlotRange>()
  const now = Date.now()
  for (const { opening, closing, end: boundary } of getCivilWorkingWindows(schedule, date, clock)) {
    for (let minute = opening; minute < closing; minute += step) {
      for (const start of clock.resolve(minute)) {
        const end = addMinutes(start, duration)
        const occupiedUntil = addMinutes(end, buffer)
        if (+start < now || occupiedUntil > boundary) continue
        if (!taken.some((slot) => start < slot.end && occupiedUntil > slot.start)) {
          slots.set(+start, { start, end })
        }
      }
    }
  }
  return [...slots.values()].sort((first, second) => +first.start - +second.start)
}

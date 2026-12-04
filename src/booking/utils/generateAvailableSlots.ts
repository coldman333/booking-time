import {
  addMinutes,
  format,
  isSameDay,
  parse,
  startOfDay,
} from 'date-fns'
import type { ScheduleException, WeeklyHour } from '../types'

export interface ScheduleLike {
  weeklyHours?: WeeklyHour[]
  slotDuration: number
  bufferBetweenSlots?: number | null
  exceptions?: ScheduleException[]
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

const getException = (exceptions: ScheduleException[] | undefined, dayStart: Date) => {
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

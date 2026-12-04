import { addDays, addMinutes, isAfter, isBefore, parse, setHours, setMinutes, startOfDay } from 'date-fns'
import type { ScheduleException, WeeklyHour } from '../types'

const timeToMinutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

const minutesToHM = (mins: number): { h: number; m: number } => ({
  h: Math.floor(mins / 60) % 24,
  m: mins % 60,
})

const dayOfWeek = (date: Date): number => {
  const js = date.getDay()
  return js === 0 ? 7 : js
}

export interface ScheduleForExpiry {
  weeklyHours?: WeeklyHour[]
  exceptions?: ScheduleException[]
}

const getException = (exceptions: ScheduleException[] | undefined, day: Date) => {
  if (!exceptions) return null
  const target = formatLocal(day)
  return exceptions.find((e) => e.date === target) ?? null
}

const formatLocal = (date: Date): string => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const getWindowsForDay = (
  schedule: ScheduleForExpiry,
  day: Date,
): { start: Date; end: Date }[] => {
  const exception = getException(schedule.exceptions, day)
  if (exception?.type === 'blocked') return []
  if (exception?.type === 'custom-hours' && exception.customHours) {
    const sMins = timeToMinutes(exception.customHours.startTime)
    const eMins = timeToMinutes(exception.customHours.endTime)
    const s = setMinutes(setHours(day, minutesToHM(sMins).h), minutesToHM(sMins).m)
    const e = setMinutes(setHours(day, minutesToHM(eMins).h), minutesToHM(eMins).m)
    return [{ start: s, end: e }]
  }
  const dow = dayOfWeek(day)
  return (schedule.weeklyHours || [])
    .filter((w) => Number(w.day) === dow)
    .map((w) => {
      const sMins = timeToMinutes(w.startTime)
      const eMins = timeToMinutes(w.endTime)
      const s = setMinutes(setHours(day, minutesToHM(sMins).h), minutesToHM(sMins).m)
      const e = setMinutes(setHours(day, minutesToHM(eMins).h), minutesToHM(eMins).m)
      return { start: s, end: e }
    })
}

export const calculateExpiresAt = (
  createdAt: Date,
  hours: number,
  schedule: ScheduleForExpiry,
  respectBusinessHours: boolean,
): Date => {
  if (!respectBusinessHours) {
    return addMinutes(createdAt, Math.round(hours * 60))
  }

  const totalMs = hours * 60 * 60 * 1000
  let cursor = new Date(createdAt)
  let remainingMs = totalMs
  const SAFETY_LIMIT_DAYS = 365
  const safety = addDays(cursor, SAFETY_LIMIT_DAYS)

  while (remainingMs > 0) {
    if (isAfter(cursor, safety)) break
    const day = startOfDay(cursor)
    const windows = getWindowsForDay(schedule, day)
    for (const win of windows) {
      const segmentStart = isBefore(win.start, cursor) ? cursor : win.start
      const segmentEnd = win.end
      if (isAfter(segmentStart, segmentEnd)) continue
      const segmentMs = segmentEnd.getTime() - segmentStart.getTime()
      if (segmentMs >= remainingMs) {
        return new Date(segmentStart.getTime() + remainingMs)
      }
      remainingMs -= segmentMs
    }
    cursor = addDays(startOfDay(cursor), 1)
  }

  return new Date(createdAt.getTime() + totalMs)
}

export const _internal = { timeToMinutes, minutesToHM, formatLocal, parse }

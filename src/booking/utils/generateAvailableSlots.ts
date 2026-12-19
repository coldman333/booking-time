import { addMinutes } from 'date-fns'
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

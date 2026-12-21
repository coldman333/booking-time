import { addDays, format, startOfWeek } from 'date-fns'
import { civilDate } from '../utils/civilTime'

export const opening = 8 * 60
export const closing = 20 * 60
export const breakStart = 13 * 60
export const breakEnd = 14 * 60
export const step = 30
const timeZone = 'Europe/Kyiv'
const clockFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export type DemoCalendarData = {
  resources: { id: string; name: string }[]
  services: { id: string; name: string; duration: number; price: number; resourceIDs: string[] }[]
  currency: string
}

export const customers = [
  'Ірина Мельник', 'Андрій Кравчук', 'Софія Коваленко', 'Вікторія Дячук',
  'Наталія Бондар', 'Сергій Попович', 'Михайло Руденко', 'Олена Шевчук',
].map((name, index) => ({
  name,
  email: `client${index + 1}@example.com`,
  phone: `000-000-00-0${index + 1}`,
}))

export type Status = 'pending' | 'confirmed' | 'cancelled'

export type DemoBooking = {
  id: number
  date: string
  resource: string
  service: string
  customer: string
  start: number
  end: number
  status: Status
  note?: string
}

export type Position = Pick<DemoBooking, 'date' | 'resource' | 'start'>
export type DemoClock = { today: string; nowMinute: number }

export function getDemoClock(now = new Date()): DemoClock {
  const [hour, minute] = clockFormatter.format(now).split(':').map(Number)
  return { today: civilDate(now, timeZone), nowMinute: hour * 60 + minute }
}

export function isPastSlot(date: string, start: number, { today, nowMinute }: DemoClock) {
  return date < today || (date === today && start <= nowMinute)
}

export function moveDay(date: string, days: number) {
  return format(addDays(new Date(`${date}T12:00:00`), days), 'yyyy-MM-dd')
}

export function getWeek(date: string) {
  const monday = format(startOfWeek(new Date(`${date}T12:00:00`), { weekStartsOn: 1 }), 'yyyy-MM-dd')
  return Array.from({ length: 7 }, (_, index) => moveDay(monday, index))
}

export function dateLabel(date: string, options: Intl.DateTimeFormatOptions, locale: string) {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
}

export function timeLabel(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export function initialBookings(today: string, { resources, services }: DemoCalendarData): DemoBooking[] {
  if (!resources.length) return []

  const sampleBooking = (id: number, date: string, resource: string, start: number): DemoBooking => {
    const service = services.find((item) => item.duration <= 60 && item.resourceIDs.includes(resource))
    return {
      id,
      date,
      resource,
      service: service?.id ?? '',
      customer: customers[(id - 1) % customers.length].name,
      start,
      end: start + (service?.duration ?? step),
      status: 'confirmed',
    }
  }
  const starts = [540, 600, 660, 720, 840, 900, 960, 1020]
  const day = starts.map((start, index) => ({
    ...sampleBooking(index + 1, today, resources[index % resources.length].id, start),
    status: index % 2 ? 'pending' as const : 'confirmed' as const,
  }))
  const tomorrow = moveDay(today, 1)
  const fullDay = tomorrow.startsWith(today.slice(0, 7)) ? tomorrow : moveDay(today, -1)
  const otherDays = getWeek(today).filter((date) => date !== today && date !== fullDay)
  const fullDayStarts = Array.from({ length: (closing - opening) / 60 }, (_, index) => opening + index * 60)
    .filter((start) => start < breakStart || start >= breakEnd)
  const fullDayBookings = resources.flatMap(({ id: resource }, resourceIndex) =>
    fullDayStarts.map((start, slotIndex) =>
      sampleBooking(100 + resourceIndex * fullDayStarts.length + slotIndex, fullDay, resource, start),
    ),
  )

  return [
    ...day,
    ...otherDays.flatMap((date, index) =>
      day.filter(({ id }) => (id + index) % 3 !== 0).map((booking) => ({
        ...booking, id: (index + 1) * 10 + booking.id, date,
      })),
    ),
    ...fullDayBookings,
  ]
}

export function getDailyLoad(bookings: DemoBooking[], resource: string, resourceCount: number) {
  const capacity = (breakStart - opening + closing - breakEnd) * (resource ? 1 : resourceCount)
  const minutesByDay = new Map<string, number>()
  if (!capacity) return minutesByDay

  for (const booking of bookings) {
    if (booking.status === 'cancelled' || (resource && booking.resource !== resource)) continue
    const morning = Math.max(0, Math.min(booking.end, breakStart) - Math.max(booking.start, opening))
    const afternoon = Math.max(0, Math.min(booking.end, closing) - Math.max(booking.start, breakEnd))
    minutesByDay.set(booking.date, (minutesByDay.get(booking.date) ?? 0) + morning + afternoon)
  }

  return new Map([...minutesByDay].map(([date, minutes]) => [date, Math.min(100, minutes / capacity * 100)]))
}

export function isAvailable(position: Position, duration: number, bookings: DemoBooking[], clock: DemoClock, except?: number) {
  const { date, resource, start } = position
  const end = start + duration
  return !isPastSlot(date, start, clock) &&
    start >= opening && end <= closing && (end <= breakStart || start >= breakEnd) &&
    !bookings.some((booking) =>
      booking.id !== except && booking.status !== 'cancelled' && booking.date === date &&
      booking.resource === resource && start < booking.end && end > booking.start,
    )
}

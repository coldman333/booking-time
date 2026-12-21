import { describe, expect, it } from 'vitest'

import { calculateExpiresAt } from '@/booking/utils/calculateExpiresAt'
import type { ScheduleForExpiry } from '@/booking/utils/calculateExpiresAt'

const weekdaySchedule: ScheduleForExpiry = {
  weeklyHours: [
    { day: 1, startTime: '09:00', endTime: '18:00' },
    { day: 2, startTime: '09:00', endTime: '18:00' },
    { day: 3, startTime: '09:00', endTime: '18:00' },
    { day: 4, startTime: '09:00', endTime: '18:00' },
    { day: 5, startTime: '09:00', endTime: '18:00' },
  ],
  exceptions: [],
}

describe('calculateExpiresAt', () => {
  it('returns createdAt + hours when respectBusinessHours=false', () => {
    const created = new Date()
    created.setHours(23, 0, 0, 0)
    const out = calculateExpiresAt(created, 4, weekdaySchedule, false)
    expect(out.getTime() - created.getTime()).toBe(4 * 60 * 60 * 1000)
  })

  it('walks forward to Monday morning when created Friday 23:00', () => {
    const friday = new Date(2026, 6, 10, 23, 0, 0)
    const out = calculateExpiresAt(friday, 4, weekdaySchedule, true)
    expect(out.getTime()).toBe(new Date(2026, 6, 13, 13, 0, 0).getTime())
  })

  it('skips blocked exception day', () => {
    const schedule: ScheduleForExpiry = {
      weeklyHours: [
        { day: 1, startTime: '09:00', endTime: '18:00' },
        { day: 2, startTime: '09:00', endTime: '18:00' },
      ],
      exceptions: [{ date: '2026-07-14', type: 'blocked' }],
    }
    const mon = new Date(2026, 6, 13, 17, 0, 0)
    const out = calculateExpiresAt(mon, 4, schedule, true)
    expect(out.getTime()).toBe(new Date(2026, 6, 20, 12, 0, 0).getTime())
  })

  it('uses custom-hours exception on the day', () => {
    const schedule: ScheduleForExpiry = {
      weeklyHours: [{ day: 1, startTime: '09:00', endTime: '18:00' }],
      exceptions: [
        {
          date: '2026-07-13',
          type: 'custom-hours',
          customHours: { startTime: '10:00', endTime: '14:00' },
        },
      ],
    }
    const created = new Date(2026, 6, 13, 9, 0, 0)
    const out = calculateExpiresAt(created, 3, schedule, true)
    expect(out.getTime()).toBe(new Date(2026, 6, 13, 13, 0, 0).getTime())
  })

  it('handles start at end of business day', () => {
    const created = new Date(2026, 6, 13, 18, 0, 0)
    const out = calculateExpiresAt(created, 2, weekdaySchedule, true)
    expect(out.getTime()).toBe(new Date(2026, 6, 14, 11, 0, 0).getTime())
  })

  it('returns within same day when hours fit', () => {
    const created = new Date(2026, 6, 13, 9, 0, 0)
    const out = calculateExpiresAt(created, 3, weekdaySchedule, true)
    expect(out.getTime()).toBe(new Date(2026, 6, 13, 12, 0, 0).getTime())
  })

  it('falls back to createdAt + hours when no schedule windows', () => {
    const created = new Date(2026, 6, 13, 8, 0, 0)
    const empty: ScheduleForExpiry = { weeklyHours: [], exceptions: [] }
    const out = calculateExpiresAt(created, 2, empty, true)
    expect(out.getTime() - created.getTime()).toBe(2 * 60 * 60 * 1000)
  })

  it('accumulates across multiple business days', () => {
    const created = new Date(2026, 6, 13, 9, 0, 0)
    const out = calculateExpiresAt(created, 30, weekdaySchedule, true)
    const endMon = new Date(2026, 6, 16, 18, 0, 0)
    const endTue = new Date(2026, 6, 17, 12, 0, 0)
    const expectedMs = endMon.getTime() + (endTue.getTime() - endTue.getTime()) - endMon.getTime() + 3 * 60 * 60 * 1000
    expect(out.getTime()).toBe(new Date(2026, 6, 16, 12, 0, 0).getTime())
  })
})

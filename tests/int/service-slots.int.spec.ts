import { describe, expect, it } from 'vitest'
import { civilClock, parseCivilDate } from '@/booking/utils/civilTime'
import { generateServiceSlots, type ScheduleLike } from '@/booking/utils/generateAvailableSlots'

const zone = 'America/New_York'
const schedule: ScheduleLike = {
  slotDuration: 30,
  weeklyHours: [{ day: 7, startTime: '01:00', endTime: '04:00' }],
}

describe('service slots across daylight-saving transitions', () => {
  it('skips nonexistent local times in spring and books real elapsed minutes', () => {
    const date = parseCivilDate('2030-03-10')!
    const slots = generateServiceSlots(schedule, date, civilClock(date, zone), 30, 0, [])
    expect(slots.map(({ start }) => start.toISOString())).toEqual([
      '2030-03-10T06:00:00.000Z',
      '2030-03-10T06:30:00.000Z',
      '2030-03-10T07:00:00.000Z',
      '2030-03-10T07:30:00.000Z',
    ])
    expect(slots[1].end.toISOString()).toBe('2030-03-10T07:00:00.000Z')
  })

  it('treats repeated local times as separate moments in autumn', () => {
    const date = parseCivilDate('2030-11-03')!
    const slots = generateServiceSlots(schedule, date, civilClock(date, zone), 30, 0, [])
    expect(slots.slice(0, 4).map(({ start }) => start.toISOString())).toEqual([
      '2030-11-03T05:00:00.000Z',
      '2030-11-03T05:30:00.000Z',
      '2030-11-03T06:00:00.000Z',
      '2030-11-03T06:30:00.000Z',
    ])
  })
})

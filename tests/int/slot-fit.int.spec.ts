import { describe, expect, it } from 'vitest'
import { slotFit } from '@/booking/utils/slotFit'

describe('slotFit', () => {
  it('accepts a whole number of slots', () => {
    expect(slotFit(60, 30)).toEqual({ slots: 2, idle: 0, suggestions: [] })
    expect(slotFit(45, 15)).toEqual({ slots: 3, idle: 0, suggestions: [] })
  })

  it('reports idle time and the nearest durations that fit', () => {
    expect(slotFit(45, 30)).toEqual({ slots: 2, idle: 15, suggestions: [30, 60] })
    expect(slotFit(20, 30)).toEqual({ slots: 1, idle: 10, suggestions: [30] })
  })

  it('ignores incomplete values', () => {
    expect(slotFit(0, 30)).toBeNull()
    expect(slotFit(30, 0)).toBeNull()
  })
})

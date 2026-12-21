export interface SlotFit {
  /** Slots in a row that one visit takes. */
  slots: number
  /** Minutes left unused in the last slot; 0 when the duration is a whole number of slots. */
  idle: number
  /** The nearest durations that fill whole slots. */
  suggestions: number[]
}

/** A service should last a whole number of slots, or the schedule gets idle time. */
export function slotFit(duration: number, slotDuration: number): SlotFit | null {
  if (!(duration > 0) || !(slotDuration > 0)) return null
  const slots = Math.ceil(duration / slotDuration)
  const longer = slots * slotDuration
  return {
    slots,
    idle: longer - duration,
    suggestions: longer === duration ? [] : [longer - slotDuration, longer].filter((minutes) => minutes > 0),
  }
}

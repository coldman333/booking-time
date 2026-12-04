import type { BookingSettingsShape, PendingExpirationConfig } from '../types'

export const defaultPendingExpiration: PendingExpirationConfig = {
  enabled: true,
  hours: 4,
  respectBusinessHours: true,
}

export const defaultBookingSettings: BookingSettingsShape = {
  tier: 'free',
  maxResources: 1,
  pendingExpiration: defaultPendingExpiration,
}

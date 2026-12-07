import type { PendingExpirationConfig } from '../types'

export const defaultPendingExpiration: PendingExpirationConfig = {
  enabled: true,
  hours: 4,
  respectBusinessHours: true,
}

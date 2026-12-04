export type BookingTier = 'free' | 'pro' | 'enterprise'
export type BookingStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'expired'
export type CreatedBy = 'customer' | 'admin'
export type WeekDay = 1 | 2 | 3 | 4 | 5 | 6 | 7
export type ExceptionType = 'blocked' | 'custom-hours'

export interface WeeklyHour {
  day: WeekDay
  startTime: string
  endTime: string
}

export interface CustomHours {
  startTime: string
  endTime: string
}

export interface ScheduleException {
  date: string
  type: ExceptionType
  customHours?: CustomHours
}

export interface PendingExpirationConfig {
  enabled: boolean
  hours: number
  respectBusinessHours: boolean
}

export interface BookingSettingsShape {
  tier: BookingTier
  maxResources: number
  pendingExpiration: PendingExpirationConfig
}

export const TIER_MAX_RESOURCES: Record<BookingTier, number> = {
  free: 1,
  pro: 5,
  enterprise: 100,
}

export const TIER_LABELS: Record<BookingTier, string> = {
  free: 'Free',
  pro: 'Pro',
  enterprise: 'Enterprise',
}

export const BOOKING_COLLECTION_SLUG = 'bookings' as const
export const RESOURCE_COLLECTION_SLUG = 'resources' as const
export const SCHEDULE_COLLECTION_SLUG = 'schedules' as const
export const CUSTOMER_COLLECTION_SLUG = 'customers' as const
export const ACCESS_CODE_COLLECTION_SLUG = 'access-codes' as const
export const BOOKING_SETTINGS_GLOBAL_SLUG = 'booking-settings' as const

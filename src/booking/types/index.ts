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

export const BOOKING_COLLECTION_SLUG = 'bookings' as const
export const RESOURCE_COLLECTION_SLUG = 'resources' as const
export const EMPLOYEE_COLLECTION_SLUG = 'employees' as const
export const EMPLOYEE_PHOTO_COLLECTION_SLUG = 'employee-photos' as const
export const SCHEDULE_COLLECTION_SLUG = 'schedules' as const
export const CUSTOMER_COLLECTION_SLUG = 'customers' as const
export const ACCESS_CODE_COLLECTION_SLUG = 'access-codes' as const
export const BOOKING_SETTINGS_COLLECTION_SLUG = 'booking-settings' as const

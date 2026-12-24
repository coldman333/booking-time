import type { TenantRole } from '@/access/tenantAccess'
import type { Booking, Service } from '@/payload-types'

export type LocalText = { uk: string; en: string }
export type WorkingHours = { day: number; startTime: string; endTime: string }

export type ServicesData = {
  currency: string
  site: 'ready' | 'draft' | 'none'
  zones: { id: number; name: string; active: boolean; slotDuration: number | null }[]
  services: {
    id: number
    level: Service['level']
    parent: number | null
    name: LocalText
    description: LocalText
    /** Minor currency units. */
    price: number | null
    durationMinutes: number | null
    active: boolean
    bookable: boolean
    /** Shown in the published catalog of the site. */
    placed: boolean
    zones: number[]
  }[]
}
export type ManagedService = ServicesData['services'][number]

export type ResourcesData = {
  /** Active resources allowed by the plan. Employees are not limited. */
  limit: number
  services: {
    id: number; name: LocalText; group: LocalText; durationMinutes: number | null
    active: boolean; bookable: boolean; zones: number[]
  }[]
  zones: {
    id: number
    name: string
    description: string
    active: boolean
    schedule: { slotDuration: number; gap: number; weeklyHours: WorkingHours[]; daysOff: string[] } | null
  }[]
}
export type ManagedZone = ResourcesData['zones'][number]

export type StaffData = {
  resources: { id: number; name: string; active: boolean }[]
  employees: {
    id: number; name: string; position: string; phone: string; email: string; active: boolean; resources: number[]
    photo: number | null
    /** The role of the workspace sign-in with the same email, if there is one. */
    access: TenantRole | null
  }[]
  /** People who can sign in and have no card yet. */
  logins: { name: string; email: string; access: TenantRole }[]
}
export type ManagedEmployee = StaffData['employees'][number]

export type EmployeeBooking = {
  id: number; startTime: string; service: string | null; price: number | null; currency: string | null
  customer: string | null; zone: string | null; status: Booking['status']
}

export type EmployeeDetails = {
  employee: ManagedEmployee
  resources: StaffData['resources']
  /** Confirmed bookings that are over. */
  done: { total: number; page: number; pages: number; bookings: EmployeeBooking[] }
  upcoming: EmployeeBooking[]
  /** Finished bookings at this person's resources that nobody is assigned to. */
  unassigned: EmployeeBooking[]
}

export type CustomersData = {
  total: number
  page: number
  pages: number
  customers: {
    id: number; name: string; email: string; phone: string
    /** Sent to administrators only. */
    notes?: string
    visits: number; lastVisit: string | null; nextVisit: string | null
  }[]
}
export type ManagedCustomer = CustomersData['customers'][number]

export type CustomerDetails = {
  bookings: { id: number; startTime: string; status: Booking['status']; service: string | null; zone: string | null }[]
}

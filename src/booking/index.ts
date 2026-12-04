import type { Config, Plugin } from 'payload'
import { deepMergeSimple } from 'payload/shared'

import { Resources } from './collections/Resources'
import { Schedules } from './collections/Schedules'
import { Bookings } from './collections/Bookings'
import { Customers } from './collections/Customers'
import { AccessCodes } from './collections/AccessCodes'
import { BookingSettings } from './globals/BookingSettings'
import { availableSlotsEndpoint } from './endpoints/availableSlots'
import { createBookingEndpoint } from './endpoints/createBooking'
import { requestAccessEndpoint } from './endpoints/requestAccess'
import { verifyAccessEndpoint } from './endpoints/verifyAccess'
import { myBookingsEndpoint } from './endpoints/myBookings'
import { logoutEndpoint } from './endpoints/logout'
import { afterBookingStatusChange } from './hooks/afterBookingStatusChange'
import { expirePendingBookingsTask } from './jobs/expirePendingBookings'

export interface BookingPluginConfig {
  disabled?: boolean
  collections?: {
    resources?: string
    schedules?: string
    bookings?: string
    customers?: string
    accessCodes?: string
  }
  globals?: {
    bookingSettings?: string
  }
}

const buildPlugin =
  (options: BookingPluginConfig = {}): Plugin =>
  (config: Config): Config => {
    const incomingCollections = config.collections ?? []
    const incomingEndpoints = config.endpoints ?? []
    const incomingJobs = config.jobs ?? { tasks: [] }
    const incomingAdmin = config.admin ?? {}
    const incomingComponents = incomingAdmin.components ?? {}

    const incomingOnInit = config.onInit

    if (!options.disabled) {
      const bookingsCollection = {
        ...Bookings,
        hooks: {
          ...Bookings.hooks,
          afterChange: [
            ...(Bookings.hooks?.afterChange ?? []),
            afterBookingStatusChange,
          ],
        },
      }

      config.collections = [
        ...incomingCollections,
        Resources,
        Schedules,
        bookingsCollection as typeof Bookings,
        Customers,
        AccessCodes,
      ]

      config.endpoints = [
        ...incomingEndpoints,
        availableSlotsEndpoint,
        createBookingEndpoint,
        requestAccessEndpoint,
        verifyAccessEndpoint,
        myBookingsEndpoint,
        logoutEndpoint,
      ]

      config.jobs = {
        ...incomingJobs,
        tasks: [...(incomingJobs.tasks ?? []), expirePendingBookingsTask],
      }

      config.globals = [...(config.globals ?? []), BookingSettings]

      config.admin = {
        ...incomingAdmin,
        components: {
          ...incomingComponents,
          beforeDashboard: [
            ...(incomingComponents.beforeDashboard ?? []),
            '/booking/admin/components/index#GearNavLink',
          ],
          views: {
            ...(incomingComponents.views ?? {}),
            freeSlots: {
              Component: '/booking/admin/components/index#FreeSlotsView',
              path: '/free-slots',
              meta: { title: 'Free Slots' },
            },
            bookingSettings: {
              path: '/booking-settings',
              meta: { title: 'Booking Settings' },
            },
          },
        },
      } as unknown as Config['admin']
    } else {
      config.collections = incomingCollections
      config.endpoints = incomingEndpoints
      config.jobs = incomingJobs
      config.globals = config.globals ?? []
      config.admin = incomingAdmin
    }

    config.onInit = async (payload) => {
      if (incomingOnInit) await incomingOnInit(payload)
      payload.logger.info('Booking plugin initialised')
    }

    return config
  }

export const bookingPlugin = buildPlugin

export { Resources, Schedules, Bookings, Customers, AccessCodes, BookingSettings }

export const _merge = deepMergeSimple

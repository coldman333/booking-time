import type { CollectionConfig } from 'payload'

import { enforceTenant, tenantAccess } from '@/access/tenantAccess'
import { BOOKING_SETTINGS_COLLECTION_SLUG } from '../types'
import { defaultPendingExpiration } from '../utils/defaults'

export const BookingSettings: CollectionConfig = {
  slug: BOOKING_SETTINGS_COLLECTION_SLUG,
  admin: { group: 'Booking' },
  access: {
    read: tenantAccess(),
    create: () => false,
    update: tenantAccess('tenant-admin'),
    delete: () => false,
  },
  hooks: { beforeChange: [enforceTenant('tenant-admin')] },
  fields: [
    {
      name: 'pendingExpiration',
      type: 'group',
      label: 'Pending expiration',
      fields: [
        {
          name: 'enabled',
          type: 'checkbox',
          defaultValue: defaultPendingExpiration.enabled,
        },
        {
          name: 'hours',
          type: 'number',
          min: 0,
          defaultValue: defaultPendingExpiration.hours,
          admin: { description: 'Hours of business time before pending booking expires' },
        },
        {
          name: 'respectBusinessHours',
          type: 'checkbox',
          defaultValue: defaultPendingExpiration.respectBusinessHours,
        },
      ],
    },
    {
      name: 'notifications',
      type: 'group',
      fields: [{ name: 'enabled', type: 'checkbox', defaultValue: true }],
    },
  ],
}

import type { GlobalConfig, FieldAccess } from 'payload'
import { defaultBookingSettings } from '../utils/defaults'
import { BOOKING_SETTINGS_GLOBAL_SLUG, type BookingTier } from '../types'

const isSuperAdmin = ({ req }: { req: { user?: unknown } }): boolean => {
  const u = req.user as { roles?: string[] } | undefined
  return Boolean(u?.roles?.includes('super-admin'))
}

const tierField: FieldAccess = ({ req }) => {
  if (isSuperAdmin({ req })) return true
  return { read: true, create: false, update: false } as unknown as boolean
}

const maxResourcesField: FieldAccess = ({ req }) => {
  if (isSuperAdmin({ req })) return true
  return false
}

export const BookingSettings: GlobalConfig = {
  slug: BOOKING_SETTINGS_GLOBAL_SLUG,
  admin: { group: 'Booking' },
  access: {
    read: () => true,
    update: ({ req }) => Boolean(req.user),
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'tier',
          type: 'select',
          required: true,
          defaultValue: defaultBookingSettings.tier,
          options: [
            { label: 'Free', value: 'free' },
            { label: 'Pro', value: 'pro' },
            { label: 'Enterprise', value: 'enterprise' },
          ],
          access: { update: tierField },
          admin: { width: 'half' },
        },
        {
          name: 'maxResources',
          type: 'number',
          required: true,
          defaultValue: defaultBookingSettings.maxResources,
          access: { update: maxResourcesField, read: () => true },
          admin: { width: 'half', description: 'Editable by super-admin only' },
        },
      ],
    },
    {
      name: 'pendingExpiration',
      type: 'group',
      label: 'Pending expiration',
      fields: [
        {
          name: 'enabled',
          type: 'checkbox',
          defaultValue: defaultBookingSettings.pendingExpiration.enabled,
        },
        {
          name: 'hours',
          type: 'number',
          defaultValue: defaultBookingSettings.pendingExpiration.hours,
          admin: { description: 'Hours of business time before pending booking expires' },
        },
        {
          name: 'respectBusinessHours',
          type: 'checkbox',
          defaultValue: defaultBookingSettings.pendingExpiration.respectBusinessHours,
        },
      ],
    },
  ],
}

export type { BookingTier }

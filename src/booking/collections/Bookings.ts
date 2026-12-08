import type { CollectionConfig } from 'payload'

import { enforceTenant, tenantAccess, tenantCreate } from '@/access/tenantAccess'

import { BOOKING_COLLECTION_SLUG, type BookingStatus, type CreatedBy } from '../types'

const statusOptions: { label: string; value: BookingStatus }[] = [
  { label: 'Pending', value: 'pending' },
  { label: 'Confirmed', value: 'confirmed' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'Cancelled', value: 'cancelled' },
  { label: 'Expired', value: 'expired' },
]

const statusColor: Record<BookingStatus, string> = {
  pending: '#facc15',
  confirmed: '#22c55e',
  rejected: '#ef4444',
  cancelled: '#9ca3af',
  expired: '#6b7280',
}

export const Bookings: CollectionConfig = {
  slug: BOOKING_COLLECTION_SLUG,
  defaultSort: '-startTime',
  admin: {
    useAsTitle: 'startTime',
    defaultColumns: ['resource', 'customer', 'startTime', 'endTime', 'status', 'createdBy'],
    group: 'Booking',
  },
  access: {
    read: tenantAccess(),
    create: tenantCreate(),
    update: tenantAccess(),
    delete: tenantAccess('tenant-admin'),
  },
  fields: [
    {
      name: 'resource',
      type: 'relationship',
      relationTo: 'resources',
      required: true,
      index: true,
    },
    {
      name: 'customer',
      type: 'relationship',
      relationTo: 'customers',
      required: true,
    },
    {
      type: 'row',
      fields: [
        { name: 'startTime', type: 'date', required: true, index: true, admin: { width: 'half' } },
        { name: 'endTime', type: 'date', required: true, admin: { width: 'half' } },
      ],
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      options: statusOptions,
      admin: {
        components: {
          Cell: '/booking/admin/components/StatusCell#StatusCell',
        },
      },
    },
    {
      name: 'createdBy',
      type: 'select',
      required: true,
      defaultValue: 'customer',
      options: [
        { label: 'Customer', value: 'customer' },
        { label: 'Admin', value: 'admin' },
      ],
      admin: { readOnly: true, description: 'Server-set. Do not trust client input.' },
    },
    {
      name: 'expiresAt',
      type: 'date',
      admin: { description: 'Auto-set for customer-created pending bookings' },
    },
  ],
  hooks: {
    beforeChange: [
      enforceTenant(undefined, ['resource', 'customer']),
      ({ data, operation, originalDoc, req }) => {
        if (operation === 'create') {
          data.createdBy = req.user ? 'admin' : 'customer'
          data.status = req.user ? 'confirmed' : 'pending'
        } else {
          data.createdBy = originalDoc.createdBy
        }
        if (data.createdBy === 'admin') data.expiresAt = null
        return data
      },
    ],
  },
  indexes: [
    {
      fields: ['resource', 'startTime'],
      unique: true,
    },
  ],
  timestamps: true,
}

export { statusColor }
export type { CreatedBy, BookingStatus }

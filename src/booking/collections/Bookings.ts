import { APIError, type CollectionConfig } from 'payload'
import { addMinutes } from 'date-fns'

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
      name: 'serviceSnapshot',
      type: 'group',
      admin: { readOnly: true },
      fields: [
        { name: 'serviceId', type: 'number' },
        { name: 'name', type: 'text' },
        { name: 'price', type: 'number' },
        { name: 'currency', type: 'text' },
        { name: 'durationMinutes', type: 'number' },
        { name: 'bufferMinutes', type: 'number' },
      ],
    },
    { name: 'occupiedUntil', type: 'date', admin: { hidden: true } },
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
      name: 'language',
      type: 'select',
      options: [{ label: 'Українська', value: 'uk' }, { label: 'English', value: 'en' }],
      admin: { readOnly: true, description: 'The language the booking was made in. Reminders use it.' },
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
        const snapshot = operation === 'create' ? req.context.bookingServiceSnapshot : originalDoc.serviceSnapshot
        data.serviceSnapshot = snapshot ?? {}
        const start = new Date(data.startTime ?? originalDoc?.startTime)
        const end = snapshot?.durationMinutes
          ? addMinutes(start, snapshot.durationMinutes)
          : new Date(data.endTime ?? originalDoc?.endTime)
        if (!Number.isFinite(+start) || !Number.isFinite(+end) || end <= start) {
          throw new APIError('Booking end must be after its start.', 400, undefined, true)
        }
        data.endTime = end.toISOString()
        data.occupiedUntil = addMinutes(end, snapshot?.bufferMinutes ?? 0).toISOString()
        if (data.createdBy === 'admin') data.expiresAt = null
        return data
      },
    ],
  },
  indexes: [
    {
      fields: ['resource', 'startTime'],

    },
  ],
  timestamps: true,
}

export { statusColor }
export type { CreatedBy, BookingStatus }

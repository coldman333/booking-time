import type { CollectionConfig } from 'payload'

import { enforceTenant, tenantAccess, tenantCreate } from '@/access/tenantAccess'

import { SCHEDULE_COLLECTION_SLUG, type WeekDay } from '../types'

const weekDays: { label: string; value: string }[] = [
  { label: 'Monday', value: '1' },
  { label: 'Tuesday', value: '2' },
  { label: 'Wednesday', value: '3' },
  { label: 'Thursday', value: '4' },
  { label: 'Friday', value: '5' },
  { label: 'Saturday', value: '6' },
  { label: 'Sunday', value: '7' },
]

export const Schedules: CollectionConfig = {
  slug: SCHEDULE_COLLECTION_SLUG,
  admin: {
    useAsTitle: 'resource',
    defaultColumns: ['resource', 'slotDuration'],
    group: 'Booking',
  },
  access: {
    read: tenantAccess(),
    create: tenantCreate('tenant-admin'),
    update: tenantAccess('tenant-admin'),
    delete: tenantAccess('tenant-admin'),
  },
  hooks: { beforeChange: [enforceTenant('tenant-admin', ['resource'])] },
  fields: [
    {
      name: 'resource',
      type: 'relationship',
      relationTo: 'resources',
      required: true,
      unique: true,
    },
    {
      name: 'weeklyHours',
      type: 'array',
      fields: [
        {
          name: 'day',
          type: 'select',
          required: true,
          options: weekDays,
        },
        { name: 'startTime', type: 'text', required: true, admin: { description: 'HH:mm' } },
        { name: 'endTime', type: 'text', required: true, admin: { description: 'HH:mm' } },
      ],
    },
    {
      name: 'slotDuration',
      type: 'number',
      required: true,
      defaultValue: 30,
      admin: {
        description: 'Slot length in minutes. Services of this zone must last a whole number of slots.',
        components: { afterInput: ['/booking/admin/components/ScheduleFit#ScheduleFit'] },
      },
    },
    {
      name: 'bufferBetweenSlots',
      type: 'number',
      min: 0,
      admin: { description: 'Gap after every visit, in minutes. Start times repeat every slot length + gap.' },
    },
    {
      name: 'exceptions',
      type: 'array',
      fields: [
        {
          name: 'date',
          type: 'date',
          required: true,
          admin: { description: 'YYYY-MM-DD' },
        },
        {
          name: 'type',
          type: 'select',
          required: true,
          defaultValue: 'blocked',
          options: [
            { label: 'Blocked', value: 'blocked' },
            { label: 'Custom hours', value: 'custom-hours' },
          ],
        },
        {
          name: 'customHours',
          type: 'group',
          admin: { condition: (_, siblingData) => siblingData?.type === 'custom-hours' },
          fields: [
            { name: 'startTime', type: 'text', required: true, admin: { description: 'HH:mm' } },
            { name: 'endTime', type: 'text', required: true, admin: { description: 'HH:mm' } },
          ],
        },
      ],
    },
  ],
  timestamps: true,
}

export type { WeekDay }

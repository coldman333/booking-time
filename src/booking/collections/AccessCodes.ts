import type { CollectionConfig } from 'payload'

import { enforceTenant } from '@/access/tenantAccess'

import { ACCESS_CODE_COLLECTION_SLUG } from '../types'

export const AccessCodes: CollectionConfig = {
  slug: ACCESS_CODE_COLLECTION_SLUG,
  admin: {
    hidden: true,
    defaultColumns: ['email', 'expiresAt', 'used'],
    group: 'Booking',
  },
  access: {
    read: () => false,
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  hooks: { beforeChange: [enforceTenant()] },
  fields: [
    { name: 'email', type: 'email', required: true, index: true },
    { name: 'codeHash', type: 'text', required: true },
    { name: 'expiresAt', type: 'date', required: true },
    { name: 'used', type: 'checkbox', defaultValue: false },
  ],
  timestamps: true,
}

import type { CollectionConfig } from 'payload'

import { ACCESS_CODE_COLLECTION_SLUG } from '../types'

export const AccessCodes: CollectionConfig = {
  slug: ACCESS_CODE_COLLECTION_SLUG,
  admin: {
    hidden: ({ user }) => !user,
    defaultColumns: ['email', 'expiresAt', 'used'],
    group: 'Booking',
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    create: () => false,
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  fields: [
    { name: 'email', type: 'email', required: true, index: true },
    { name: 'codeHash', type: 'text', required: true },
    { name: 'expiresAt', type: 'date', required: true },
    { name: 'used', type: 'checkbox', defaultValue: false },
  ],
  timestamps: true,
}

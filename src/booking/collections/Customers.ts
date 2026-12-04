import type { CollectionConfig } from 'payload'

import { CUSTOMER_COLLECTION_SLUG } from '../types'

export const Customers: CollectionConfig = {
  slug: CUSTOMER_COLLECTION_SLUG,
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'phone'],
    group: 'Booking',
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    create: () => true,
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  fields: [
    { name: 'email', type: 'email', required: true, unique: true, index: true },
    { name: 'name', type: 'text' },
    { name: 'phone', type: 'text' },
    {
      name: 'adminNotes',
      type: 'textarea',
      admin: { description: 'Visible to admins only' },
    },
    {
      name: 'accessTokens',
      type: 'array',
      hidden: true,
      admin: {
        readOnly: true,
        disabled: true,
        condition: () => false,
      },
      fields: [
        { name: 'tokenHash', type: 'text', required: true },
        { name: 'createdAt', type: 'date', required: true },
        { name: 'expiresAt', type: 'date', required: true },
        { name: 'lastUsedAt', type: 'date' },
        { name: 'userAgent', type: 'text' },
      ],
    },
  ],
  timestamps: true,
}

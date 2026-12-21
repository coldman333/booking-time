import type { CollectionConfig } from 'payload'

import { enforceTenant, tenantAccess, tenantCreate } from '@/access/tenantAccess'

import { CUSTOMER_COLLECTION_SLUG } from '../types'

export const Customers: CollectionConfig = {
  slug: CUSTOMER_COLLECTION_SLUG,
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'phone'],
    group: 'Booking',
  },
  access: {
    read: tenantAccess(),
    create: tenantCreate(),
    update: tenantAccess(),
    delete: tenantAccess('tenant-admin'),
  },
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (typeof data?.email === 'string') data.email = data.email.trim().toLowerCase()
        return data
      },
    ],
    beforeChange: [enforceTenant()],
  },
  indexes: [{ fields: ['tenant', 'email'], unique: true }],
  fields: [
    { name: 'email', type: 'email', required: true, index: true },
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
      access: { create: () => false, read: () => false, update: () => false },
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

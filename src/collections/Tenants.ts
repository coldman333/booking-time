import { sql } from '@payloadcms/db-postgres'
import { APIError, type CollectionConfig } from 'payload'

import { BOOKING_SETTINGS_COLLECTION_SLUG } from '@/booking/types'
import { getActiveTenantIDs, isSuperAdmin, requireTransaction, superAdminOnly } from '@/booking/tenantAccess'

export const Tenants: CollectionConfig = {
  slug: 'tenants',
  admin: {
    group: 'Booking',
    useAsTitle: 'name',
    defaultColumns: ['name', 'slug', 'status', 'tier', 'maxResources'],
  },
  access: {
    create: superAdminOnly,
    delete: () => false,
    update: superAdminOnly,
    read: async ({ req }) => {
      if (isSuperAdmin(req.user)) return true
      const ids = await getActiveTenantIDs(req)
      return ids.length ? { id: { in: ids } } : false
    },
  },
  hooks: {
    afterChange: [
      async ({ doc, operation, req }) => {
        if (operation === 'create') {
          await req.payload.create({
            collection: BOOKING_SETTINGS_COLLECTION_SLUG,
            data: { tenant: doc.id },
            req,
          })
        }
        return doc
      },
    ],
    beforeChange: [
      async ({ data, operation, originalDoc, req }) => {
        if (operation !== 'update' || data.maxResources === undefined) return data

        const transaction = await requireTransaction(req)
        await transaction.execute(sql`SELECT id FROM tenants WHERE id = ${originalDoc.id} FOR UPDATE`)
        const { totalDocs } = await req.payload.count({
          collection: 'resources',
          where: { tenant: { equals: originalDoc.id }, active: { equals: true } },
          req,
        })
        if (totalDocs > data.maxResources) {
          throw new APIError('Deactivate resources before lowering this tenant’s limit.', 400)
        }

        return data
      },
    ],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      validate: (value: unknown) =>
        (typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) ||
        'Use lowercase letters, numbers and hyphens only.',
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Active', value: 'active' },
        { label: 'Suspended', value: 'suspended' },
      ],
    },
    { name: 'tier', type: 'text', defaultValue: 'free' },
    {
      name: 'maxResources',
      type: 'number',
      required: true,
      defaultValue: 1,
      min: 0,
      validate: (value: unknown) =>
        (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) ||
        'Enter a nonnegative whole number.',
    },
  ],
}

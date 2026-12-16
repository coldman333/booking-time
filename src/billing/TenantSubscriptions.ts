import { sql } from '@payloadcms/db-postgres'
import { APIError, type CollectionConfig } from 'payload'

import { getActiveTenantIDs, getRelationshipID, isSuperAdmin, requireTransaction, superAdminOnly } from '@/access/tenantAccess'

export const TenantSubscriptions: CollectionConfig<'tenant-subscriptions'> = {
  slug: 'tenant-subscriptions',
  admin: { group: { en: 'Billing', uk: 'Оплата' }, defaultColumns: ['tenant', 'price', 'status', 'startsAt', 'paidThrough'] },
  access: {
    create: superAdminOnly,
    update: superAdminOnly,
    delete: () => false,
    read: async ({ req }) => {
      if (isSuperAdmin(req.user)) return true
      const ids = await getActiveTenantIDs(req, 'tenant-admin')
      return ids.length ? { tenant: { in: ids } } : false
    },
  },
  hooks: {
    beforeChange: [async ({ data, originalDoc: previous, req, operation }) => {
      const originalDoc = operation === 'update' ? previous : undefined
      if (originalDoc) {
        const db = await requireTransaction(req)
        const { rows: [current] } = await db.execute<{ updated_at: string | Date }>(sql`
          SELECT updated_at FROM tenant_subscriptions WHERE id = ${originalDoc.id} FOR UPDATE
        `)
        if (!current || new Date(current.updated_at).getTime() !== Date.parse(originalDoc.updatedAt)) {
          throw new APIError('Reload this subscription before changing it.', 409, undefined, true)
        }
      }
      const values = { ...originalDoc, ...data }
      const priceID = getRelationshipID(values.price)
      const previousPrice = getRelationshipID(originalDoc?.price)
      if (originalDoc && getRelationshipID(originalDoc.tenant) !== getRelationshipID(values.tenant)) {
        throw new APIError('The organization cannot be changed.', 400, undefined, true)
      }
      if (originalDoc && originalDoc.status !== 'pending' &&
        (priceID !== previousPrice || (values.discountPercent ?? null) !== (originalDoc.discountPercent ?? null) ||
          (values.discountPeriods ?? null) !== (originalDoc.discountPeriods ?? null) ||
          values.startsAt !== originalDoc.startsAt)) {
        throw new APIError('The price, discount and start date are locked after activation.', 409, undefined, true)
      }
      if (originalDoc?.status === 'ended' && values.status !== 'ended') {
        throw new APIError('Create a new subscription for the next purchase.', 409, undefined, true)
      }
      if (originalDoc?.status === 'active' && values.status === 'pending') {
        throw new APIError('An active subscription can only be ended.', 400, undefined, true)
      }
      const price = priceID && await req.payload.findByID({
        collection: 'billing-prices', id: priceID, req, depth: 0, overrideAccess: true, disableErrors: true,
      })
      if (!price || price.status === 'draft' || (price.status === 'retired' && priceID !== previousPrice)) {
        throw new APIError('Select a published price.', 400, undefined, true)
      }
      if (values.discountPeriods != null && values.discountPercent == null) {
        throw new APIError('Set a discount percentage before setting its duration.', 400, undefined, true)
      }
      if (values.paidThrough && (!values.startsAt || Date.parse(values.paidThrough) <= Date.parse(values.startsAt))) {
        throw new APIError('The paid period must end after the subscription start.', 400, undefined, true)
      }
      if (Boolean(values.paymentConfirmedAt) !== Boolean(values.paymentReference?.trim())) {
        throw new APIError('Record both the payment confirmation date and its reference.', 400, undefined, true)
      }
      if (values.status === 'active' && (!values.startsAt ||
        (price.amount > 0 && (!values.paymentConfirmedAt || !values.paidThrough)))) {
        throw new APIError('An active paid subscription requires a start date, payment confirmation and paid period.', 400, undefined, true)
      }
      return data
    }],
  },
  fields: [
    { name: 'tenant', type: 'relationship', relationTo: 'tenants', required: true, index: true, maxDepth: 0 },
    {
      name: 'price', type: 'relationship', relationTo: 'billing-prices', required: true, maxDepth: 0,
      admin: { allowCreate: false },
    },
    { name: 'status', type: 'select', options: ['pending', 'active', 'ended'], required: true, defaultValue: 'pending' },
    { name: 'startsAt', type: 'date' },
    { name: 'paidThrough', type: 'date' },
    { name: 'paymentConfirmedAt', type: 'date' },
    { name: 'paymentReference', type: 'text' },
    { name: 'discountPercent', type: 'number', min: 1, max: 100 },
    {
      name: 'discountPeriods', type: 'number', min: 1,
      validate: (value: unknown) => value == null || (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) ||
        'Enter a whole number of periods.',
      admin: { description: 'Count billing periods. Omit for a discount throughout this subscription.' },
    },
  ],
}

import { sql } from '@payloadcms/db-postgres'
import { APIError, type CollectionConfig, type CollectionBeforeChangeHook } from 'payload'

import { enforceTenant, getRelationshipID, requireTransaction, tenantAccess, tenantCreate } from '@/access/tenantAccess'
import { RESOURCE_COLLECTION_SLUG } from '../types'

const enforceResourceLimit: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  const activating = operation === 'create' ? data.active !== false : data.active === true
  if (!activating) return data

  const tenant = getRelationshipID(data.tenant ?? originalDoc?.tenant)
  if (!tenant) throw new APIError('A tenant is required.', 400)
  const transaction = await requireTransaction(req)

  // Serialize quota checks and writes for this tenant through the enclosing Payload transaction.
  await transaction.execute(sql`SELECT id FROM tenants WHERE id = ${tenant} FOR UPDATE`)
  const settings = await req.payload.findByID({
    collection: 'tenants',
    id: tenant,
    depth: 0,
    req,
  })
  const { totalDocs } = await req.payload.count({
    collection: RESOURCE_COLLECTION_SLUG,
    where: {
      tenant: { equals: tenant },
      active: { equals: true },
      ...(operation === 'update' && { id: { not_equals: originalDoc.id } }),
    },
    req,
  })

  if (totalDocs >= settings.maxResources) {
    throw new APIError(`Active resource limit reached (${settings.maxResources}).`, 402)
  }
  return data
}

export const Resources: CollectionConfig = {
  slug: RESOURCE_COLLECTION_SLUG,
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'active'],
    group: 'Booking',
  },
  access: {
    read: tenantAccess(),
    create: tenantCreate('tenant-admin'),
    update: tenantAccess('tenant-admin'),
    delete: tenantAccess('tenant-admin'),
  },
  hooks: {
    beforeChange: [enforceTenant('tenant-admin'), enforceResourceLimit],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'description', type: 'textarea' },
    { name: 'active', type: 'checkbox', defaultValue: true },
  ],
  timestamps: true,
}

import { sql } from '@payloadcms/db-postgres'
import { APIError, type CollectionConfig, type FieldAccess } from 'payload'

import { getActiveTenantIDs, getRelationshipID, isSuperAdmin, requireTransaction, superAdminOnly } from '@/access/tenantAccess'

const platformOnly: FieldAccess = ({ req }) => isSuperAdmin(req.user)

export const Users: CollectionConfig = {
  slug: 'users',
  access: {
    admin: async ({ req }) => isSuperAdmin(req.user) || (await getActiveTenantIDs(req, 'tenant-admin')).length > 0,
    create: superAdminOnly,
    delete: superAdminOnly,
    read: ({ req }) =>
      isSuperAdmin(req.user) || (req.user ? { id: { equals: req.user.id } } : false),
    update: ({ req }) =>
      isSuperAdmin(req.user) || (req.user ? { id: { equals: req.user.id } } : false),
  },
  admin: {
    defaultColumns: ['name', 'email', 'roles'],
    useAsTitle: 'name',
  },
  auth: true,
  fields: [
    { name: 'name', type: 'text' },
    {
      name: 'roles',
      type: 'select',
      hasMany: true,
      defaultValue: [],
      options: [{ label: 'Platform super admin', value: 'super-admin' }],
      access: { create: platformOnly, update: platformOnly },
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        if (operation === 'create' && !req.user) {
          const transaction = await requireTransaction(req)
          await transaction.execute(sql`SELECT pg_advisory_xact_lock(182267505, 1)`)
          const { totalDocs } = await req.payload.count({ collection: 'users', req })
          if (totalDocs === 0) {
            data.roles = ['super-admin']
            data.tenants = []
          } else if (req.payloadAPI !== 'local') {
            throw new APIError('Platform administrator required.', 403)
          }
        }
        if (Array.isArray(data.tenants)) {
          const ids = data.tenants.map((membership) => getRelationshipID(membership.tenant))
          if (ids.some((id) => id === undefined) || new Set(ids).size !== ids.length) {
            throw new APIError('Assign each tenant at most once.', 400)
          }
        }
        return data
      },
    ],
  },
  timestamps: true,
}

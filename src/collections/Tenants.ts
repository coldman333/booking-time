import { sql } from '@payloadcms/db-postgres'
import { APIError, type CollectionConfig } from 'payload'

import { getBookingBaseDomain, isHostname, isReservedHost, isServiceHost, normalizeHostname } from '@/site/hosts'
import { BOOKING_SETTINGS_COLLECTION_SLUG } from '@/booking/types'
import { getActiveTenantIDs, isSuperAdmin, requireTransaction, superAdminOnly } from '@/access/tenantAccess'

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
    beforeValidate: [
      ({ data }) => {
        if (typeof data?.customDomain === 'string') {
          data.customDomain = normalizeHostname(data.customDomain) || null
        }
        return data
      },
    ],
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
        if (operation === 'create') {
          data.customDomainStatus = 'pending'
          return data
        }
        if (data.customDomain === undefined && data.customDomainStatus === undefined) return data

        const transaction = await requireTransaction(req)
        const { rows: [current] } = await transaction.execute<{ custom_domain: string | null }>(
          sql`SELECT custom_domain FROM tenants WHERE id = ${originalDoc.id} FOR UPDATE`,
        )
        if (!current) throw new APIError('Tenant not found.', 404)

        const domain = data.customDomain === undefined ? current.custom_domain : data.customDomain
        if (!domain || domain !== current.custom_domain) {
          data.customDomainStatus = 'pending'
        } else if (data.customDomainStatus === 'verified') {
          if (domain !== originalDoc.customDomain || isReservedHost(domain)) {
            throw new APIError('Reload the tenant and verify the current domain.', 409)
          }
        }
        return data
      },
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
      validate: (value: unknown) => {
        if (typeof value !== 'string' || value.length > 63 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) {
          return 'Use up to 63 lowercase letters, numbers and hyphens.'
        }
        const base = getBookingBaseDomain()
        return !base || !isServiceHost(`${value}.${base}`) || 'This subdomain is reserved for the platform.'
      },
    },
    {
      name: 'customDomain',
      type: 'text',
      unique: true,
      admin: { description: 'Enter a hostname without a protocol, port or path.' },
      validate: (value: unknown) =>
        value == null ||
        (typeof value === 'string' && isHostname(value) && /\.[a-z][a-z0-9-]*$/.test(value) &&
          !isReservedHost(value)) ||
        'Enter a valid hostname outside the reserved platform and booking domains.',
    },
    {
      name: 'customDomainStatus',
      type: 'select',
      defaultValue: 'pending',
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'Verified', value: 'verified' },
      ],
      admin: { description: 'Save the domain first. Set it to Verified after confirming ownership and HTTPS.' },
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
    {
      name: 'timeZone',
      type: 'text',
      defaultValue: 'Europe/Kyiv',
      validate: (value: unknown) => {
        try {
          if (value == null) return true
          if (typeof value !== 'string' || !value) return 'Enter an IANA time zone.'
          new Intl.DateTimeFormat('en', { timeZone: value })
          return true
        } catch {
          return 'Enter a valid IANA time zone.'
        }
      },
    },
    {
      name: 'currency',
      type: 'text',
      defaultValue: 'UAH',
      validate: (value: unknown) => value == null || typeof value === 'string' && /^[A-Z]{3}$/.test(value) &&
        Intl.supportedValuesOf('currency').includes(value) || 'Enter a supported ISO currency code.',
    },
    { name: 'tier', type: 'text', defaultValue: 'free' },
    {
      name: 'subscriptions',
      type: 'join',
      collection: 'tenant-subscriptions',
      on: 'tenant',
      defaultLimit: 5,
      defaultSort: '-createdAt',
    },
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

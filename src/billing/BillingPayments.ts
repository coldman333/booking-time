import type { CollectionConfig } from 'payload'

import { getActiveTenantIDs, isSuperAdmin } from '@/access/tenantAccess'

/** Statuses of an invoice that the customer can still pay. */
export const openPaymentStatuses = ['created', 'processing', 'hold'] as const

// The server writes these records through the Local API; nobody edits them by hand.
export const BillingPayments: CollectionConfig<'billing-payments'> = {
  slug: 'billing-payments',
  lockDocuments: false,
  admin: {
    group: { en: 'Billing', uk: 'Оплата' },
    useAsTitle: 'reference',
    defaultColumns: ['tenant', 'hryvniaAmount', 'interval', 'status', 'needsReview', 'createdAt'],
  },
  access: {
    create: () => false,
    update: () => false,
    delete: () => false,
    read: async ({ req }) => {
      if (isSuperAdmin(req.user)) return true
      const ids = await getActiveTenantIDs(req, 'tenant-admin')
      return ids.length ? { tenant: { in: ids } } : false
    },
  },
  fields: [
    { name: 'tenant', type: 'relationship', relationTo: 'tenants', required: true, index: true, maxDepth: 0 },
    { name: 'subscription', type: 'relationship', relationTo: 'tenant-subscriptions', required: true, maxDepth: 0 },
    { name: 'price', type: 'relationship', relationTo: 'billing-prices', required: true, maxDepth: 0 },
    { name: 'interval', type: 'select', options: ['month', 'year'], required: true },
    { name: 'amount', type: 'number', required: true, admin: { description: 'Minor units of the price currency.' } },
    { name: 'currency', type: 'text', required: true },
    { name: 'rate', type: 'number', admin: { description: 'Hryvnias for one unit of the price currency.' } },
    { name: 'rateDate', type: 'date' },
    { name: 'hryvniaAmount', type: 'number', required: true, admin: { description: 'The invoice amount in kopiykas.' } },
    { name: 'reference', type: 'text', required: true, unique: true },
    { name: 'invoiceId', type: 'text', unique: true },
    { name: 'pageUrl', type: 'text' },
    { name: 'validUntil', type: 'date' },
    {
      name: 'status', type: 'select', required: true, defaultValue: 'preparing', index: true,
      options: ['preparing', ...openPaymentStatuses, 'success', 'failure', 'reversed', 'expired'],
    },
    { name: 'providerModifiedAt', type: 'date' },
    { name: 'appliedAt', type: 'date', admin: { description: 'When this payment extended the subscription.' } },
    { name: 'periodStart', type: 'date' },
    { name: 'periodEnd', type: 'date' },
    { name: 'needsReview', type: 'checkbox', defaultValue: false, index: true },
    { name: 'reviewReason', type: 'text' },
  ],
}

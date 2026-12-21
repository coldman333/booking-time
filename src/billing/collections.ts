import { sql } from '@payloadcms/db-postgres'
import { APIError, type CollectionBeforeChangeHook, type CollectionConfig, type Field } from 'payload'

import { getRelationshipID, isSuperAdmin, requireTransaction, superAdminOnly } from '@/access/tenantAccess'
import type { BillingPlan, BillingPrice } from '@/payload-types'

const priceFields = ['plan', 'amount', 'currency', 'interval', 'introPeriods', 'renewalPrice'] as const
const billingGroup = { en: 'Billing', uk: 'Оплата' }
const adminWrites = { create: superAdminOnly, update: superAdminOnly, delete: () => false }

const wholeAmount = (value: number | null | undefined) =>
  value == null || (Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647) ||
  'Enter a whole amount between 0 and 2147483647.'

const validatePlanPrices: CollectionBeforeChangeHook<BillingPlan> = async ({ data, originalDoc, req, operation }) => {
  if (operation === 'update' && originalDoc && data.code !== undefined && data.code !== originalDoc.code) {
    throw new APIError('A plan code cannot be changed.', 409, undefined, true)
  }
  const values = { ...originalDoc, ...data }
  const monthly = getRelationshipID(values.monthlyPrice)
  const annual = getRelationshipID(values.annualPrice)
  const ids = [monthly, annual].filter((id): id is number => id !== undefined)
  if (!ids.length) return data
  const db = await requireTransaction(req)
  await db.execute(sql`
    SELECT id FROM billing_prices WHERE id IN (${sql.join(ids, sql`, `)}) ORDER BY id FOR UPDATE
  `)
  const { docs } = await req.payload.find({
    collection: 'billing-prices', req, depth: 0, pagination: false, overrideAccess: true,
    where: { id: { in: ids }, status: { equals: 'published' } },
  })
  if (docs.length !== ids.length ||
    docs.some((price) => getRelationshipID(price.plan) !== originalDoc?.id ||
      (price.id === monthly ? price.interval !== 'month' : price.interval !== 'year')) ||
    new Set(docs.map(({ currency }) => currency)).size !== 1) {
    throw new APIError('Select published monthly and annual prices for this plan in the same currency.', 400, undefined, true)
  }
  return data
}

export const BillingPlans: CollectionConfig<'billing-plans'> = {
  slug: 'billing-plans',
  admin: { group: billingGroup, useAsTitle: 'name', defaultColumns: ['name', 'code', 'active'] },
  access: {
    ...adminWrites,
    read: ({ req }) => isSuperAdmin(req.user) || { active: { equals: true } },
  },
  hooks: { beforeChange: [validatePlanPrices] },
  fields: [
    {
      name: 'code', type: 'text', unique: true, required: true,
      access: { update: () => false },
      validate: (value: unknown) => typeof value === 'string' && /^[a-z][a-z0-9-]*$/.test(value) || 'Use a lowercase plan code.',
    },
    { name: 'name', type: 'text', required: true, localized: true },
    { name: 'maxResources', type: 'number', min: 0, validate: wholeAmount },
    { name: 'active', type: 'checkbox', defaultValue: false, index: true },
    ...(['monthlyPrice', 'annualPrice'] as const).map((name): Field => ({
      name, type: 'relationship', relationTo: 'billing-prices', maxDepth: 0,
      access: { read: ({ req }) => isSuperAdmin(req.user) },
      admin: { allowCreate: false },
      filterOptions: ({ id }) => id ? {
        plan: { equals: id }, interval: { equals: name === 'monthlyPrice' ? 'month' : 'year' }, status: { equals: 'published' },
      } : false,
    })),
  ],
}

const validatePrice: CollectionBeforeChangeHook<BillingPrice> = async ({ data, originalDoc, req, operation }) => {
  if (operation === 'update' && originalDoc) {
    const db = await requireTransaction(req)
    const { rows: [current] } = await db.execute<{ updated_at: string | Date }>(sql`
      SELECT updated_at FROM billing_prices WHERE id = ${originalDoc.id} FOR UPDATE
    `)
    if (!current || new Date(current.updated_at).getTime() !== Date.parse(originalDoc.updatedAt)) {
      throw new APIError('Reload this price before changing it.', 409, undefined, true)
    }
  }
  const values = { ...originalDoc, ...data }
  if (operation === 'update' && originalDoc?.status !== 'draft') {
    const locked = priceFields.some((key) => {
      if (data[key] === undefined) return false
      return key === 'plan' || key === 'renewalPrice'
        ? getRelationshipID(data[key]) !== getRelationshipID(originalDoc?.[key])
        : (data[key] ?? null) !== (originalDoc?.[key] ?? null)
    })
    if (locked || values.status === 'draft') {
      throw new APIError('Create a new price to change published billing terms.', 409, undefined, true)
    }
    if (values.status === 'retired' && originalDoc?.status === 'published') {
      const { totalDocs } = await req.payload.count({
        collection: 'billing-plans', req, overrideAccess: true,
        where: { or: [{ monthlyPrice: { equals: originalDoc.id } }, { annualPrice: { equals: originalDoc.id } }] },
      })
      if (totalDocs) throw new APIError('Replace this price in its plan before retiring it.', 409, undefined, true)
    }
  }

  const renewalID = getRelationshipID(values.renewalPrice)
  if (Boolean(renewalID) !== Boolean(values.introPeriods)) {
    throw new APIError('Set both the number of introductory periods and the renewal price.', 400, undefined, true)
  }
  if (renewalID) {
    const renewal = await req.payload.findByID({
      collection: 'billing-prices', id: renewalID, req, depth: 0, disableErrors: true, overrideAccess: true,
    })
    if (!renewal || renewal.id === originalDoc?.id || renewal.status === 'draft' || renewal.introPeriods ||
      renewal.currency !== values.currency || renewal.interval !== values.interval ||
      getRelationshipID(renewal.plan) !== getRelationshipID(values.plan)) {
      throw new APIError('Select a regular renewal price for the same plan, currency and interval.', 400, undefined, true)
    }
  }
  return data
}

export const BillingPrices: CollectionConfig<'billing-prices'> = {
  slug: 'billing-prices',
  admin: { group: billingGroup, useAsTitle: 'name', defaultColumns: ['name', 'plan', 'amount', 'currency', 'interval', 'status'] },
  access: { ...adminWrites, read: superAdminOnly },
  hooks: { beforeChange: [validatePrice] },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'plan', type: 'relationship', relationTo: 'billing-plans', required: true, maxDepth: 0, index: true },
    {
      name: 'amount', type: 'number', min: 0, required: true, validate: wholeAmount,
      admin: { description: 'Use minor currency units. For example, USD 39.00 is 3900.' },
    },
    {
      name: 'currency', type: 'text', required: true, defaultValue: 'USD',
      validate: (value: unknown) => typeof value === 'string' && Intl.supportedValuesOf('currency').includes(value) || 'Choose an ISO currency.',
    },
    { name: 'interval', type: 'select', options: ['month', 'year'], required: true, defaultValue: 'month' },
    { name: 'status', type: 'select', options: ['draft', 'published', 'retired'], required: true, defaultValue: 'draft', index: true },
    { name: 'introPeriods', type: 'number', min: 1, validate: wholeAmount },
    { name: 'renewalPrice', type: 'relationship', relationTo: 'billing-prices', maxDepth: 0, admin: { allowCreate: false } },
  ],
}

import type { Block, Field } from 'payload'

const legacyPlanFields: Field[] = [
  { name: 'monthlyPrice', type: 'number', min: 0 },
  { name: 'renewalMonthlyPrice', type: 'number', min: 0 },
  { name: 'maxZones', type: 'number', min: 1 },
]

// Keep the previous data available to the migration and its rollback.
export const legacyPublicOffer: Field = {
  name: 'publicOffer',
  type: 'group',
  hidden: true,
  admin: { hidden: true },
  access: { create: () => false, update: () => false },
  fields: [
    { name: 'currency', type: 'select', options: ['USD', 'EUR', 'UAH'], defaultValue: 'USD' },
    { name: 'standard', type: 'group', fields: legacyPlanFields },
    { name: 'premium', type: 'group', fields: legacyPlanFields },
  ],
}

export const Pricing: Block = {
  slug: 'pricing',
  interfaceName: 'PricingBlock',
  fields: [
    { name: 'heading', type: 'text', required: true },
    { name: 'description', type: 'textarea' },
    { name: 'showAnnual', type: 'checkbox', defaultValue: true, label: 'Offer annual billing' },
    { name: 'showSavings', type: 'checkbox', defaultValue: true, label: 'Show annual savings' },
    {
      name: 'cards',
      type: 'array',
      required: true,
      minRows: 1,
      fields: [
        {
          name: 'plan', type: 'select', options: ['standard', 'premium'], hidden: true, admin: { hidden: true },
          access: { create: () => false, update: () => false },
        },
        { name: 'billingPlan', type: 'relationship', relationTo: 'billing-plans', required: true, maxDepth: 0 },
        { name: 'title', type: 'text', label: 'Card title (optional)' },
        { name: 'description', type: 'textarea' },
        { name: 'features', type: 'array', fields: [{ name: 'text', type: 'text', required: true }] },
        { name: 'buttonLabel', type: 'text', required: true },
      ],
    },
  ],
}

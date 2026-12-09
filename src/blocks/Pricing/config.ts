import type { Block, Field } from 'payload'

const planFields: Field[] = [
  { name: 'monthlyPrice', type: 'number', min: 0 },
  { name: 'renewalMonthlyPrice', type: 'number', min: 0 },
  { name: 'maxZones', type: 'number', min: 1 },
]

export const publicOffer: Field = {
  name: 'publicOffer',
  type: 'group',
  admin: { condition: (data) => !data.tenant },
  fields: [
    { name: 'currency', type: 'select', options: ['USD', 'EUR', 'UAH'], defaultValue: 'USD' },
    { name: 'standard', type: 'group', fields: planFields },
    { name: 'premium', type: 'group', fields: planFields },
  ],
}

export const Pricing: Block = {
  slug: 'pricing',
  interfaceName: 'PricingBlock',
  fields: [
    { name: 'heading', type: 'text', required: true },
    { name: 'description', type: 'textarea' },
    {
      name: 'cards',
      type: 'array',
      required: true,
      minRows: 1,
      maxRows: 2,
      fields: [
        { name: 'plan', type: 'select', options: ['standard', 'premium'], required: true },
        { name: 'title', type: 'text', required: true },
        { name: 'description', type: 'textarea' },
        { name: 'features', type: 'array', fields: [{ name: 'text', type: 'text', required: true }] },
        { name: 'buttonLabel', type: 'text', required: true },
      ],
    },
  ],
}

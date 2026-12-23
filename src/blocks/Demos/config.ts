import type { Block } from 'payload'

import { iconField } from '@/blocks/Content/config'

const validateURL = (value: string | null | undefined) =>
  (value && (/^\/(?!\/)/.test(value) || /^https?:$/.test(URL.parse(value)?.protocol ?? ''))) ||
  'Enter a full address such as https://demo.booktime.site.'

export const Demos: Block = {
  slug: 'demos',
  interfaceName: 'DemosBlock',
  labels: { singular: 'Live demos', plural: 'Live demos' },
  fields: [
    {
      name: 'label',
      type: 'text',
      admin: { description: 'Optional label above the section heading.' },
    },
    { name: 'heading', type: 'text', required: true },
    { name: 'description', type: 'textarea' },
    {
      name: 'cards',
      type: 'array',
      required: true,
      minRows: 1,
      labels: { singular: 'Demo', plural: 'Demos' },
      admin: { description: 'One card per business category. Drag to reorder.' },
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'description', type: 'textarea' },
        {
          name: 'image',
          type: 'upload',
          relationTo: 'media',
          admin: { description: 'Screenshot of the demo site, 1280 × 800 works best. Without it the card shows the icon.' },
        },
        iconField,
        { name: 'url', type: 'text', label: 'Demo address', required: true, validate: validateURL },
        { name: 'buttonLabel', type: 'text', required: true },
      ],
    },
  ],
}

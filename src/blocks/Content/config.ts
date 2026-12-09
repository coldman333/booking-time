import type { Block, Field } from 'payload'

import {
  FixedToolbarFeature,
  HeadingFeature,
  InlineToolbarFeature,
  lexicalEditor,
} from '@payloadcms/richtext-lexical'

import { link } from '@/fields/link'

const columnFields: Field[] = [
  {
    name: 'size',
    type: 'select',
    defaultValue: 'oneThird',
    options: [
      {
        label: 'One Third',
        value: 'oneThird',
      },
      {
        label: 'Half',
        value: 'half',
      },
      {
        label: 'Two Thirds',
        value: 'twoThirds',
      },
      {
        label: 'Full',
        value: 'full',
      },
    ],
  },
  {
    name: 'subtitle',
    type: 'text',
    admin: { description: 'Optional label above the column heading.' },
  },
  {
    name: 'icon',
    type: 'select',
    options: [
      { label: 'Garage', value: 'garage' },
      { label: 'Tire', value: 'tire' },
      { label: 'Barbershop', value: 'barber' },
      { label: 'Beauty', value: 'beauty' },
      { label: 'Spa', value: 'spa' },
      { label: 'Pet grooming', value: 'pet' },
      { label: 'Clinic', value: 'clinic' },
      { label: 'Local services', value: 'local' },
      { label: 'Calendar', value: 'calendar' },
      { label: 'Dashboard', value: 'dashboard' },
      { label: 'Confirmation', value: 'confirmation' },
      { label: 'Email', value: 'email' },
      { label: 'Telegram', value: 'telegram' },
      { label: 'Phone', value: 'phone' },
      { label: 'Calendar sync', value: 'calendarSync' },
      { label: 'Booking rules', value: 'rules' },
      { label: 'Zones', value: 'zones' },
    ],
  },
  {
    name: 'richText',
    type: 'richText',
    editor: lexicalEditor({
      features: ({ rootFeatures }) => {
        return [
          ...rootFeatures,
          HeadingFeature({ enabledHeadingSizes: ['h2', 'h3', 'h4'] }),
          FixedToolbarFeature(),
          InlineToolbarFeature(),
        ]
      },
    }),
    label: false,
  },
  {
    name: 'enableLink',
    type: 'checkbox',
  },
  link({
    overrides: {
      admin: {
        condition: (_data, siblingData) => {
          return Boolean(siblingData?.enableLink)
        },
      },
    },
  }),
]

export const Content: Block = {
  slug: 'content',
  interfaceName: 'ContentBlock',
  fields: [
    {
      name: 'subtitle',
      type: 'text',
      admin: { description: 'Optional label above the section heading.' },
    },
    {
      name: 'cardLayout',
      type: 'select',
      options: [
        { label: 'Three cards per row', value: 'three' },
        { label: 'Four cards per row', value: 'four' },
      ],
      admin: {
        description: 'Leave empty for the regular content layout. In a card grid, a first column set to Full becomes the section introduction.',
      },
    },
    {
      name: 'columns',
      type: 'array',
      admin: {
        initCollapsed: true,
      },
      fields: columnFields,
    },
  ],
}

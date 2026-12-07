import type { CollectionConfig } from 'payload'

import { anyone } from '../access/anyone'
import { superAdminOnly } from '@/booking/tenantAccess'
import { slugField } from 'payload'

export const Categories: CollectionConfig = {
  slug: 'categories',
  access: {
    create: superAdminOnly,
    delete: superAdminOnly,
    read: anyone,
    update: superAdminOnly,
  },
  admin: {
    useAsTitle: 'title',
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
    },
    slugField({
      position: undefined,
    }),
  ],
}

import type { CollectionConfig } from 'payload'
import { createBreadcrumbsField } from '@payloadcms/plugin-nested-docs'

import { anyone } from '../access/anyone'
import { superAdminOnly } from '@/access/tenantAccess'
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
    createBreadcrumbsField('categories', { localized: false }),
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

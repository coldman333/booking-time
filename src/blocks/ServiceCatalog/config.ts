import type { Block, NumberField, RelationshipField } from 'payload'

import { getRelationshipID } from '@/access/tenantAccess'

const service = (level: 'group' | 'service' | 'subservice'): RelationshipField => ({
  name: 'service',
  type: 'relationship',
  relationTo: 'services',
  label: level === 'group'
    ? { en: 'Bookable group (optional)', uk: 'Запис на групу (необов’язково)' }
    : { en: 'Service', uk: 'Послуга' },
  required: level !== 'group',
  maxDepth: 0,
  filterOptions: ({ data }) => {
    const tenant = getRelationshipID(data.tenant)
    return tenant ? { tenant: { equals: tenant }, level: { equals: level } } : false
  },
})

const price: NumberField = {
  name: 'price',
  type: 'number',
  label: { en: 'Price on this page', uk: 'Ціна на цій сторінці' },
  admin: {
    step: 0.0001,
    description: {
      en: 'In the organization’s currency. Omit if the price is determined after inspection.',
      uk: 'У валюті організації. Не вказуйте, якщо ціну визначають після огляду.',
    },
  },
}

const rowLabel = '@/blocks/ServiceCatalog/GroupLabel#GroupLabel'

export const ServiceCatalog: Block = {
  slug: 'serviceCatalog',
  interfaceName: 'ServiceCatalogBlock',
  labels: {
    singular: { en: 'Service catalog', uk: 'Каталог послуг' },
    plural: { en: 'Service catalogs', uk: 'Каталоги послуг' },
  },
  fields: [
    { name: 'title', type: 'text', label: { en: 'Heading', uk: 'Заголовок' } },
    { name: 'intro', type: 'textarea', label: { en: 'Introduction', uk: 'Вступ' } },
    { name: 'showBooking', type: 'checkbox', defaultValue: true, label: { en: 'Show booking', uk: 'Показувати запис' } },
    {
      name: 'groups',
      type: 'array',
      dbName: 'service_catalog_groups',
      labels: { singular: { en: 'Group', uk: 'Група' }, plural: { en: 'Groups', uk: 'Групи' } },
      admin: { initCollapsed: true, components: { RowLabel: rowLabel } },
      fields: [
        { name: 'name', type: 'text', required: true, label: { en: 'Group name', uk: 'Назва групи' } },
        service('group'),
        { ...price, admin: { ...price.admin, condition: (_, siblings) => Boolean(siblings.service) } },
        {
          name: 'services',
          type: 'array',
          dbName: 'service_catalog_items',
          labels: { singular: { en: 'Service', uk: 'Послуга' }, plural: { en: 'Services', uk: 'Послуги' } },
          fields: [
            service('service'),
            price,
            {
              name: 'subservices',
              type: 'array',
              dbName: 'service_catalog_subitems',
              labels: { singular: { en: 'Subservice', uk: 'Підпослуга' }, plural: { en: 'Subservices', uk: 'Підпослуги' } },
              admin: { initCollapsed: true },
              fields: [service('subservice'), price],
            },
          ],
        },
      ],
    },
  ],
}

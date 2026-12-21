import { APIError, ValidationError, type CollectionConfig } from 'payload'

import { slotFit } from '../utils/slotFit'
import { enforceTenant, getRelationshipID, tenantAccess, tenantCreate } from '@/access/tenantAccess'

const wholeNumber = (min: number, max: number) => (value?: number | null) =>
  value == null || (Number.isSafeInteger(value) && value >= min && value <= max) ||
  `Enter a whole number from ${min} to ${max}.`

export const Services: CollectionConfig = {
  slug: 'services',
  labels: {
    singular: { en: 'Service catalog entry', uk: 'Позиція каталогу' },
    plural: { en: 'Service catalog', uk: 'Каталог послуг' },
  },
  admin: {
    group: 'Booking',
    useAsTitle: 'name',
    defaultColumns: ['name', 'level', 'parent', 'bookable', 'active'],
  },
  access: {
    read: tenantAccess(),
    create: tenantCreate('tenant-admin'),
    update: tenantAccess('tenant-admin'),
    delete: () => false,
  },
  indexes: [{ fields: ['tenant', 'sortOrder'] }],
  fields: [
    { name: 'name', label: { en: 'Name', uk: 'Назва' }, type: 'text', localized: true, required: true },
    { name: 'description', label: { en: 'Description', uk: 'Опис' }, type: 'textarea', localized: true },
    {
      name: 'level',
      label: { en: 'Level', uk: 'Рівень' },
      type: 'select',
      required: true,
      options: [
        { value: 'group', label: { en: 'Group', uk: 'Група' } },
        { value: 'service', label: { en: 'Service', uk: 'Послуга' } },
        { value: 'subservice', label: { en: 'Subservice', uk: 'Підпослуга' } },
      ],
    },
    {
      name: 'parent',
      label: { en: 'Parent', uk: 'Батьківська позиція' },
      type: 'relationship',
      relationTo: 'services',
      admin: { condition: (_, data) => data.level && data.level !== 'group' },
      filterOptions: ({ siblingData }) => {
        const level = (siblingData as { level?: string }).level
        return { level: { equals: level === 'subservice' ? 'service' : 'group' } }
      },
    },
    {
      name: 'resources',
      label: { en: 'Booking resources', uk: 'Зони запису' },
      type: 'relationship',
      relationTo: 'resources',
      hasMany: true,
      admin: {
        condition: (_, data) => data.level !== 'subservice',
        description: {
          en: 'An empty service list inherits the resources of the group.',
          uk: 'Якщо список послуги порожній, вона успадковує зони групи.',
        },
      },
    },
    { name: 'price', label: { en: 'Price in minor currency units', uk: 'Ціна в мінімальних одиницях валюти' }, type: 'number', min: 0, validate: wholeNumber(0, 2_147_483_647) },
    { name: 'durationMinutes', label: { en: 'Duration (min)', uk: 'Тривалість (хв)' }, type: 'number', min: 1, validate: wholeNumber(1, 1440), admin: { components: { afterInput: ['/booking/admin/components/DurationFit#DurationFit'] } } },
    { name: 'bufferMinutes', label: { en: 'Buffer after booking (min)', uk: 'Буфер після запису (хв)' }, type: 'number', defaultValue: 0, min: 0, validate: wholeNumber(0, 1440) },
    { name: 'sortOrder', label: { en: 'Sort order', uk: 'Порядок' }, type: 'number', defaultValue: 0, min: 0, validate: wholeNumber(0, 2_147_483_647) },
    { name: 'active', label: { en: 'Visible in catalog', uk: 'Показувати в каталозі' }, type: 'checkbox', defaultValue: false },
    { name: 'bookable', label: { en: 'Available for booking', uk: 'Доступно для запису' }, type: 'checkbox', defaultValue: false },
  ],
  hooks: {
    beforeChange: [
      enforceTenant('tenant-admin'),
      async ({ data, originalDoc, req, operation }) => {
        const values = { ...originalDoc, ...data }
        const tenant = getRelationshipID(values.tenant)
        if (operation === 'update' && values.level !== originalDoc.level) {
          throw new APIError('The catalog level cannot be changed.', 400, undefined, true)
        }
        const parentID = getRelationshipID(values.parent)
        const parent = parentID ? await req.payload.findByID({
          collection: 'services', id: parentID, req, depth: 0, disableErrors: true,
        }) : null
        const requiredLevel = values.level === 'subservice' ? 'service' : 'group'
        if (values.level === 'group' ? parentID : !parent || parent.level !== requiredLevel || getRelationshipID(parent.tenant) !== tenant) {
          throw new APIError('Select a parent of the correct level in this organization.', 400, undefined, true)
        }
        const resourceIDs = ((values.resources ?? []) as unknown[]).map(getRelationshipID)
        if (values.level === 'subservice' && resourceIDs.length) {
          throw new APIError('A subservice inherits its resources.', 400, undefined, true)
        }
        if (resourceIDs.length) {
          const { totalDocs } = await req.payload.count({
            collection: 'resources', req,
            where: { tenant: { equals: tenant }, id: { in: resourceIDs } },
          })
          if (totalDocs !== new Set(resourceIDs).size) {
            throw new APIError('Booking resources must belong to this organization.', 400, undefined, true)
          }
        }
        if (values.bookable) {
          const groupID = values.level === 'subservice' ? getRelationshipID(parent?.parent) : parentID
          const group = values.level === 'subservice' && groupID ? await req.payload.findByID({
            collection: 'services', id: groupID, depth: 0, req, disableErrors: true,
          }) : parent
          const inherited = (group?.resources ?? []).map(getRelationshipID)
          const own = values.level === 'subservice' ? (parent?.resources ?? []).map(getRelationshipID) : resourceIDs
          const allowed = values.level === 'group' ? resourceIDs : own.length ? own.filter((id) => inherited.includes(id)) : inherited
          if (!values.durationMinutes || !allowed.length) {
            throw new APIError('Set a duration and at least one available resource.', 400, undefined, true)
          }
          // Renaming or hiding a service stays possible after its zone's slot length changed.
          const unchanged = operation === 'update' && originalDoc.bookable &&
            originalDoc.durationMinutes === values.durationMinutes &&
            getRelationshipID(originalDoc.parent) === parentID &&
            [...(originalDoc.resources ?? [])].map(getRelationshipID).sort().join() === [...resourceIDs].sort().join()
          if (!unchanged) {
            const { docs: schedules } = await req.payload.find({
              collection: 'schedules', req, depth: 0, pagination: false, select: { slotDuration: true },
              where: { tenant: { equals: tenant }, resource: { in: allowed } },
            })
            const lengths = [...new Set(schedules.map(({ slotDuration }) => slotDuration))].sort((a, b) => a - b)
            const misfit = lengths.find((length) => slotFit(values.durationMinutes, length)?.idle)
            if (misfit) {
              const options = slotFit(values.durationMinutes, misfit)?.suggestions.join(' / ')
              throw new ValidationError({ collection: 'services', errors: [{
                path: 'durationMinutes',
                message: req.i18n?.language === 'en'
                  ? `The duration must be a whole number of ${misfit}-minute slots, for example ${options} min.`
                  : `Тривалість має бути кратна слоту ${misfit} хв, наприклад ${options} хв.`,
              }] }, req.t)
            }
          }
        }
        return data
      },
    ],
  },
}

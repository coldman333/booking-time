import { APIError, type CollectionConfig, type FieldAccess } from 'payload'

import { canManageTenant, enforceTenant, getRelationshipID, tenantAccess, tenantCreate } from '@/access/tenantAccess'
import { EMPLOYEE_COLLECTION_SLUG } from '../types'

/** The contacts of a person are for administrators only. */
const readContact: FieldAccess = ({ doc, req }) => canManageTenant(req.user, getRelationshipID(doc?.tenant) ?? 0)

/**
 * People of an organization. Several of them may share one resource, together or in shifts, so their number is not
 * limited by the plan and does not add parallel bookings. The schedule belongs to the resource.
 */
export const Employees: CollectionConfig = {
  slug: EMPLOYEE_COLLECTION_SLUG,
  labels: {
    singular: { en: 'Employee', uk: 'Працівник' },
    plural: { en: 'Employees', uk: 'Працівники' },
  },
  admin: {
    group: 'Booking',
    useAsTitle: 'name',
    defaultColumns: ['name', 'position', 'resources', 'active'],
  },
  access: {
    // Every member of the team may choose who does the work of a booking.
    read: tenantAccess(),
    create: tenantCreate('tenant-admin'),
    update: tenantAccess('tenant-admin'),
    delete: tenantAccess('tenant-admin'),
  },
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (typeof data?.email === 'string') data.email = data.email.trim().toLowerCase() || null
        return data
      },
    ],
    beforeChange: [
      enforceTenant('tenant-admin'),
      async ({ data, originalDoc, req }) => {
        if (!data.resources?.length) return data
        const ids = new Set((data.resources as unknown[]).map(getRelationshipID))
        const { totalDocs } = await req.payload.count({
          collection: 'resources', req,
          where: { tenant: { equals: getRelationshipID(data.tenant ?? originalDoc?.tenant) }, id: { in: [...ids] } },
        })
        if (totalDocs !== ids.size) {
          throw new APIError('Resources must belong to this organization.', 400, undefined, true)
        }
        return data
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        const photo = getRelationshipID(doc.photo)
        if (photo) await req.payload.delete({ collection: 'employee-photos', id: photo, req })
      },
    ],
  },
  fields: [
    { name: 'name', label: { en: 'Name', uk: 'Ім’я' }, type: 'text', required: true },
    { name: 'position', label: { en: 'Position', uk: 'Посада' }, type: 'text' },
    { name: 'phone', label: { en: 'Phone', uk: 'Телефон' }, type: 'text', access: { read: readContact } },
    { name: 'email', type: 'email', access: { read: readContact }, admin: { description: {
      en: 'The same email as the workspace sign-in shows that this person has access.',
      uk: 'Якщо email збігається з адресою для входу в кабінет, видно, що людина має доступ.',
    } } },
    { name: 'resources', label: { en: 'Resources', uk: 'Ресурси' }, type: 'relationship', relationTo: 'resources', hasMany: true },
    {
      name: 'photo', label: { en: 'Photo', uk: 'Фото' }, type: 'relationship', relationTo: 'employee-photos',
      admin: { readOnly: true, description: { en: 'Changed in the workspace.', uk: 'Змінюється в кабінеті.' } },
    },
    { name: 'active', label: { en: 'Works here', uk: 'Працює' }, type: 'checkbox', defaultValue: true },
  ],
  timestamps: true,
}

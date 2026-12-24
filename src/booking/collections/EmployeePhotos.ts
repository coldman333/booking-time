import path from 'path'
import type { CollectionConfig } from 'payload'
import { fileURLToPath } from 'url'

import { enforceTenant, tenantAccess, tenantCreate } from '@/access/tenantAccess'
import { EMPLOYEE_PHOTO_COLLECTION_SLUG } from '../types'

const manage = tenantAccess('tenant-admin')

/** Photos for the workspace. They stay apart from the media library, whose files are public on the site. */
export const EmployeePhotos: CollectionConfig = {
  slug: EMPLOYEE_PHOTO_COLLECTION_SLUG,
  admin: { hidden: true },
  access: { read: manage, create: tenantCreate('tenant-admin'), update: manage, delete: manage },
  hooks: { beforeChange: [enforceTenant('tenant-admin')] },
  fields: [],
  upload: {
    staticDir: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../.site-media/employees'),
    mimeTypes: ['image/webp'],
    crop: false,
    focalPoint: false,
  },
}

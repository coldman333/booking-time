import { APIError, type Access, type CollectionBeforeChangeHook, type Field, type PayloadRequest } from 'payload'

import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import { getActiveTenantIDs, getRelationshipID, isSuperAdmin } from '@/access/tenantAccess'

export const platformContent = { tenant: { exists: false } } as const

export function getTenantPreviewPageID(req: PayloadRequest) {
  const preview = req.context.tenantPreviewPage
  if (preview && typeof preview === 'object' && 'id' in preview && typeof preview.id === 'number' &&
    'locale' in preview && preview.locale === req.locale) return preview.id
}

export const siteTenantField: Field = {
  name: 'tenant',
  type: 'relationship',
  relationTo: 'tenants',
  index: true,
  admin: { position: 'sidebar', allowCreate: false, allowEdit: false },
}

export const readSiteContent = (pages: boolean): Access => async ({ req }) => {
  const tenant = await resolvePublicTenant(req)
  if (tenant) {
    const scope = { tenant: { equals: tenant.id } }
    if (!pages) return scope
    const previewID = getTenantPreviewPageID(req)
    if (req.locale === 'all') return false
    return previewID !== undefined
      ? { ...scope, id: { equals: previewID } }
      : { ...scope, _status: { equals: 'published' } }
  }

  if (isSuperAdmin(req.user)) return true
  const ids = await getActiveTenantIDs(req, 'tenant-admin')
  if (ids.length) return { tenant: { in: ids } }
  if (pages && req.locale === 'all') return false
  return pages ? { ...platformContent, _status: { equals: 'published' } } : platformContent
}

export const keepSiteOwner: CollectionBeforeChangeHook = async ({ data, originalDoc, operation, req }) => {
  const previous = getRelationshipID(originalDoc?.tenant)
  const tenant = data.tenant === undefined ? previous : getRelationshipID(data.tenant)
  if (operation === 'update' && previous !== tenant) {
    throw new APIError('The organization cannot be changed.', 400)
  }
  if (req.user && !isSuperAdmin(req.user)) {
    if (!tenant || !(await getActiveTenantIDs(req, 'tenant-admin')).includes(tenant)) {
      throw new APIError('Organization access denied.', 403)
    }
  }
  return data
}

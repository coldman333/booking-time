import type { PostgresAdapter } from '@payloadcms/db-postgres'
import { APIError, type Access, type CollectionBeforeChangeHook, type PayloadRequest } from 'payload'

import { getRelationshipID } from '@/utilities/relationshipID'

export { getRelationshipID }

export type TenantRole = 'tenant-admin' | 'staff'

type TenantUser = {
  collection?: string
  roles?: string[] | null
  tenants?: { tenant: unknown; roles?: TenantRole[] | null }[] | null
}

export function isSuperAdmin(user: TenantUser | null | undefined): boolean {
  return (!user?.collection || user.collection === 'users') && Boolean(user?.roles?.includes('super-admin'))
}

export function getTenantIDs(user: TenantUser | null | undefined, role?: TenantRole): number[] {
  if (user?.collection && user.collection !== 'users') return []
  return (user?.tenants ?? []).flatMap((membership) => {
    const id = getRelationshipID(membership.tenant)
    const roles = membership.roles ?? []
    return id && (role ? roles.includes(role) : roles.length > 0) ? [id] : []
  })
}

/** Billing and other organization settings are closed to staff. */
export function canManageTenant(user: TenantUser | null | undefined, tenantId: number): boolean {
  return isSuperAdmin(user) || getTenantIDs(user, 'tenant-admin').includes(tenantId)
}

export async function findActiveTenant(req: Pick<PayloadRequest, 'payload'>, slug: string) {
  const { docs } = await req.payload.find({
    collection: 'tenants',
    depth: 0,
    limit: 1,
    where: { slug: { equals: slug }, status: { equals: 'active' } },
  })
  return docs[0]
}

export async function getActiveTenantIDs(
  req: Pick<PayloadRequest, 'payload' | 'user'>,
  role?: TenantRole,
): Promise<number[]> {
  const ids = getTenantIDs(req.user, role)
  if (!ids.length) return []

  const { docs } = await req.payload.find({
    collection: 'tenants',
    depth: 0,
    pagination: false,
    where: { id: { in: ids }, status: { equals: 'active' } },
  })
  return docs.map(({ id }) => id)
}

export const tenantAccess =
  (role?: TenantRole): Access =>
  async ({ req }) => {
    if (isSuperAdmin(req.user)) return true

    const ids = await getActiveTenantIDs(req, role)
    return ids.length ? { tenant: { in: ids } } : false
  }

export const tenantCreate =
  (role?: TenantRole): Access =>
  async ({ req }) =>
    isSuperAdmin(req.user) || (await getActiveTenantIDs(req, role)).length > 0

export function enforceTenant(
  role?: TenantRole,
  relationships: ('resource' | 'customer')[] = [],
): CollectionBeforeChangeHook {
  return async ({ data, originalDoc, operation, req }) => {
    const tenant = getRelationshipID(data.tenant ?? originalDoc?.tenant)
    if (!tenant) throw new APIError('A tenant is required.', 400)
    if (operation === 'update' && tenant !== getRelationshipID(originalDoc?.tenant)) {
      throw new APIError('The tenant cannot be changed.', 400)
    }
    if (req.user && !isSuperAdmin(req.user)) {
      const allowed = await getActiveTenantIDs(req, role)
      if (!allowed.includes(tenant)) throw new APIError('Tenant access denied.', 403)
    }
    for (const name of relationships) {
      const id = getRelationshipID(data[name] ?? originalDoc?.[name])
      if (!id) throw new APIError(`A ${name} is required.`, 400)
      const doc = await req.payload.findByID({
        collection: name === 'resource' ? 'resources' : 'customers',
        id,
        depth: 0,
        disableErrors: true,
        req,
        select: { tenant: true },
      })
      if (getRelationshipID(doc?.tenant) !== tenant) {
        throw new APIError(`The ${name} must belong to the same tenant.`, 400)
      }
    }
    return data
  }
}

export const superAdminOnly: Access = ({ req }) => isSuperAdmin(req.user)

export async function requireTransaction(req: PayloadRequest) {
  const transactionID = await req.transactionID
  const adapter = req.payload.db as unknown as PostgresAdapter
  const session = transactionID ? adapter.sessions[transactionID] : undefined
  if (!session) throw new APIError('This operation requires a database transaction.', 500)
  return session.db
}

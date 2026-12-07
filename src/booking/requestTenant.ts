import { getTenantFromCookie } from '@payloadcms/plugin-multi-tenant/utilities'
import { sql } from '@payloadcms/db-postgres'
import { APIError, commitTransaction, createLocalReq, initTransaction, killTransaction } from 'payload'
import type { Payload, PayloadRequest } from 'payload'

import { getAdminHost, getBookingBaseDomain, isServiceHost, normalizeHost } from './hosts'
import { findActiveTenant, getTenantIDs, isSuperAdmin, requireTransaction } from './tenantAccess'

type BookingTenantRequest = Pick<PayloadRequest, 'headers' | 'payload' | 'user'>

export async function resolvePublicTenant(
  req: Pick<BookingTenantRequest, 'headers' | 'payload'>,
): Promise<{ id: number; name: string; slug: string } | null> {
  const host = normalizeHost(req.headers.get('host'))
  if (!host || isServiceHost(host)) return null

  const base = getBookingBaseDomain()
  if (base && host.endsWith(`.${base}`)) {
    const slug = host.slice(0, -(base.length + 1))
    if (slug.includes('.')) return null

    const tenant = await findActiveTenant(req, slug)
    return tenant ? { id: tenant.id, name: tenant.name, slug: tenant.slug } : null
  }

  if (host === base) return null

  const { docs: [tenant] } = await req.payload.find({
    collection: 'tenants',
    where: {
      customDomain: { equals: host },
      customDomainStatus: { equals: 'verified' },
      status: { equals: 'active' },
    },
    depth: 0,
    limit: 1,
    select: { name: true, slug: true },
    overrideAccess: true,
  })
  return tenant ? { id: tenant.id, name: tenant.name, slug: tenant.slug } : null
}

export const getPublicBookingTenant = async (
  req: BookingTenantRequest,
): Promise<{ tenantId: number; staff: false } | null> => {
  const tenant = await resolvePublicTenant(req)
  return tenant ? { tenantId: tenant.id, staff: false } : null
}

export const getBookingTenant = async (
  req: BookingTenantRequest,
): Promise<{ tenantId: number; staff: boolean } | null> => {
  const host = normalizeHost(req.headers.get('host'))
  if (!host || host !== getAdminHost()) return getPublicBookingTenant(req)

  const tenantId = getTenantFromCookie(req.headers, 'number')
  if (!req.user || typeof tenantId !== 'number' || !Number.isSafeInteger(tenantId) || tenantId < 1) return null
  if (!isSuperAdmin(req.user) && !getTenantIDs(req.user).includes(tenantId)) return null

  const tenants = await req.payload.find({
    collection: 'tenants',
    where: { id: { equals: tenantId }, status: { equals: 'active' } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
  })
  return tenants.docs.length ? { tenantId, staff: true } : null
}

export async function withBookingTenantTransaction<T>(
  payload: Payload,
  tenantId: number,
  operation: (req: PayloadRequest) => Promise<T>,
  staffRequest?: BookingTenantRequest,
): Promise<T> {
  const req = await createLocalReq(staffRequest ? {
    user: staffRequest.user ?? undefined,
    req: { headers: staffRequest.headers },
  } : {}, payload)
  await initTransaction(req)
  try {
    const transaction = await requireTransaction(req)
    // Keep concurrent tenant operations from changing between the checks and writes.
    const { rows } = await transaction.execute(
      sql`SELECT id FROM tenants WHERE id = ${tenantId} AND status = 'active' FOR UPDATE`,
    )
    if (!rows.length) throw new APIError('Tenant not found.', 404)

    const result = await operation(req)
    await commitTransaction(req)
    return result
  } catch (err) {
    await killTransaction(req)
    throw err
  }
}

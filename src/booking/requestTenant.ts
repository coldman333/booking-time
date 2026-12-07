import { getTenantFromCookie } from '@payloadcms/plugin-multi-tenant/utilities'
import { sql } from '@payloadcms/db-postgres'
import { APIError, commitTransaction, createLocalReq, initTransaction, killTransaction } from 'payload'
import type { Payload, PayloadRequest } from 'payload'

import { findActiveTenant, getTenantIDs, isSuperAdmin, requireTransaction } from './tenantAccess'

type BookingTenantRequest = Pick<PayloadRequest, 'headers' | 'payload' | 'user'>

const hostnamePattern = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/

const normalizeHost = (value: string | null | undefined): string | null => {
  const hostname = value?.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')
  return hostname && hostnamePattern.test(hostname) ? hostname : null
}

const getAdminHost = (): string | null => {
  if (process.env.BOOKING_ADMIN_HOST) return normalizeHost(process.env.BOOKING_ADMIN_HOST)
  try {
    return normalizeHost(new URL(process.env.NEXT_PUBLIC_SERVER_URL ?? '').hostname)
  } catch {
    return null
  }
}

export const getPublicBookingTenant = async (
  req: BookingTenantRequest,
): Promise<{ tenantId: number; staff: false } | null> => {
  const host = normalizeHost(req.headers.get('host'))
  const base = normalizeHost(process.env.BOOKING_BASE_DOMAIN)
  if (!host || !base || host === getAdminHost() || !host.endsWith(`.${base}`)) return null

  const slug = host.slice(0, -(base.length + 1))
  if (slug.includes('.')) return null

  const tenant = await findActiveTenant(req, slug)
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

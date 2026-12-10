import type { PayloadRequest } from 'payload'

import { findActiveTenant } from '@/access/tenantAccess'
import type { Tenant } from '@/payload-types'

import { getBookingBaseDomain, isServiceHost, normalizeHost } from './hosts'

export type PublicTenant = Pick<Tenant, 'id' | 'name' | 'slug' | 'customDomain' | 'customDomainStatus' | 'currency' | 'timeZone'>

export async function resolvePublicTenant(
  req: Pick<PayloadRequest, 'headers' | 'payload'>,
): Promise<PublicTenant | null> {
  const host = normalizeHost(req.headers.get('host'))
  if (!host || isServiceHost(host)) return null

  const base = getBookingBaseDomain()
  if (base && host.endsWith(`.${base}`)) {
    const slug = host.slice(0, -(base.length + 1))
    if (slug.includes('.')) return null

    const tenant = await findActiveTenant(req, slug)
    return tenant ?? null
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
    select: { name: true, slug: true, customDomain: true, customDomainStatus: true, currency: true, timeZone: true },
    overrideAccess: true,
  })
  return tenant ?? null
}

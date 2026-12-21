import type { Tenant } from '@/payload-types'
import { getBookingBaseDomain } from './hosts'
import { getServerSideURL } from '@/utilities/getURL'

type DomainFields = Pick<Tenant, 'slug' | 'customDomain' | 'customDomainStatus'>

export function getTenantSiteOrigin(tenant: DomainFields): URL | null {
  if (tenant.customDomain && tenant.customDomainStatus === 'verified') {
    return new URL(`https://${tenant.customDomain}`)
  }

  const baseDomain = getBookingBaseDomain()
  if (!baseDomain) return null

  const platformURL = new URL(getServerSideURL())
  const port = platformURL.port ? `:${platformURL.port}` : ''
  return new URL(`${platformURL.protocol}//${tenant.slug}.${baseDomain}${port}`)
}

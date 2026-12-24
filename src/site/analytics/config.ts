import { getBookingBaseDomain, getPlatformHost } from '@/site/hosts'

/** Tenants BookTime runs itself. Only these send visits to our counter; a customer's site never does. */
export const demoTenantSlugs: readonly string[] = [
  'demo-barbershop',
  'demo-nails',
  'demo-tire-service',
]

export function getDemoSlug(tenant?: { slug: string } | null): string | undefined {
  return tenant && demoTenantSlugs.includes(tenant.slug) ? tenant.slug : undefined
}

/**
 * Judged by the addresses of the deployment, not of the request,
 * so a customer's own "staging.example.com" on production is not mistaken for ours.
 */
export function isStagingDeployment(): boolean {
  return [getPlatformHost(), getBookingBaseDomain()].some((host) => host?.split('.').includes('staging'))
}

export function getTrackerConfig(): { websiteId: string; src: string } | null {
  const websiteId = process.env.UMAMI_WEBSITE_ID?.trim()
  const src = process.env.UMAMI_SCRIPT_URL?.trim() || 'https://cloud.umami.is/script.js'
  if (!websiteId || !/^[0-9a-f-]{36}$/i.test(websiteId) || !src.startsWith('https://') || isStagingDeployment()) return null
  return { websiteId, src }
}

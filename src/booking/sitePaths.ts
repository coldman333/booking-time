export const tenantSitePrefix = 'tenant-sites'
export const tenantRouteHeader = 'x-booking-site-route'
export const tenantLanguageHeader = 'x-booking-site-language'
export const defaultTenantLanguage = 'uk'

export function isTenantLanguage(value?: string | null): value is 'uk' | 'en' {
  return value === 'uk' || value === 'en'
}

export function isReservedSiteSegment(segment: string): boolean {
  return ['api', 'auth', 'login', 'admin', tenantSitePrefix].includes(segment.toLowerCase())
}

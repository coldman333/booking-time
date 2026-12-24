export const tenantSitePrefix = 'tenant-sites'
export const tenantRouteHeader = 'x-booking-site-route'
export const tenantLanguageHeader = 'x-booking-site-language'
export const defaultTenantLanguage = 'uk'
export const tenantPreviewPath = '/tenant-preview'
export const tenantSitemapPath = '/tenant-sitemap.xml'
export const workspaceRootPath = '/workspace'
export const workspaceCalendarPath = '/workspace/calendar'
export const workspaceLoginPagePath = '/workspace/login'
export const workspaceSettingsPath = '/workspace/settings'
export const workspaceSections = ['customers', 'services', 'resources', 'staff'] as const
export type WorkspaceSection = (typeof workspaceSections)[number]
export const workspaceSectionPath = (section: WorkspaceSection) => `${workspaceRootPath}/${section}`
export const monobankWebhookPath = '/api/billing/monobank'
export const workspaceHeader = 'x-booking-workspace'
export const tenantLanguages = ['uk', 'en'] as const
export type TenantLanguage = (typeof tenantLanguages)[number]

export function isTenantLanguage(value?: unknown): value is TenantLanguage {
  return value === 'uk' || value === 'en'
}

export function isReservedSiteSegment(segment: string): boolean {
  return ['api', 'auth', 'login', 'admin', tenantSitePrefix, tenantPreviewPath.slice(1)].includes(segment.toLowerCase())
}

export function tenantPagePath(language: TenantLanguage, slug: string): string {
  const prefix = language === defaultTenantLanguage ? '' : `/${language}`
  return `${prefix}${slug === 'home' ? '' : `/${slug}`}` || '/'
}

export function tenantWorkspacePath(language: TenantLanguage): string {
  return language === defaultTenantLanguage ? workspaceCalendarPath : `/${language}${workspaceCalendarPath}`
}

export function tenantWorkspaceSettingsPath(language: TenantLanguage): string {
  return language === defaultTenantLanguage ? workspaceSettingsPath : `/${language}${workspaceSettingsPath}`
}

export function tenantWorkspaceSectionPath(language: TenantLanguage, section: WorkspaceSection): string {
  return `${language === defaultTenantLanguage ? '' : `/${language}`}${workspaceSectionPath(section)}`
}

export function tenantWorkspaceLoginPath(language: TenantLanguage, failed = false): string {
  const path = language === defaultTenantLanguage ? workspaceLoginPagePath : `/${language}${workspaceLoginPagePath}`
  return failed ? `${path}?error=sign-in` : path
}

export const platformPageLanguageHeader = 'x-booking-platform-language'

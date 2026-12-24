import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'

import { canManageTenant } from '@/access/tenantAccess'
import { LiveCalendarWorkspace } from '@/booking/workspace/CalendarWorkspace'
import { TelegramConnect } from '@/booking/workspace/TelegramConnect'
import { OrganizationSelector } from '@/booking/workspace/OrganizationSelector'
import { getWorkspaceClock } from '@/booking/workspace/workspaceClock'
import {
  authenticateWorkspace, isWorkspaceHost, workspaceCookieName, workspaceLinks, workspaceLoginPath, workspacePath,
  workspacePlatformSettingsPath, workspaceTenants, workspaceTenantSlug,
} from '@/booking/workspace/session'
import { defaultTenantLanguage, isTenantLanguage, workspaceCalendarPath } from '@/site/sitePaths'
import { telegramStartURL } from '@/telegram/config'

export const metadata: Metadata = {
  title: 'BookTime · Workspace',
  robots: { index: false, follow: false },
}

type PageProps = { searchParams: Promise<{ tenant?: string | string[]; lang?: string | string[] }> }

export default async function WorkspaceCalendarPage({ searchParams }: PageProps) {
  const requestHeaders = await headers()
  if (!isWorkspaceHost(requestHeaders)) notFound()

  const params = await searchParams
  const language = isTenantLanguage(params.lang) ? params.lang : defaultTenantLanguage
  const requestedTenant = workspaceTenantSlug(params.tenant)
  if (params.tenant !== undefined && !requestedTenant) notFound()

  const session = await authenticateWorkspace(requestHeaders, (await cookies()).get(workspaceCookieName('session'))?.value)
  if (!session) redirect(workspaceLoginPath(language, requestedTenant))

  const organizations = await workspaceTenants(session.req)
  const tenant = requestedTenant ? organizations.find(({ slug }) => slug === requestedTenant) : organizations[0]
  if (!tenant) notFound()
  if (!requestedTenant) redirect(workspacePath(language, tenant.slug))

  const timeZone = tenant.timeZone ?? 'Europe/Kyiv'

  return (
    <LiveCalendarWorkspace
      key={tenant.slug}
      language={language}
      tenant={{ slug: tenant.slug, name: tenant.name, timeZone }}
      initialClock={getWorkspaceClock(timeZone)}
      organizationSelector={(
        <OrganizationSelector language={language} organizations={organizations} current={tenant.slug} action={workspaceCalendarPath}>
          {telegramStartURL('') && <TelegramConnect language={language} tenant={tenant.slug} />}
        </OrganizationSelector>
      )}
      scheduleHref={workspacePath(language, tenant.slug)}
      settingsHref={canManageTenant(session.req.user, tenant.id) ? workspacePlatformSettingsPath(language, tenant.slug) : undefined}
      links={workspaceLinks(language, canManageTenant(session.req.user, tenant.id), tenant.slug)}
    />
  )
}

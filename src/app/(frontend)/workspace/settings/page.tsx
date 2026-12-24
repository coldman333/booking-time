import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'

import { canManageTenant } from '@/access/tenantAccess'
import { BillingSettings } from '@/booking/workspace/BillingSettings'
import { OrganizationSelector } from '@/booking/workspace/OrganizationSelector'
import {
  authenticateWorkspace, isWorkspaceHost, workspaceCookieName, workspaceLinks, workspaceLoginPath, workspacePath,
  workspacePlatformSettingsPath, workspaceTenants, workspaceTenantSlug,
} from '@/booking/workspace/session'
import { SettingsWorkspace } from '@/booking/workspace/SettingsWorkspace'
import { defaultTenantLanguage, isTenantLanguage, workspaceSettingsPath } from '@/site/sitePaths'

export const metadata: Metadata = {
  title: 'BookTime · Workspace',
  robots: { index: false, follow: false },
}

type PageProps = { searchParams: Promise<{ tenant?: string | string[]; lang?: string | string[] }> }

export default async function WorkspaceSettingsPage({ searchParams }: PageProps) {
  const requestHeaders = await headers()
  if (!isWorkspaceHost(requestHeaders)) notFound()

  const params = await searchParams
  const language = isTenantLanguage(params.lang) ? params.lang : defaultTenantLanguage
  const requestedTenant = workspaceTenantSlug(params.tenant)
  if (params.tenant !== undefined && !requestedTenant) notFound()

  const session = await authenticateWorkspace(requestHeaders, (await cookies()).get(workspaceCookieName('session'))?.value)
  if (!session) redirect(workspaceLoginPath(language, requestedTenant))

  const { user, payload } = session.req
  const organizations = (await workspaceTenants(session.req)).filter(({ id }) => canManageTenant(user, id))
  const tenant = requestedTenant ? organizations.find(({ slug }) => slug === requestedTenant) : organizations[0]
  if (!tenant || !user) notFound()
  const settingsHref = workspacePlatformSettingsPath(language, tenant.slug)
  if (!requestedTenant) redirect(settingsHref)

  return (
    <SettingsWorkspace
      key={tenant.slug}
      language={language}
      scheduleHref={workspacePath(language, tenant.slug)}
      settingsHref={settingsHref}
      links={workspaceLinks(language, true, tenant.slug)}
      organizationSelector={<OrganizationSelector language={language} organizations={organizations} current={tenant.slug} action={workspaceSettingsPath} />}
    >
      <BillingSettings payload={payload} tenant={tenant} email={user.email} language={language} />
    </SettingsWorkspace>
  )
}

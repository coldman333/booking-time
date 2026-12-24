import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'

import { canManageTenant } from '@/access/tenantAccess'
import { ManageSection, manageTitle } from '@/booking/workspace/ManageSection'
import { OrganizationSelector } from '@/booking/workspace/OrganizationSelector'
import {
  authenticateWorkspace, isWorkspaceHost, workspaceCookieName, workspaceLinks, workspaceLoginPath, workspacePath,
  workspacePlatformSettingsPath, workspaceTenants, workspaceTenantSlug,
} from '@/booking/workspace/session'
import { SettingsWorkspace } from '@/booking/workspace/SettingsWorkspace'
import { defaultTenantLanguage, isTenantLanguage, workspaceSectionPath, workspaceSections } from '@/site/sitePaths'

export const metadata: Metadata = {
  title: 'BookTime · Workspace',
  robots: { index: false, follow: false },
}

type PageProps = {
  params: Promise<{ section: string }>
  searchParams: Promise<{ tenant?: string | string[]; lang?: string | string[] }>
}

export default async function WorkspaceSectionPage({ params, searchParams }: PageProps) {
  const { section: requestedSection } = await params
  const section = workspaceSections.find((name) => name === requestedSection)
  const requestHeaders = await headers()
  if (!section || !isWorkspaceHost(requestHeaders)) notFound()

  const query = await searchParams
  const language = isTenantLanguage(query.lang) ? query.lang : defaultTenantLanguage
  const requestedTenant = workspaceTenantSlug(query.tenant)
  if (query.tenant !== undefined && !requestedTenant) notFound()

  const session = await authenticateWorkspace(requestHeaders, (await cookies()).get(workspaceCookieName('session'))?.value)
  if (!session) redirect(workspaceLoginPath(language, requestedTenant))

  const { user } = session.req
  const path = workspaceSectionPath(section)
  // Every member of the team works with customers; the other pages belong to administrators.
  const organizations = (await workspaceTenants(session.req)).filter(({ id }) => section === 'customers' || canManageTenant(user, id))
  const tenant = requestedTenant ? organizations.find(({ slug }) => slug === requestedTenant) : organizations[0]
  if (!tenant) notFound()
  if (!requestedTenant) redirect(workspacePath(language, tenant.slug, path))
  const manager = canManageTenant(user, tenant.id)

  return (
    <SettingsWorkspace
      key={tenant.slug}
      language={language}
      page={{ section, title: manageTitle(section, language) }}
      scheduleHref={workspacePath(language, tenant.slug)}
      settingsHref={manager ? workspacePlatformSettingsPath(language, tenant.slug) : undefined}
      links={workspaceLinks(language, manager, tenant.slug)}
      organizationSelector={<OrganizationSelector language={language} organizations={organizations} current={tenant.slug} action={path} />}
    >
      <ManageSection section={section} language={language} tenant={tenant} manager={manager} />
    </SettingsWorkspace>
  )
}

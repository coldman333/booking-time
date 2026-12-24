import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'

import { canManageTenant } from '@/access/tenantAccess'
import { ManageSection, manageTitle } from '@/booking/workspace/ManageSection'
import { openTenantWorkspace, workspaceCookieName, workspaceLinks } from '@/booking/workspace/session'
import { SettingsWorkspace } from '@/booking/workspace/SettingsWorkspace'
import { loadWorkspaceLogo } from '@/booking/workspace/workspaceLogo'
import { WorkspaceSignOut } from '@/booking/workspace/WorkspaceSignIn'
import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import {
  isTenantLanguage, tenantWorkspaceLoginPath, tenantWorkspacePath, tenantWorkspaceSettingsPath, workspaceSections,
} from '@/site/sitePaths'

type Props = { params: Promise<{ tenant: string; lang: string; section: string }> }

async function readParams({ params }: Props) {
  const { tenant, lang, section: requested } = await params
  const section = workspaceSections.find((name) => name === requested)
  if (!section || !isTenantLanguage(lang)) notFound()
  return { slug: tenant, lang, section }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { lang, section } = await readParams(props)
  return { title: `${manageTitle(section, lang)} · BookTime`, robots: { index: false, follow: false } }
}

export default async function TenantWorkspaceSectionPage(props: Props) {
  const { slug, lang, section } = await readParams(props)
  const payload = await getPayload({ config })
  const requestHeaders = await headers()
  const site = await resolvePublicTenant({ payload, headers: requestHeaders })
  if (!site || site.slug !== slug) notFound()

  const team = await openTenantWorkspace(requestHeaders, slug, (await cookies()).get(workspaceCookieName('session'))?.value)
  if (!team) redirect(tenantWorkspaceLoginPath(lang))
  const { tenant, req: { user } } = team
  const manager = canManageTenant(user, tenant.id)
  if (!manager && section !== 'customers') notFound()

  return (
    <SettingsWorkspace
      language={lang}
      logo={await loadWorkspaceLogo(payload, requestHeaders, site, lang)}
      page={{ section, title: manageTitle(section, lang) }}
      scheduleHref={tenantWorkspacePath(lang)}
      settingsHref={manager ? tenantWorkspaceSettingsPath(lang) : undefined}
      links={workspaceLinks(lang, manager)}
      organizationSelector={(
        <div className="flex flex-wrap items-center gap-2">
          <span>{tenant.name}</span>
          <WorkspaceSignOut language={lang} />
        </div>
      )}
    >
      <ManageSection section={section} language={lang} tenant={tenant} manager={manager} />
    </SettingsWorkspace>
  )
}

import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'

import { canManageTenant } from '@/access/tenantAccess'
import { BillingSettings } from '@/booking/workspace/BillingSettings'
import { openTenantWorkspace, workspaceCookieName, workspaceLinks } from '@/booking/workspace/session'
import { SettingsWorkspace } from '@/booking/workspace/SettingsWorkspace'
import { loadWorkspaceLogo } from '@/booking/workspace/workspaceLogo'
import { WorkspaceSignOut } from '@/booking/workspace/WorkspaceSignIn'
import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import {
  isTenantLanguage, tenantWorkspaceLoginPath, tenantWorkspacePath, tenantWorkspaceSettingsPath,
} from '@/site/sitePaths'

type Props = { params: Promise<{ tenant: string; lang: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  return {
    title: `${lang === 'en' ? 'Settings' : 'Налаштування'} · BookTime`,
    robots: { index: false, follow: false },
  }
}

export default async function TenantWorkspaceSettingsPage({ params }: Props) {
  const { tenant: slug, lang } = await params
  if (!isTenantLanguage(lang)) notFound()

  const payload = await getPayload({ config })
  const requestHeaders = await headers()
  const site = await resolvePublicTenant({ payload, headers: requestHeaders })
  if (!site || site.slug !== slug) notFound()

  const team = await openTenantWorkspace(requestHeaders, slug, (await cookies()).get(workspaceCookieName('session'))?.value)
  if (!team) redirect(tenantWorkspaceLoginPath(lang))
  const { tenant, req: { user } } = team
  if (!user || !canManageTenant(user, tenant.id)) notFound()

  return (
    <SettingsWorkspace
      language={lang}
      logo={await loadWorkspaceLogo(payload, requestHeaders, site, lang)}
      scheduleHref={tenantWorkspacePath(lang)}
      settingsHref={tenantWorkspaceSettingsPath(lang)}
      links={workspaceLinks(lang, true)}
      organizationSelector={(
        <div className="flex flex-wrap items-center gap-2">
          <span>{tenant.name}</span>
          <WorkspaceSignOut language={lang} />
        </div>
      )}
    >
      <BillingSettings payload={payload} tenant={tenant} email={user.email} language={lang} />
    </SettingsWorkspace>
  )
}

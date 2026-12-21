import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'

import { LiveCalendarWorkspace } from '@/booking/workspace/CalendarWorkspace'
import { getWorkspaceClock } from '@/booking/workspace/workspaceClock'
import {
  authenticateWorkspace, isWorkspaceHost, workspaceCookieName, workspaceLoginPath, workspacePath, workspaceTenants, workspaceTenantSlug,
} from '@/booking/workspace/session'
import { Button } from '@/components/ui/button'
import { defaultTenantLanguage, isTenantLanguage } from '@/site/sitePaths'

export const metadata: Metadata = {
  title: 'Booking Time · Workspace',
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

  const english = language === 'en'
  const timeZone = tenant.timeZone ?? 'Europe/Kyiv'
  const selector = (
    <div className="flex flex-wrap items-end gap-2">
      <form method="get" action="/workspace/calendar" className="flex items-end gap-2">
        <input type="hidden" name="lang" value={language} />
        <label className="grid gap-1 text-sm">
          {english ? 'Organization' : 'Організація'}
          <select className="h-9 max-w-64 rounded-md border bg-background px-2" name="tenant" defaultValue={tenant.slug}>
            {organizations.map(({ id, slug, name }) => <option key={id} value={slug}>{name}</option>)}
          </select>
        </label>
        {organizations.length > 1 && <Button type="submit" size="sm" variant="outline">{english ? 'Switch' : 'Перемкнути'}</Button>}
      </form>
      <form method="post" action="/api/workspace-auth/logout">
        <input type="hidden" name="lang" value={language} />
        <input type="hidden" name="tenant" value={tenant.slug} />
        <Button type="submit" size="sm" variant="ghost">{english ? 'Sign out' : 'Вийти'}</Button>
      </form>
    </div>
  )

  return (
    <LiveCalendarWorkspace
      key={tenant.slug}
      language={language}
      tenant={{ slug: tenant.slug, name: tenant.name, timeZone }}
      initialClock={getWorkspaceClock(timeZone)}
      organizationSelector={selector}
    />
  )
}

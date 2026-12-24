import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'

import { CalendarWorkspace, LiveCalendarWorkspace } from '@/booking/workspace/CalendarWorkspace'
import { getCatalogResources, loadCatalog } from '@/booking/catalog'
import { getDemoClock, type DemoCalendarData } from '@/booking/workspace/demoCalendar'
import { openTenantWorkspace, workspaceCookieName, workspaceLinks } from '@/booking/workspace/session'
import { loadWorkspaceLogo } from '@/booking/workspace/workspaceLogo'
import { getWorkspaceClock } from '@/booking/workspace/workspaceClock'
import { TelegramConnect } from '@/booking/workspace/TelegramConnect'
import { WorkspaceSignOut } from '@/booking/workspace/WorkspaceSignIn'
import { Button } from '@/components/ui/button'
import { canManageTenant } from '@/access/tenantAccess'
import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import { isTenantLanguage, tenantWorkspaceLoginPath, tenantWorkspaceSettingsPath } from '@/site/sitePaths'
import { telegramStartURL } from '@/telegram/config'

// These sites show a public calendar with sample visits until the team signs in; other sites ask for sign-in first.
const sampleCalendarTenants = new Set(['demo-barbershop'])

type Props = { params: Promise<{ tenant: string; lang: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  return {
    title: `${lang === 'en' ? 'Schedule' : 'Розклад'} · BookTime`,
    robots: { index: false, follow: false },
  }
}

export default async function WorkspaceCalendarPage({ params }: Props) {
  const { tenant: slug, lang } = await params
  if (!isTenantLanguage(lang)) notFound()

  const payload = await getPayload({ config })
  const requestHeaders = await headers()
  const tenant = await resolvePublicTenant({ payload, headers: requestHeaders })
  if (!tenant || tenant.slug !== slug) notFound()

  const token = (await cookies()).get(workspaceCookieName('session'))?.value
  const team = await openTenantWorkspace(requestHeaders, tenant.slug, token)
  if (!team && !sampleCalendarTenants.has(tenant.slug)) redirect(tenantWorkspaceLoginPath(lang))

  const logo = await loadWorkspaceLogo(payload, requestHeaders, tenant, lang)
  if (team) {
    const timeZone = team.tenant.timeZone ?? 'Europe/Kyiv'
    return (
      <LiveCalendarWorkspace
        language={lang}
        tenant={{ slug: team.tenant.slug, name: team.tenant.name, timeZone }}
        initialClock={getWorkspaceClock(timeZone)}
        logo={logo}
        settingsHref={canManageTenant(team.req.user, team.tenant.id) ? tenantWorkspaceSettingsPath(lang) : undefined}
        links={workspaceLinks(lang, canManageTenant(team.req.user, team.tenant.id))}
        organizationSelector={(
          <div className="flex flex-wrap items-center gap-2">
            <span>{team.tenant.name}</span>
            {telegramStartURL('') && <TelegramConnect language={lang} tenant={team.tenant.slug} />}
            <WorkspaceSignOut language={lang} />
          </div>
        )}
      />
    )
  }

  // Use the same tenant scope and public name projection as the booking resources endpoint.
  const [{ docs: resources }, catalog] = await Promise.all([
    payload.find({
      collection: 'resources',
      where: { tenant: { equals: tenant.id }, active: { equals: true } },
      select: { name: true },
      depth: 0,
      pagination: false,
      sort: 'name',
      overrideAccess: true,
    }),
    loadCatalog(payload, tenant.id, lang),
  ])
  const resourceIDs = new Set(resources.map(({ id }) => id))
  const demo: DemoCalendarData = {
    resources: resources.map(({ id, name }) => ({ id: String(id), name })),
    services: [...catalog.values()].flatMap((service) => {
      const eligible = getCatalogResources(service, catalog)?.filter((id) => resourceIDs.has(id))
      if (!service.bookable || service.price == null || !service.durationMinutes || !eligible?.length) return []
      return [{
        id: String(service.id), name: service.name, price: service.price,
        duration: service.durationMinutes, resourceIDs: eligible.map(String),
      }]
    }),
    currency: tenant.currency ?? 'UAH',
  }
  const initialClock = getDemoClock()
  const teamEntry = (
    <Button asChild size="sm" variant="outline">
      <a href={tenantWorkspaceLoginPath(lang)}>{lang === 'en' ? 'Team sign-in' : 'Вхід для команди'}</a>
    </Button>
  )

  return (
    <CalendarWorkspace key={tenant.id} demo={demo} language={lang} initialClock={initialClock} teamEntry={teamEntry} logo={logo} />
  )
}

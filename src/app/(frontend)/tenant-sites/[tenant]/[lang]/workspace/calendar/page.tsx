import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'

import { CalendarWorkspace } from '@/booking/workspace/CalendarWorkspace'
import { getCatalogResources, loadCatalog } from '@/booking/catalog'
import { getDemoClock, type DemoCalendarData } from '@/booking/workspace/demoCalendar'
import { workspaceOrigin, workspacePath } from '@/booking/workspace/session'
import { Media } from '@/components/Media'
import { Button } from '@/components/ui/button'
import { getRelationshipID } from '@/access/tenantAccess'
import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import { isTenantLanguage, tenantLanguages } from '@/site/sitePaths'

// These sites show a public calendar with sample visits; every other site opens its real one.
const sampleCalendarTenants = new Set(['demo-barbershop'])

type Props = { params: Promise<{ tenant: string; lang: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  return {
    title: `${lang === 'en' ? 'Schedule' : 'Розклад'} · Booking Time`,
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
  const teamCalendar = `${workspaceOrigin()}${workspacePath(lang, tenant.slug)}`
  if (!sampleCalendarTenants.has(tenant.slug)) redirect(teamCalendar)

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
      <a href={teamCalendar}>{lang === 'en' ? 'Team sign-in' : 'Вхід для команди'}</a>
    </Button>
  )

  for (const locale of [lang, ...tenantLanguages.filter((language) => language !== lang)]) {
    const { docs: [home] } = await payload.find({
      collection: 'pages',
      req: { headers: new Headers(requestHeaders) },
      where: {
        tenant: { equals: tenant.id },
        slug: { equals: 'home' },
        _status: { equals: 'published' },
      },
      locale,
      fallbackLocale: false,
      draft: false,
      overrideAccess: false,
      select: { brand: true },
      limit: 1,
      depth: 1,
    })
    const logo = home?.brand?.logo
    if (logo && typeof logo === 'object' && logo.url && getRelationshipID(logo.tenant) === tenant.id) {
      return (
        <CalendarWorkspace
          key={tenant.id}
          demo={demo}
          language={lang}
          initialClock={initialClock}
          teamEntry={teamEntry}
          logo={<Media resource={logo} alt={tenant.name} priority />}
        />
      )
    }
  }

  return <CalendarWorkspace key={tenant.id} demo={demo} language={lang} initialClock={initialClock} teamEntry={teamEntry} />
}

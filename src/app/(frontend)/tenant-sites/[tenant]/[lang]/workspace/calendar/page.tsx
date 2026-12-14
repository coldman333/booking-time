import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'

import { CalendarWorkspace } from '@/booking/workspace/CalendarWorkspace'
import { getDemoClock } from '@/booking/workspace/demoCalendar'
import { Media } from '@/components/Media'
import { getRelationshipID } from '@/access/tenantAccess'
import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import { isTenantLanguage, tenantLanguages } from '@/site/sitePaths'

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

  const initialClock = getDemoClock()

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
          language={lang}
          initialClock={initialClock}
          logo={<Media resource={logo} alt={tenant.name} priority />}
        />
      )
    }
  }

  return <CalendarWorkspace language={lang} initialClock={initialClock} />
}

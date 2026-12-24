import type { Payload } from 'payload'

import { getRelationshipID } from '@/access/tenantAccess'
import { Media } from '@/components/Media'
import type { PublicTenant } from '@/site/resolvePublicTenant'
import { tenantLanguages, type TenantLanguage } from '@/site/sitePaths'

export async function loadWorkspaceLogo(payload: Payload, requestHeaders: Headers, tenant: PublicTenant, lang: TenantLanguage) {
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
      return <Media resource={logo} alt={tenant.name} priority />
    }
  }
  return undefined
}

import config from '@payload-config'
import { getServerSideSitemap } from 'next-sitemap'
import { getPayload } from 'payload'

import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import { tenantLanguages, tenantPagePath } from '@/site/sitePaths'
import { getTenantSiteOrigin } from '@/site/tenantSiteURL'

export async function GET(request: Request) {
  const payload = await getPayload({ config })
  const tenant = await resolvePublicTenant({ headers: request.headers, payload })
  const origin = tenant && getTenantSiteOrigin(tenant)
  if (!tenant || !origin) return new Response(null, { status: 404 })

  const pages = await Promise.all(tenantLanguages.map(async (locale) => {
    const { docs } = await payload.find({
      collection: 'pages',
      locale,
      fallbackLocale: false,
      draft: false,
      depth: 0,
      pagination: false,
      overrideAccess: false,
      req: { headers: request.headers },
      where: { tenant: { equals: tenant.id }, _status: { equals: 'published' } },
      select: { slug: true, updatedAt: true },
    })

    return docs.map(({ slug, updatedAt }) => ({
      loc: new URL(tenantPagePath(locale, slug), origin).href,
      lastmod: updatedAt,
    }))
  }))

  return getServerSideSitemap(pages.flat(), { 'Cache-Control': 'private, no-store' })
}

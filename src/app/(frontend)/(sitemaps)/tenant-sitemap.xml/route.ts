import config from '@payload-config'
import { getServerSideSitemap } from 'next-sitemap'
import { getPayload } from 'payload'

import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import { tenantPagePath } from '@/site/sitePaths'
import { getTenantSiteOrigin } from '@/site/tenantSiteURL'

export async function GET(request: Request) {
  const payload = await getPayload({ config })
  const tenant = await resolvePublicTenant({ headers: request.headers, payload })
  const origin = tenant && getTenantSiteOrigin(tenant)
  if (!tenant || !origin) return new Response(null, { status: 404 })

  const { docs } = await payload.find({
    collection: 'pages',
    draft: false,
    depth: 0,
    pagination: false,
    overrideAccess: false,
    req: { headers: request.headers },
    where: { tenant: { equals: tenant.id }, _status: { equals: 'published' } },
    select: { language: true, slug: true, updatedAt: true },
  })

  return getServerSideSitemap(docs.map((page) => ({
    loc: new URL(tenantPagePath(page.language ?? 'uk', page.slug), origin).href,
    lastmod: page.updatedAt,
  })), { 'Cache-Control': 'private, no-store' })
}

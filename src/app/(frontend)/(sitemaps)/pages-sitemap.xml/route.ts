import { platformContent } from '@/access/siteAccess'
import { getServerSideSitemap } from 'next-sitemap'
import { getPayload } from 'payload'
import config from '@payload-config'
import { unstable_cache } from 'next/cache'
import { getServerSideURL } from '@/utilities/getURL'
import { tenantLanguages } from '@/site/sitePaths'

const getPagesSitemap = unstable_cache(
  async () => {
    const payload = await getPayload({ config })
    const SITE_URL = getServerSideURL()

    const findPages = (locale: 'uk' | 'en') => payload.find({
      collection: 'pages',
      locale,
      fallbackLocale: false,
      overrideAccess: false,
      draft: false,
      depth: 0,
      limit: 1000,
      pagination: false,
      where: { ...platformContent, _status: { equals: 'published' } },
      select: { slug: true, updatedAt: true, layout: true },
    })
    const localizedPages = await Promise.all(tenantLanguages.map(async (locale) => {
      const { docs } = await findPages(locale)
      return docs.filter((page) => page.slug && (locale === 'uk' || page.layout?.length))
        .map(({ slug, updatedAt }) => ({
          loc: new URL(locale === 'en' ? `/en/${slug}` : slug === 'home' ? '/' : `/${slug}`, SITE_URL).href,
          lastmod: updatedAt,
        }))
    }))

    const dateFallback = new Date().toISOString()

    const defaultSitemap = [
      {
        loc: `${SITE_URL}/search`,
        lastmod: dateFallback,
      },
      {
        loc: `${SITE_URL}/posts`,
        lastmod: dateFallback,
      },
    ]

    return [...defaultSitemap, ...localizedPages.flat()]
  },
  ['pages-sitemap'],
  {
    tags: ['pages-sitemap'],
  },
)

export async function GET() {
  const sitemap = await getPagesSitemap()

  return getServerSideSitemap(sitemap)
}

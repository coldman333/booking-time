import { platformContent } from '@/access/siteAccess'
import { getServerSideSitemap } from 'next-sitemap'
import { getPayload } from 'payload'
import config from '@payload-config'
import { unstable_cache } from 'next/cache'
import { getServerSideURL } from '@/utilities/getURL'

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
    const [ukPages, enPages] = await Promise.all([findPages('uk'), findPages('en')])
    const englishSlugs = new Set(enPages.docs.filter((page) => page.layout?.length).map(({ slug }) => slug))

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

    const sitemap = ukPages.docs
      ? ukPages.docs
          .filter((page) => Boolean(page?.slug))
          .flatMap((page) => {
            const lastmod = page.updatedAt || dateFallback
            const loc = page.slug === 'home' ? `${SITE_URL}/` : `${SITE_URL}/${page.slug}`
            return englishSlugs.has(page.slug)
              ? [{ loc, lastmod }, { loc: `${SITE_URL}/en/${page.slug}`, lastmod }]
              : [{ loc, lastmod }]
          })
      : []

    return [...defaultSitemap, ...sitemap]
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

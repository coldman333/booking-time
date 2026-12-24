import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { Mail, MapPin, Phone } from 'lucide-react'
import { getPayload } from 'payload'
import { cache, type CSSProperties } from 'react'
import config from '@payload-config'

import { getDemoSlug } from '@/site/analytics/config'
import { Tracker } from '@/site/analytics/Tracker'
import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import { isTenantLanguage, tenantLanguages, tenantPagePath, type TenantLanguage } from '@/site/sitePaths'
import { tenantPreviewCookie, verifyTenantPreview } from '@/site/tenantPreview'
import { getTenantSiteOrigin } from '@/site/tenantSiteURL'
import { RenderBlocks } from '@/blocks/RenderBlocks'
import { Media } from '@/components/Media'
import { RenderHero } from '@/heros/RenderHero'
import { tenantThemes } from '@/site/themes/tenantThemes'
import { cn } from '@/utilities/ui'

type Props = { params: Promise<{ tenant: string; lang: string; slug: string }> }

const getSitePage = cache(async (tenantSlug: string, language: string, slug: string) => {
  if (!isTenantLanguage(language)) notFound()

  const payload = await getPayload({ config })
  const requestHeaders = await headers()
  const tenant = await resolvePublicTenant({ headers: requestHeaders, payload })
  if (!tenant || tenant.slug !== tenantSlug) notFound()
  const origin = getTenantSiteOrigin(tenant)
  if (!origin) notFound()

  const token = (await cookies()).get(tenantPreviewCookie)?.value
  const claims = token && await verifyTenantPreview(token, tenant.id, payload.secret)
  const preview = claims && claims.language === language && claims.slug === slug ? claims : null
  const scope = { tenant: { equals: tenant.id }, slug: { equals: slug } }
  const published = { _status: { equals: 'published' } }

  const { docs: [page] } = await payload.find({
    collection: 'pages',
    depth: 2,
    limit: 1,
    locale: language,
    fallbackLocale: false,
    draft: Boolean(preview),
    overrideAccess: false,
    context: preview ? { tenantPreviewPage: { id: preview.pageId, locale: language } } : undefined,
    req: { headers: new Headers(requestHeaders) },
    where: {
      ...scope,
      ...(preview ? { id: { equals: preview.pageId } } : published),
    },
  })
  if (!page) notFound()

  const translations = (await Promise.all(tenantLanguages.map(async (locale) => {
    if (!preview && locale === language) return locale
    const { docs } = await payload.find({
      collection: 'pages',
      depth: 0,
      limit: 1,
      locale,
      fallbackLocale: false,
      draft: false,
      overrideAccess: false,
      req: { headers: new Headers(requestHeaders) },
      select: { slug: true },
      where: { ...scope, ...published },
    })
    return docs.length ? locale : null
  }))).filter((locale) => locale !== null)

  return { page, tenant, origin, language, preview: Boolean(preview), translations }
})

const languageNames: Record<TenantLanguage, string> = { uk: 'Українська', en: 'English' }

async function resolvePage({ params }: Props) {
  const { tenant, lang, slug } = await params
  return getSitePage(tenant, lang, slug)
}

export default async function TenantPage(props: Props) {
  const { page, tenant, language, preview, translations } = await resolvePage(props)
  const { brand, contact, hero, layout, slug, title } = page
  const brandName = brand?.name || tenant.name
  const logo = typeof brand?.logo === 'object' ? brand.logo : null
  const phone = contact?.phone?.trim()
  const phoneHref = phone && `tel:${phone.replace(/[^\d+]/g, '')}`
  const email = contact?.email?.trim()
  const address = contact?.address?.trim()
  const mapHref = address &&
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.replace(/\s+/g, ' '))}`
  const brandLink = (
    <a href={tenantPagePath(language, 'home')} className="flex items-center gap-3 font-semibold">
      {logo?.url && <Media resource={logo} alt="" imgClassName="h-8 w-auto" />}
      <span>{brandName}</span>
    </a>
  )
  // The high impact hero runs its picture under the header.
  const overlayHeader = hero?.type === 'highImpact' && Boolean(hero.media)
  const css = brand?.primaryColor ? { '--primary': brand.primaryColor } as CSSProperties : undefined

  return (
    <div className={cn('min-h-screen bg-background text-foreground', tenantThemes.get(tenant.slug))} style={css}>
      {preview && (
        <p className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
          {language === 'uk' ? 'Попередній перегляд' : 'Draft preview'}
        </p>
      )}
      <div className="relative">
        <header className={cn('z-10 border-b', overlayHeader
          ? 'absolute inset-x-0 top-0 border-current/15 text-[color:var(--hero-foreground,#fff)]'
          : 'relative border-border bg-background')}>
          <div className="container flex flex-wrap items-center justify-between gap-4 py-4">
            {brandLink}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              {phone && <a href={phoneHref} className="whitespace-nowrap font-semibold">{phone}</a>}
              {translations.length > 1 && (
                <nav aria-label={language === 'uk' ? 'Мова' : 'Language'} className="flex gap-3 text-sm">
                  {translations.map((translated) => (
                    <a
                      key={translated}
                      href={tenantPagePath(translated, slug)}
                      hrefLang={translated}
                      lang={translated}
                      aria-current={translated === language ? 'page' : undefined}
                      className={translated === language ? 'font-semibold' : 'underline'}
                    >
                      {languageNames[translated]}
                    </a>
                  ))}
                </nav>
              )}
            </div>
          </div>
        </header>
        <main>
          {hero?.type && hero.type !== 'none' ? (
            <RenderHero {...hero} tenantSite />
          ) : (
            <h1 className="container py-12 text-4xl font-bold">{title}</h1>
          )}
          <RenderBlocks blocks={layout ?? []} language={language} tenant={tenant} preview={preview} />
        </main>
      </div>
      <footer className="mt-12 border-t border-border">
        <div className="container flex flex-wrap items-center justify-between gap-x-10 gap-y-4 py-6">
          {brandLink}
          {(address || email || phone) && (
            <address className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm not-italic [&_a]:inline-flex [&_a]:items-center [&_a]:gap-1.5 [&_a]:underline [&_a]:underline-offset-4 [&_a:hover]:no-underline [&_svg]:size-4 [&_svg]:shrink-0">
              {address && (
                <a href={mapHref} target="_blank" rel="noopener noreferrer">
                  <MapPin aria-hidden="true" />
                  <span>{address}</span>
                </a>
              )}
              {email && <a href={`mailto:${email}`}><Mail aria-hidden="true" /><span>{email}</span></a>}
              {phone && <a href={phoneHref} className="whitespace-nowrap"><Phone aria-hidden="true" /><span>{phone}</span></a>}
            </address>
          )}
        </div>
      </footer>
      {!preview && getDemoSlug(tenant) && <Tracker />}
    </div>
  )
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { page, tenant, origin, language, preview, translations } = await resolvePage(props)
  const title = page.meta?.title || page.title
  if (preview) {
    return { title, robots: { index: false, follow: false }, referrer: 'no-referrer', openGraph: null, twitter: null }
  }

  const url = new URL(tenantPagePath(language, page.slug), origin).href
  const description = page.meta?.description || undefined
  const image = typeof page.meta?.image === 'object' && page.meta.image?.url
  return {
    title,
    description,
    metadataBase: origin,
    alternates: {
      canonical: url,
      languages: Object.fromEntries(translations.map((locale) => [
        locale, new URL(tenantPagePath(locale, page.slug), origin).href,
      ])),
    },
    openGraph: {
      title,
      description,
      url,
      siteName: page.brand?.name || tenant.name,
      locale: language === 'uk' ? 'uk_UA' : 'en',
      ...(image ? { images: [new URL(image, origin)] } : {}),
    },
    twitter: null,
  }
}

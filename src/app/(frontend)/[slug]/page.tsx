import { platformContent } from '@/access/siteAccess'
import type { Metadata } from 'next'

import { PayloadRedirects } from '@/components/PayloadRedirects'
import configPromise from '@payload-config'
import { getPayload } from 'payload'
import { draftMode, headers } from 'next/headers'
import React, { cache } from 'react'
import { platformPageLanguageHeader } from '@/site/sitePaths'
import { getServerSideURL } from '@/utilities/getURL'
import { notFound } from 'next/navigation'

import { RenderBlocks } from '@/blocks/RenderBlocks'
import { RenderHero } from '@/heros/RenderHero'
import { generateMeta } from '@/utilities/generateMeta'
import PageClient from './page.client'
import { LivePreviewListener } from '@/components/LivePreviewListener'
import { BookingLanding } from '@/site/themes/BookingLanding'
import { PlatformHome } from '@/site/themes/PlatformHome'

export async function generateStaticParams() {
  if (!process.env.DATABASE_URL) return []
  const payload = await getPayload({ config: configPromise })
  const pages = await payload.find({
    collection: 'pages',
    draft: false,
    limit: 1000,
    overrideAccess: false,
    pagination: false,
    where: platformContent,
    select: {
      slug: true,
    },
  })

  const params = pages.docs
    ?.filter((doc) => {
      return doc.slug !== 'home'
    })
    .map(({ slug }) => {
      return { slug }
    })

  return params
}

type Args = {
  params: Promise<{
    slug?: string
  }>
}

export default async function Page({ params: paramsPromise }: Args) {
  const { isEnabled: draft } = await draftMode()
  const { slug = 'home' } = await paramsPromise
  // Decode to support slugs with special characters
  const decodedSlug = decodeURIComponent(slug)
  const url = '/' + decodedSlug
  const english = (await headers()).get(platformPageLanguageHeader) === 'en'
  const { page, translated } = await getPlatformPage(decodedSlug, english, draft)

  if (!page) {
    if (english) notFound()
    return <PayloadRedirects url={url} />
  }

  const { hero, layout } = page
  const language = translated ? (english ? 'en' : 'uk') : undefined

  const pageEvents = (
    <>
      <PageClient />
      {/* Allows redirects for valid pages too */}
      <PayloadRedirects disableNotFound url={url} />
      {draft && <LivePreviewListener />}
    </>
  )

  if (decodedSlug === 'home') {
    return <PlatformHome page={page} language={english ? 'en' : 'uk'} translated={translated}>{pageEvents}</PlatformHome>
  }

  if (decodedSlug === 'booking') {
    return <BookingLanding page={page} language={english ? 'en' : 'uk'} translated={translated}>{pageEvents}</BookingLanding>
  }

  return (
    <article className="pt-8 pb-24">
      {pageEvents}
      {translated && (
        <nav aria-label={english ? 'Language' : 'Мова'} className="container mb-6 flex gap-4">
          <a href={url} hrefLang="uk" lang="uk" aria-current={!english ? 'page' : undefined}>Українська</a>
          <a href={`/en${url}`} hrefLang="en" lang="en" aria-current={english ? 'page' : undefined}>English</a>
        </nav>
      )}
      <RenderHero {...hero} />
      <RenderBlocks blocks={layout ?? []} language={language} />
    </article>
  )
}

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const { slug = 'home' } = await paramsPromise
  // Decode to support slugs with special characters
  const decodedSlug = decodeURIComponent(slug)
  const english = (await headers()).get(platformPageLanguageHeader) === 'en'
  const { page, translated } = await getPlatformPage(decodedSlug, english, (await draftMode()).isEnabled)
  const metadata = await generateMeta({ doc: page })
  if ((!translated && !english) || !page) return metadata

  const origin = getServerSideURL()
  const ukURL = new URL(decodedSlug === 'home' ? '/' : `/${decodedSlug}`, origin)
  const enURL = new URL(decodedSlug === 'home' ? '/en' : `/en/${decodedSlug}`, origin)
  const canonical = english ? enURL : ukURL
  const title = page.meta?.title || page.title
  const { isEnabled: draft } = await draftMode()
  return {
    ...metadata,
    title,
    alternates: { canonical: canonical.href, languages: translated ? { uk: ukURL.href, en: enURL.href } : { en: enURL.href } },
    openGraph: { ...metadata.openGraph, title, url: canonical, locale: english ? 'en' : 'uk_UA' },
    ...(draft && { robots: { index: false, follow: false } }),
  }
}

const getPlatformPage = cache(async (slug: string, english: boolean, draft: boolean) => {
  const [ukPage, enPage] = await Promise.all([
    queryPageBySlug(slug, 'uk', draft),
    queryPageBySlug(slug, 'en', draft),
  ])
  const translatedPage = enPage?.layout?.length ? enPage : null
  const translated = Boolean(ukPage && translatedPage)
  const page = english ? translatedPage : ukPage
  return { page, english, translated }
})

const queryPageBySlug = cache(async (slug: string, locale: 'uk' | 'en', draft: boolean) => {
  const payload = await getPayload({ config: configPromise })

  const result = await payload.find({
    collection: 'pages',
    locale,
    fallbackLocale: false,
    draft,
    limit: 1,
    pagination: false,
    overrideAccess: draft,
    where: {
      ...platformContent,
      slug: {
        equals: slug,
      },
    },
  })

  return result.docs?.[0] || null
})

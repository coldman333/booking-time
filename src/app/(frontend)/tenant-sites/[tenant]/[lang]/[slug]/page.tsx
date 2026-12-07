import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import { cache } from 'react'
import config from '@payload-config'

import { resolvePublicTenant } from '@/booking/requestTenant'
import { isTenantLanguage } from '@/booking/sitePaths'

type Props = { params: Promise<{ tenant: string; lang: string; slug: string }> }

const getTenantFromHost = cache(async () => {
  const payload = await getPayload({ config })
  return resolvePublicTenant({ headers: await headers(), payload })
})

async function getSiteTenant({ params }: Props) {
  const { tenant, lang, slug } = await params
  if (!isTenantLanguage(lang) || slug !== 'home') notFound()

  const organization = await getTenantFromHost()
  if (!organization || organization.slug !== tenant) notFound()
  return organization
}

export default async function TenantPage(props: Props) {
  const tenant = await getSiteTenant(props)

  return (
    <main className="container py-20">
      <h1>{tenant.name}</h1>
    </main>
  )
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const tenant = await getSiteTenant(props)
  return { title: tenant.name, openGraph: null, twitter: null }
}

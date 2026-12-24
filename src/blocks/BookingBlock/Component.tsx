import clsx from 'clsx'
import React, { Suspense } from 'react'
import config from '@payload-config'
import { getPayload } from 'payload'
import { getPublicCatalog } from '@/booking/catalog'
import { BookingWidget } from '@/booking/client'
import type { BookingBlock as BookingBlockProps, ServiceCatalogBlock } from '@/payload-types'
import { getDemoSlug } from '@/site/analytics/config'
import type { PublicTenant } from '@/site/resolvePublicTenant'
import RichText from '@/components/RichText'
import type { TenantLanguage } from '@/site/sitePaths'

async function bookableServices(tenant: PublicTenant, language: TenantLanguage, catalog: ServiceCatalogBlock) {
  const entries = await getPublicCatalog(await getPayload({ config }), tenant.id, language, catalog)
  const byID = new Map(entries.map((entry) => [entry.id, entry]))
  const money = new Intl.NumberFormat(language, { style: 'currency', currency: tenant.currency ?? 'UAH' })
  return entries.flatMap((entry) => {
    if (!entry.bookable || !entry.serviceId) return []
    const parent = entry.parent === undefined ? undefined : byID.get(entry.parent)
    const group = parent?.parent === undefined ? parent : byID.get(parent.parent)
    return [{
      id: entry.serviceId,
      group: group?.name ?? entry.name,
      name: parent && parent !== group ? `${parent.name}: ${entry.name}` : entry.name,
      durationMinutes: entry.durationMinutes,
      priceLabel: entry.price ? money.format(entry.price) : undefined,
      resources: entry.resources,
    }]
  })
}

export async function BookingBlock(props: BookingBlockProps & {
  language?: TenantLanguage
  tenant?: PublicTenant
  catalog?: ServiceCatalogBlock
}) {
  const { title, richText, language, tenant, catalog } = props
  const services = tenant && catalog ? await bookableServices(tenant, language ?? 'uk', catalog) : []

  return (
    <div className={clsx('container py-16 md:py-16')}>
      <div className={'grid grid-cols-1 md:grid-cols-2 gap-12 lg:gap-16 '}>
        <div className="mb-8 md:mb-0 lg:border-r lg:border-border lg:pr-16">
          {!language && (
            <h3 className="mb-4 text-slate-500 font-medium"> -- Для бізнесів, що працюють за записами</h3>
          )}
          <h2 className={'text-[28px] md:text-[36px] font-bold mb-8 text-slate-900 leading-tight'}>{title}</h2>
          <div className="mb-8 text-slate-600">
            {richText && <RichText data={richText} enableGutter={false} />}
          </div>
        </div>
        <div className="w-full max-w-2xl mx-auto lg:mx-0">
          <Suspense fallback={<p>{language === 'uk' ? 'Завантаження…' : 'Loading...'}</p>}>
            <BookingWidget
              apiBase="/api"
              language={language}
              timeZone={tenant ? tenant.timeZone ?? 'Europe/Kyiv' : undefined}
              catalogID={catalog?.id ?? undefined}
              services={services.length ? services : undefined}
              demoSlug={getDemoSlug(tenant)}
            />
          </Suspense>
        </div>
      </div>
    </div>
  )
}

import type { PublicTenant } from '@/site/resolvePublicTenant'
import config from '@payload-config'
import { getPayload } from 'payload'

import { getPublicCatalog } from '@/booking/catalog'
import type { ServiceCatalogBlock } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'

import { CatalogView } from './CatalogView'

export async function ServiceCatalogComponent({
  title, intro, showBooking, tenant, language,
}: ServiceCatalogBlock & { tenant: PublicTenant; language: TenantLanguage }) {
  const payload = await getPayload({ config })
  const catalog = await getPublicCatalog(payload, tenant.id, language)
  const money = new Intl.NumberFormat(language, { style: 'currency', currency: tenant.currency ?? 'UAH' })
  const minorUnits = 10 ** (money.resolvedOptions().maximumFractionDigits ?? 2)
  const entries = catalog.map(({ price, ...entry }) => ({
    ...entry,
    priceLabel: price == null ? undefined : money.format(price / minorUnits),
  }))
  return (
    <CatalogView
      entries={entries}
      intro={intro}
      language={language}
      showBooking={showBooking !== false}
      timeZone={tenant.timeZone ?? 'Europe/Kyiv'}
      title={title}
    />
  )
}

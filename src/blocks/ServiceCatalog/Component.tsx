import type { PublicTenant } from '@/site/resolvePublicTenant'
import config from '@payload-config'
import { getPayload } from 'payload'

import { getPublicCatalog } from '@/booking/catalog'
import type { ServiceCatalogBlock } from '@/payload-types'
import { getDemoSlug } from '@/site/analytics/config'
import type { TenantLanguage } from '@/site/sitePaths'

import { CatalogView } from './CatalogView'

export async function ServiceCatalogComponent({
  tenant, language, preview, ...block
}: ServiceCatalogBlock & { tenant: PublicTenant; language: TenantLanguage; preview?: boolean }) {
  const { title, intro, showBooking } = block
  const payload = await getPayload({ config })
  const catalog = await getPublicCatalog(payload, tenant.id, language, block)
  const money = new Intl.NumberFormat(language, { style: 'currency', currency: tenant.currency ?? 'UAH' })
  const entries = catalog.map(({ price, ...entry }) => ({
    ...entry,
    priceLabel: price != null && price > 0 ? money.format(price) : undefined,
  }))
  return (
    <CatalogView
      entries={entries}
      catalogID={block.id ?? undefined}
      demoSlug={getDemoSlug(tenant)}
      intro={intro}
      language={language}
      showBooking={!preview && showBooking !== false}
      timeZone={tenant.timeZone ?? 'Europe/Kyiv'}
      title={title}
    />
  )
}

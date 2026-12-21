import type { PayloadRequest } from 'payload'

import { getRelationshipID } from '@/access/tenantAccess'
import type { Service, ServiceCatalogBlock } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'

export function* catalogPlacements(block: ServiceCatalogBlock) {
  for (const group of block.groups ?? []) {
    if (group.service != null) yield { row: group, level: 'group' } as const
    for (const service of group.services ?? []) {
      yield { row: service, level: 'service' } as const
      for (const subservice of service.subservices ?? []) {
        yield { row: subservice, level: 'subservice' } as const
      }
    }
  }
}

export async function publishedCatalogPlacement(
  req: PayloadRequest,
  tenantId: number,
  locale: TenantLanguage,
  service: Service,
  blockID?: string,
) {
  const { docs } = await req.payload.find({
    collection: 'pages',
    req,
    overrideAccess: true,
    depth: 0,
    locale,
    fallbackLocale: false,
    draft: false,
    pagination: false,
    select: { layout: true },
    where: { tenant: { equals: tenantId }, _status: { equals: 'published' } },
  })

  const matches = docs.flatMap(({ layout }) => (layout ?? []).flatMap((block) => {
    if (block.blockType !== 'serviceCatalog' || block.showBooking === false || (blockID && block.id !== blockID)) {
      return []
    }
    return [...catalogPlacements(block)].filter(({ row, level }) =>
      level === service.level && getRelationshipID(row.service) === service.id)
  }))
  return matches.length === 1 ? matches[0].row : undefined
}

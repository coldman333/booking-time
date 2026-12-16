import { APIError, type PayloadRequest } from 'payload'

import { getRelationshipID } from '@/access/tenantAccess'
import { toMinorUnits } from '@/booking/money'
import { catalogPlacements } from '@/booking/pageCatalog'
import type { Page, Service } from '@/payload-types'

export async function validateCatalogBlocks(req: PayloadRequest, tenant: number, blocks: Page['layout']) {
  const references = new Map<number, Service['level']>()
  const prices: number[] = []

  for (const block of blocks) {
    if (block?.blockType !== 'serviceCatalog') continue
    const seen = new Set<number>()
    for (const { row, level } of catalogPlacements(block)) {
      const id = getRelationshipID(row.service)
      if (row.price != null) prices.push(row.price)
      if (row.service == null) continue
      if (!id || seen.has(id) || (references.has(id) && references.get(id) !== level)) {
        throw new APIError('Choose each service once per catalog and use the appropriate level.', 400, undefined, true)
      }
      seen.add(id)
      references.set(id, level)
    }
  }

  if (references.size) {
    const { docs } = await req.payload.find({
      collection: 'services',
      req,
      overrideAccess: true,
      depth: 0,
      pagination: false,
      select: { level: true },
      where: { tenant: { equals: tenant }, id: { in: [...references.keys()] } },
    })
    if (docs.length !== references.size || docs.some(({ id, level }) => references.get(id) !== level)) {
      throw new APIError('Catalog services must belong to the page’s organization and match the row level.', 400, undefined, true)
    }
  }

  if (prices.length) {
    const organization = await req.payload.findByID({
      collection: 'tenants', id: tenant, req, depth: 0, overrideAccess: true, select: { currency: true },
    })
    if (prices.some((price) => toMinorUnits(price, organization.currency ?? 'UAH') === null)) {
      throw new APIError('Enter a positive price in the organization’s currency or omit it.', 400, undefined, true)
    }
  }
}

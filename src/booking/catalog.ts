import { getRelationshipID } from '@/access/tenantAccess'
import type { Service, ServiceCatalogBlock } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'
import type { Payload, PayloadRequest } from 'payload'

const resourceIDs = (entry: Service) => (entry.resources ?? []).map(getRelationshipID).filter((id) => id != null)

export function getCatalogResources(entry: Service, entries: Map<number, Service>): number[] | null {
  const own = resourceIDs(entry)
  if (entry.level === 'group') return own

  const parent = entries.get(getRelationshipID(entry.parent) ?? 0)
  if (!parent || parent.level !== (entry.level === 'service' ? 'group' : 'service')) return null
  const inherited = getCatalogResources(parent, entries)
  if (inherited === null || entry.level === 'subservice' || !own.length) return inherited
  return inherited.filter((id) => own.includes(id))
}

export async function loadCatalog(
  payload: Payload, tenant: number, locale: TenantLanguage, req?: PayloadRequest, overrideAccess = true,
) {
  const { docs } = await payload.find({
    collection: 'services',
    depth: 0,
    locale,
    pagination: false,
    req,
    overrideAccess,
    sort: ['sortOrder', 'id'],
    where: { tenant: { equals: tenant }, active: { equals: true } },
  })
  return new Map(docs.map((item) => [item.id, item]))
}

export interface CatalogItem {
  id: string | number
  serviceId?: number
  parent?: string | number
  name: string
  description?: string | null
  price?: number | null
  durationMinutes?: number | null
  bookable: boolean
  resources: { id: number; name: string }[]
}

export async function getPublicCatalog(
  payload: Payload,
  tenant: number,
  locale: TenantLanguage,
  block: ServiceCatalogBlock,
): Promise<CatalogItem[]> {
  if (!block.groups?.length) return []
  const [entries, { docs }] = await Promise.all([
    loadCatalog(payload, tenant, locale),
    payload.find({
      collection: 'resources', depth: 0, pagination: false, select: { name: true },
      where: { tenant: { equals: tenant }, active: { equals: true } },
      sort: 'name',
    }),
  ])
  function displayService(
    row: { service?: Service | number | null; price?: number | null },
    level: Service['level'],
    parent?: CatalogItem['id'],
  ): CatalogItem | undefined {
    const id = getRelationshipID(row.service)
    const entry = id === undefined ? undefined : entries.get(id)
    if (!entry || entry.level !== level) return
    const allowed = getCatalogResources(entry, entries) ?? []
    const resources = docs.filter(({ id }) => allowed.includes(id)).map(({ id, name }) => ({ id, name }))
    return {
      id: entry.id,
      serviceId: entry.id,
      parent,
      name: entry.name,
      description: entry.description,
      price: row.price,
      durationMinutes: entry.durationMinutes,
      bookable: Boolean(entry.bookable && entry.durationMinutes && resources.length),
      resources,
    }
  }

  return block.groups.flatMap((group, index) => {
    const groupEntry = displayService(group, 'group')
    const groupID = group.id ?? `group-${index}`
    const heading: CatalogItem = {
      bookable: false, resources: [], ...groupEntry, id: groupID, name: group.name,
    }
    const services = (group.services ?? []).flatMap((row) => {
      const service = displayService(row, 'service', groupID)
      if (!service) return []
      const subservices = (row.subservices ?? []).flatMap((subrow) =>
        displayService(subrow, 'subservice', service.id) ?? [])
      return [service, ...subservices]
    })
    return [heading, ...services]
  })
}

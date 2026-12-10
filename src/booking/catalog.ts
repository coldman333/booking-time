import { getRelationshipID } from '@/access/tenantAccess'
import type { Service } from '@/payload-types'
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

export async function loadCatalog(payload: Payload, tenant: number, locale: TenantLanguage, req?: PayloadRequest) {
  const { docs } = await payload.find({
    collection: 'services',
    depth: 0,
    locale,
    pagination: false,
    req,
    sort: ['sortOrder', 'id'],
    where: { tenant: { equals: tenant }, active: { equals: true } },
  })
  return new Map(docs.map((item) => [item.id, item]))
}

export interface CatalogItem {
  id: number
  parent?: number
  name: string
  description?: string | null
  price?: number | null
  durationMinutes?: number | null
  bookable: boolean
  resources: { id: number; name: string }[]
}

export async function getPublicCatalog(payload: Payload, tenant: number, locale: TenantLanguage): Promise<CatalogItem[]> {
  const [entries, { docs }] = await Promise.all([
    loadCatalog(payload, tenant, locale),
    payload.find({
      collection: 'resources', depth: 0, pagination: false, select: { name: true },
      where: { tenant: { equals: tenant }, active: { equals: true } },
      sort: 'name',
    }),
  ])
  return [...entries.values()].flatMap((entry) => {
    const allowed = getCatalogResources(entry, entries)
    if (!allowed) return []
    const resources = docs.filter(({ id }) => allowed.includes(id)).map(({ id, name }) => ({ id, name }))
    return [{
      id: entry.id,
      parent: getRelationshipID(entry.parent),
      name: entry.name,
      description: entry.description,
      price: entry.price,
      durationMinutes: entry.durationMinutes,
      bookable: Boolean(entry.bookable && entry.price != null && entry.durationMinutes && resources.length),
      resources,
    }]
  })
}

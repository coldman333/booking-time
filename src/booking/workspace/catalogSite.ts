import type { PayloadRequest } from 'payload'

import { getRelationshipID } from '@/access/tenantAccess'
import { catalogPlacements } from '@/booking/pageCatalog'
import type { Page, ServiceCatalogBlock } from '@/payload-types'
import { tenantLanguages, type TenantLanguage } from '@/site/sitePaths'

type Groups = NonNullable<ServiceCatalogBlock['groups']>
type GroupRow = Groups[number]
type SitePage = { id: number; locale: TenantLanguage; layout: Page['layout'] }

/** The published pages of an organization that show its service catalog, one entry per language. */
export type CatalogSite = {
  /** `draft`: the site editor holds unpublished changes, so the page must not be published from here. */
  state: 'ready' | 'draft' | 'none'
  pages: SitePage[]
}

export type SiteEdit = {
  group: { id: number; names: Record<TenantLanguage, string>; members: number[] }
  /** Major currency units; null hides the price. Undefined leaves the price of the page alone. */
  price?: number | null
  service?: { id: number; place: boolean; moved: boolean }
  renamed: boolean
}

const isCatalog = (block: Page['layout'][number]): block is ServiceCatalogBlock => block.blockType === 'serviceCatalog'

export async function loadCatalogSite(req: PayloadRequest, tenant: number): Promise<CatalogSite> {
  const pages: SitePage[] = []
  let draft = false
  for (const locale of tenantLanguages) {
    // The tenant filter is explicit because drafts are not readable on the address of the organization.
    const query = {
      req, overrideAccess: true, collection: 'pages', depth: 0, pagination: false, locale, fallbackLocale: false,
    } as const
    const where = { tenant: { equals: tenant } }
    const { docs } = await req.payload.find({
      ...query, draft: false, select: { layout: true, slug: true }, where: { ...where, _status: { equals: 'published' } },
    })
    const shown = docs.filter(({ layout }) => layout?.some(isCatalog))
    if (!shown.length) continue
    // The home page comes first: new services are added there.
    shown.sort((a, b) => Number(b.slug === 'home') - Number(a.slug === 'home') || a.id - b.id)
    pages.push(...shown.map(({ id, layout }) => ({ id, locale, layout })))
    const { docs: latest } = await req.payload.find({
      ...query, draft: true, select: { _status: true }, where: { ...where, id: { in: shown.map(({ id }) => id) } },
    })
    draft ||= latest.some(({ _status }) => _status !== 'published')
  }
  return { state: !pages.length ? 'none' : draft ? 'draft' : 'ready', pages }
}

/** Services on the site in the main language, with the price shown there. */
export function sitePrices(site: CatalogSite) {
  const locale = site.pages[0]?.locale
  const prices = new Map<number, number | null>()
  for (const page of site.pages) {
    if (page.locale !== locale) continue
    for (const block of page.layout) {
      if (!isCatalog(block)) continue
      for (const { row } of catalogPlacements(block)) {
        const id = getRelationshipID(row.service)
        if (id && !prices.has(id)) prices.set(id, row.price ?? null)
      }
    }
  }
  return prices
}

function editRows(groups: Groups, edit: SiteEdit, locale: TenantLanguage): Groups {
  const { service, price } = edit
  const reprice = <T extends { service?: unknown; price?: number | null }>(row: T): T =>
    service && price !== undefined && getRelationshipID(row.service) === service.id ? { ...row, price } : row
  return groups.map((group) => ({
    ...reprice(group),
    name: edit.renamed && getRelationshipID(group.service) === edit.group.id ? edit.group.names[locale] : group.name,
    services: (group.services ?? [])
      .filter((row) => !service?.moved || getRelationshipID(row.service) !== service.id)
      .map((row) => ({ ...reprice(row), subservices: (row.subservices ?? []).map(reprice) })),
  }))
}

function findGroup(groups: Groups, { group }: SiteEdit, locale: TenantLanguage) {
  const matches: ((row: GroupRow) => boolean)[] = [
    (row) => getRelationshipID(row.service) === group.id,
    (row) => Boolean(row.services?.some((item) => group.members.includes(getRelationshipID(item.service) ?? 0))),
    (row) => row.service == null && row.name.trim().toLowerCase() === group.names[locale].trim().toLowerCase(),
  ]
  for (const match of matches) {
    const index = groups.findIndex(match)
    if (index >= 0) return index
  }
  return -1
}

/** Brings the published catalog in line with a saved service or category. */
export async function updateCatalogSite(req: PayloadRequest, site: CatalogSite, edit: SiteEdit) {
  if (site.state !== 'ready') return
  for (const locale of tenantLanguages) {
    const pages = site.pages.filter((page) => page.locale === locale)
    const layouts = pages.map(({ layout }) => layout.map((block) =>
      isCatalog(block) ? { ...block, groups: editRows(block.groups ?? [], edit, locale) } : block))
    const { service } = edit
    const placed = layouts.some((layout) => layout.some((block) => isCatalog(block) &&
      [...catalogPlacements(block)].some(({ row }) => getRelationshipID(row.service) === service?.id)))

    if (service?.place && !placed) {
      const catalogs = layouts.flatMap((layout, page) => layout.flatMap((block, index) =>
        isCatalog(block) ? [{ page, index, block, group: findGroup(block.groups ?? [], edit, locale) }] : []))
      const target = catalogs.find(({ block, group }) => block.showBooking !== false && group >= 0) ??
        catalogs.find(({ block }) => block.showBooking !== false) ?? catalogs[0]
      if (target) {
        const groups = [...(target.block.groups ?? [])]
        // A service that changes its category keeps its subservices and price.
        const previous = service.moved ? pages.flatMap(({ layout }) => layout.filter(isCatalog))
          .flatMap((block) => (block.groups ?? []).flatMap((group) => group.services ?? []))
          .find((item) => getRelationshipID(item.service) === service.id) : undefined
        const row = { ...previous, id: undefined, service: service.id, price: edit.price === undefined ? previous?.price : edit.price }
        if (target.group >= 0) {
          const group = groups[target.group]
          groups[target.group] = { ...group, services: [...(group.services ?? []), row] }
        } else {
          groups.push({ name: edit.group.names[locale], service: edit.group.id, services: [row] })
        }
        layouts[target.page][target.index] = { ...target.block, groups }
      }
    }

    for (const [index, { id, layout }] of pages.entries()) {
      if (JSON.stringify(layout) === JSON.stringify(layouts[index])) continue
      await req.payload.update({
        req, overrideAccess: false, collection: 'pages', id, locale, draft: false, depth: 0,
        data: { layout: layouts[index], _status: 'published' },
      })
    }
  }
}

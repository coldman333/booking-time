import type { Service } from '@/payload-types'
import { getRelationshipID } from '@/utilities/relationshipID'

type Entry = Pick<Service, 'level' | 'parent' | 'resources'>

const resourceIDs = (entry: Entry) => (entry.resources ?? []).map(getRelationshipID).filter((id) => id != null)

/** Zones a catalog entry can be booked in: its own, limited by the ones it inherits. */
export function getCatalogResources(entry: Entry, entries: Map<number, Entry>): number[] | null {
  const own = resourceIDs(entry)
  if (entry.level === 'group') return own

  const parent = entries.get(getRelationshipID(entry.parent) ?? 0)
  if (!parent || parent.level !== (entry.level === 'service' ? 'group' : 'service')) return null
  const inherited = getCatalogResources(parent, entries)
  if (inherited === null || entry.level === 'subservice' || !own.length) return inherited
  return inherited.filter((id) => own.includes(id))
}

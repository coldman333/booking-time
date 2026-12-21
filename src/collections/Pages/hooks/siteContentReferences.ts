import { APIError } from 'payload'

export function siteContentReferences(value: unknown): unknown[] {
  if (Array.isArray(value)) return value.flatMap(siteContentReferences)
  if (!value || typeof value !== 'object') return []

  if ('relationTo' in value && 'value' in value) {
    if (value.relationTo === 'media') return [value.value]
    throw new APIError('Use a site URL to link to another page.', 400)
  }

  return Object.values(value).flatMap(siteContentReferences)
}

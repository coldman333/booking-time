/** The numeric ID of a relationship value, whether or not it is populated. */
export function getRelationshipID(value: unknown): number | undefined {
  const id = value !== null && typeof value === 'object' && 'id' in value ? value.id : value
  return typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : undefined
}

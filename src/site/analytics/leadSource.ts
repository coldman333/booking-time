export const utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const

const storageKey = 'booktime-lead-source'
const maxLength = 100

type SourceField = { field: string; value: string }

/** Remembers where the visit came from until the tab closes. The first known source wins. */
export function captureLeadSource() {
  try {
    if (sessionStorage.getItem(storageKey)) return
    const query = new URLSearchParams(window.location.search)
    const source: SourceField[] = utmKeys.map((field) => ({ field, value: query.get(field)?.trim().slice(0, maxLength) ?? '' }))
    const referrer = document.referrer ? new URL(document.referrer).hostname : ''
    if (referrer !== window.location.hostname) source.push({ field: 'referrer', value: referrer.slice(0, maxLength) })
    const known = source.filter(({ value }) => value)
    if (known.length) sessionStorage.setItem(storageKey, JSON.stringify(known))
  } catch {
    // Storage can be blocked; the request is still sent, without its source.
  }
}

export function getLeadSource(): SourceField[] {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(stored) ? stored : []
  } catch {
    return []
  }
}

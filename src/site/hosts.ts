import { getServerSideURL } from '@/utilities/getURL'

const hostnamePattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/

export function normalizeHostname(value: string): string {
  return value.trim().toLowerCase().replace(/\.$/, '')
}

export function isHostname(value: string): boolean {
  return value.length <= 253 && hostnamePattern.test(value)
}

export function normalizeHost(value?: string | null): string | null {
  const hostname = value && normalizeHostname(value.trim().replace(/:\d+$/, ''))
  return hostname && isHostname(hostname) ? hostname : null
}

export function getPlatformHost(): string | null {
  try {
    return normalizeHost(new URL(getServerSideURL()).hostname)
  } catch {
    return null
  }
}

export function getAdminHost(): string | null {
  return process.env.BOOKING_ADMIN_HOST
    ? normalizeHost(process.env.BOOKING_ADMIN_HOST)
    : getPlatformHost()
}

export function getBookingBaseDomain(): string | null {
  return normalizeHost(process.env.BOOKING_BASE_DOMAIN)
}

export function getAuthHost(): string | null {
  return normalizeHost(process.env.BOOKING_AUTH_HOST)
}

export function isServiceHost(host: string): boolean {
  return host === getPlatformHost() || host === getAdminHost() || host === getAuthHost()
}

export function isReservedHost(host: string): boolean {
  const base = getBookingBaseDomain()
  return isServiceHost(host) || host === base ||
    Boolean(base && host.endsWith(`.${base}`))
}

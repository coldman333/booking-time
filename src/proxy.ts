import { NextResponse, type NextRequest } from 'next/server'
import { getPayload } from 'payload'
import payloadConfig from '@payload-config'

import { getAdminHost, getPlatformHost, isServiceHost, normalizeHost } from '@/site/hosts'
import { publicBookingEndpoints } from '@/booking'
import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import {
  defaultTenantLanguage, isReservedSiteSegment, isTenantLanguage,
  tenantLanguageHeader, tenantPreviewPath, tenantRouteHeader, tenantSitePrefix, tenantSitemapPath,
} from '@/site/sitePaths'

const platformPublicAPI = new Set(['GET /api/users/me', 'POST /api/form-submissions'])

function notFound() {
  return new NextResponse('Not found', { status: 404 })
}

export async function proxy(request: NextRequest) {
  const host = normalizeHost(request.headers.get('host'))
  if (!host) return notFound()

  const { pathname } = request.nextUrl
  let segments: string[]
  try {
    segments = pathname === '/' ? [] : pathname.slice(1).split('/').map(decodeURIComponent)
  } catch {
    return notFound()
  }
  if (segments.some((segment) => !segment || /[/\\\u0000-\u001f\u007f]/.test(segment))) return notFound()

  const first = segments[0]?.toLowerCase()
  const platform = host === getPlatformHost()
  const admin = host === getAdminHost()
  const method = request.method
  const requestHeaders = new Headers(request.headers)
  requestHeaders.delete(tenantRouteHeader)
  requestHeaders.delete(tenantLanguageHeader)
  const next = () => NextResponse.next({ request: { headers: requestHeaders } })

  if (first === tenantSitePrefix || pathname === tenantSitemapPath || first === 'auth' || first === 'login') return notFound()
  if (first === '_next') return platform || admin ? next() : notFound()
  if (first === 'admin') return admin ? next() : notFound()
  if (first === 'api') {
    if (admin) return next()
    if (platform) {
      const mediaFile = (method === 'GET' || method === 'HEAD') && pathname.startsWith('/api/media/file/')
      return mediaFile || platformPublicAPI.has(`${method} ${pathname}`) ? next() : notFound()
    }

    const publicBooking = !isServiceHost(host) && publicBookingEndpoints.some(
      (endpoint) => pathname === `/api${endpoint.path}` && method === endpoint.method.toUpperCase(),
    )
    const tenantMedia = !isServiceHost(host) && (method === 'GET' || method === 'HEAD') &&
      segments.length === 4 && segments[1] === 'media' && segments[2] === 'file'
    return publicBooking || tenantMedia ? next() : notFound()
  }
  if (isTenantLanguage(first) && segments[1] && isReservedSiteSegment(segments[1])) return notFound()
  if (platform) return next()
  if (isServiceHost(host) || (method !== 'GET' && method !== 'HEAD')) return notFound()
  if (pathname === tenantPreviewPath && method === 'GET') return next()
  if (pathname === '/sitemap.xml') {
    requestHeaders.set(tenantRouteHeader, 'sitemap')
    return next()
  }

  const [languageOrSlug, localizedSlug] = segments
  const lang = isTenantLanguage(languageOrSlug) ? languageOrSlug : defaultTenantLanguage
  const slug = (isTenantLanguage(languageOrSlug) ? localizedSlug : languageOrSlug) ?? 'home'
  const usedLanguagePrefix = isTenantLanguage(languageOrSlug)
  if (segments.length > (usedLanguagePrefix ? 2 : 1) || !/^[a-zA-Z0-9_-]+$/.test(slug) || isReservedSiteSegment(slug)) {
    return notFound()
  }

  const payload = await getPayload({ config: payloadConfig })
  const tenant = await resolvePublicTenant({ headers: request.headers, payload })
  if (!tenant) return notFound()

  requestHeaders.set(tenantRouteHeader, `${tenant.slug}/${lang}/${slug}`)
  requestHeaders.set(tenantLanguageHeader, lang)
  return next()
}

export const config = {
  matcher: ['/((?!_next/static/|favicon\\.ico$|favicon\\.svg$).*)'],
}

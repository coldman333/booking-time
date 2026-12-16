import { NextResponse, type NextRequest } from 'next/server'
import { getPayload } from 'payload'
import payloadConfig from '@payload-config'

import { getAdminHost, getPlatformHost, isServiceHost, normalizeHost } from '@/site/hosts'
import { publicBookingEndpoints } from '@/booking'
import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import { getServerSideURL } from '@/utilities/getURL'
import {
  defaultTenantLanguage, isReservedSiteSegment, isTenantLanguage, platformPageLanguageHeader,
  tenantLanguageHeader, tenantPreviewPath, tenantRouteHeader, tenantSitePrefix, tenantSitemapPath,
  workspaceCalendarPath, workspaceHeader, workspaceLoginPagePath,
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
  if (pathname === '/api/health' && (method === 'GET' || method === 'HEAD') &&
    (platform || host === 'healthcheck.railway.app')) return NextResponse.next()
  const requestHeaders = new Headers(request.headers)
  requestHeaders.delete(platformPageLanguageHeader)
  requestHeaders.delete(tenantRouteHeader)
  requestHeaders.delete(tenantLanguageHeader)
  requestHeaders.delete(workspaceHeader)
  const next = () => NextResponse.next({ request: { headers: requestHeaders } })

  if (first === tenantSitePrefix || pathname === tenantSitemapPath || first === 'auth' || first === 'login') return notFound()
  if (first === '_next') return platform || admin ? next() : notFound()
  if (first === 'admin') return admin ? next() : notFound()
  if (pathname === workspaceCalendarPath || pathname === workspaceLoginPagePath) {
    if (method !== 'GET' && method !== 'HEAD') return notFound()
    const requestedLanguage = request.nextUrl.searchParams.get('lang')
    const language = isTenantLanguage(requestedLanguage) ? requestedLanguage : defaultTenantLanguage
    if (platform) {
      requestHeaders.set(workspaceHeader, 'true')
      requestHeaders.set(platformPageLanguageHeader, language)
      const response = next()
      response.headers.set('Cache-Control', 'private, no-store')
      return response
    }
    if (pathname === workspaceLoginPagePath) {
      if (isServiceHost(host)) return notFound()
      const payload = await getPayload({ config: payloadConfig })
      const tenant = await resolvePublicTenant({ headers: request.headers, payload })
      if (!tenant) return notFound()
      const url = new URL(workspaceCalendarPath, getServerSideURL())
      url.searchParams.set('tenant', tenant.slug)
      url.searchParams.set('lang', language)
      return NextResponse.redirect(url)
    }
  }
  const workspaceLanguage = isTenantLanguage(first) ? first : defaultTenantLanguage
  if (pathname === workspaceCalendarPath || pathname === `/${workspaceLanguage}${workspaceCalendarPath}`) {
    if (isServiceHost(host) || (method !== 'GET' && method !== 'HEAD')) return notFound()
    const payload = await getPayload({ config: payloadConfig })
    const tenant = await resolvePublicTenant({ headers: request.headers, payload })
    if (!tenant) return notFound()
    requestHeaders.set(tenantRouteHeader, `${tenant.slug}/${workspaceLanguage}${workspaceCalendarPath}`)
    requestHeaders.set(tenantLanguageHeader, workspaceLanguage)
    return next()
  }
  if (first === 'api') {
    if (segments[1] === 'workspace' || segments[1] === 'workspace-auth') return platform ? next() : notFound()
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
  if (platform) {
    const legacyLanding = {
      '/uk/booking': '/booking',
      '/uk/booking.html': '/booking',
      '/en/booking.html': '/en/booking',
    } as Record<string, string>
    if ((method === 'GET' || method === 'HEAD') && Object.hasOwn(legacyLanding, pathname)) {
      const destination = new URL(request.url)
      destination.pathname = legacyLanding[pathname]
      return NextResponse.redirect(destination, 308)
    }
    if (pathname === '/booking') requestHeaders.set(platformPageLanguageHeader, 'uk')
    if (first === 'en' && segments.length === 2) requestHeaders.set(platformPageLanguageHeader, 'en')
    return next()
  }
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

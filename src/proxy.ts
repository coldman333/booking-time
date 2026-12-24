import { NextResponse, type NextRequest } from 'next/server'
import { getPayload } from 'payload'
import payloadConfig from '@payload-config'

import { getDemoSlug, isStagingDeployment } from '@/site/analytics/config'
import { getAdminHost, getPlatformHost, isServiceHost, normalizeHost } from '@/site/hosts'
import { publicBookingEndpoints } from '@/booking'
import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import { getTenantSiteOrigin } from '@/site/tenantSiteURL'
import { getWorkspaceSite, workspaceLoginPath, workspaceOrigin } from '@/booking/workspace/session'
import {
  defaultTenantLanguage, isReservedSiteSegment, isTenantLanguage, platformPageLanguageHeader,
  monobankWebhookPath, tenantLanguageHeader, tenantPreviewPath, tenantRouteHeader, tenantSitePrefix, tenantSitemapPath,
  tenantWorkspaceLoginPath, tenantWorkspacePath, tenantWorkspaceSettingsPath, workspaceCalendarPath, workspaceHeader, workspaceLoginPagePath,
  tenantWorkspaceSectionPath, workspaceRootPath, workspaceSectionPath, workspaceSections, workspaceSettingsPath,
} from '@/site/sitePaths'

const platformPublicAPI = new Set(['GET /api/users/me', 'POST /api/form-submissions', 'POST /api/telegram/webhook', `POST ${monobankWebhookPath}`])

function notFound() {
  return new NextResponse('Not found', { status: 404 })
}

export async function proxy(request: NextRequest) {
  const response = await route(request)
  if (isStagingDeployment()) response.headers.set('X-Robots-Tag', 'noindex')
  return response
}

async function route(request: NextRequest) {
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
  const workspaceLanguage = isTenantLanguage(first) ? first : defaultTenantLanguage
  const workspacePage = [workspaceRootPath, workspaceCalendarPath, workspaceLoginPagePath, workspaceSettingsPath, ...workspaceSections.map(workspaceSectionPath)].find((path) =>
    pathname === path || pathname === `/${workspaceLanguage}${path}`,
  )
  if (workspacePage) {
    if (method !== 'GET' && method !== 'HEAD') return notFound()
    const requestedLanguage = request.nextUrl.searchParams.get('lang')
    if (platform) {
      if (pathname !== workspacePage) return notFound()
      const language = isTenantLanguage(requestedLanguage) ? requestedLanguage : defaultTenantLanguage
      // The login page forwards a signed-in user to the calendar.
      if (workspacePage === workspaceRootPath) {
        return NextResponse.redirect(new URL(workspaceLoginPath(language), workspaceOrigin()))
      }
      requestHeaders.set(workspaceHeader, 'true')
      requestHeaders.set(platformPageLanguageHeader, language)
      const response = next()
      response.headers.set('Cache-Control', 'private, no-store')
      return response
    }

    const site = await getWorkspaceSite(request.headers)
    if (!site?.tenant) return notFound()
    const { searchParams } = request.nextUrl
    // The host and path already name the tenant and language; older links repeat them in the query.
    if (workspacePage === workspaceRootPath || searchParams.has('tenant') || searchParams.has('lang')) {
      const language = isTenantLanguage(requestedLanguage) ? requestedLanguage : workspaceLanguage
      const section = workspaceSections.find((name) => workspacePage === workspaceSectionPath(name))
      const path = section ? tenantWorkspaceSectionPath(language, section)
        : workspacePage === workspaceCalendarPath ? tenantWorkspacePath(language)
        : workspacePage === workspaceSettingsPath ? tenantWorkspaceSettingsPath(language) : tenantWorkspaceLoginPath(language)
      return NextResponse.redirect(new URL(path, site.origin))
    }
    requestHeaders.set(tenantRouteHeader, `${site.tenant.slug}/${workspaceLanguage}${workspacePage}`)
    requestHeaders.set(tenantLanguageHeader, workspaceLanguage)
    const response = next()
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  }
  if (first === 'api') {
    if (segments[1] === 'workspace' || segments[1] === 'workspace-auth') {
      return platform || !isServiceHost(host) ? next() : notFound()
    }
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
    if (first === 'en' && segments.length <= 2) requestHeaders.set(platformPageLanguageHeader, 'en')
    return next()
  }
  if (isServiceHost(host) || (method !== 'GET' && method !== 'HEAD')) return notFound()
  if (pathname === tenantPreviewPath && method === 'GET') return next()
  if (pathname === '/sitemap.xml') {
    requestHeaders.set(tenantRouteHeader, 'sitemap')
    return next()
  }
  if (pathname === '/robots.txt') {
    const site = await resolvePublicTenant({ headers: request.headers, payload: await getPayload({ config: payloadConfig }) })
    const origin = site && getDemoSlug(site) && getTenantSiteOrigin(site)
    if (!origin) return notFound()
    return new NextResponse(`User-agent: *\nAllow: /\n\nSitemap: ${new URL('/sitemap.xml', origin).href}\n`)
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

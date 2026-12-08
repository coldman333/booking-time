import config from '@payload-config'
import { NextResponse, type NextRequest } from 'next/server'
import { getPayload } from 'payload'

import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import { tenantPagePath } from '@/site/sitePaths'
import { tenantPreviewCookie, verifyTenantPreview } from '@/site/tenantPreview'
import { getTenantSiteOrigin } from '@/site/tenantSiteURL'

const responseHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token')
  if (!token) return new NextResponse(null, { status: 404, headers: responseHeaders })

  const payload = await getPayload({ config })
  const tenant = await resolvePublicTenant({ headers: request.headers, payload })
  const preview = tenant && await verifyTenantPreview(token, tenant.id, payload.secret)
  if (!preview) return new NextResponse(null, { status: 404, headers: responseHeaders })

  const path = tenantPagePath(preview.language, preview.slug)
  const response = new NextResponse(null, { status: 303, headers: { ...responseHeaders, Location: path } })
  response.cookies.set(tenantPreviewCookie, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: getTenantSiteOrigin(tenant)?.protocol === 'https:',
    path,
    maxAge: 300,
  })
  return response
}

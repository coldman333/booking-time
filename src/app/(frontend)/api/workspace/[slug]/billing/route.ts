import type { NextRequest } from 'next/server'

import { canManageTenant } from '@/access/tenantAccess'
import { isBillingInterval, startPayment } from '@/billing/payments'
import { openWorkspaceRequest, workspaceError } from '@/booking/workspace/request'
import { workspacePlatformSettingsPath } from '@/booking/workspace/session'
import { defaultTenantLanguage, isTenantLanguage, tenantWorkspaceSettingsPath } from '@/site/sitePaths'
import { isPayloadError } from '@/utilities/payloadError'

type Context = { params: Promise<{ slug: string }> }

export async function POST(request: NextRequest, context: Context) {
  const access = await openWorkspaceRequest(request, (await context.params).slug)
  if (access.error) return access.error
  const { site, session: { req }, tenant } = access
  if (!canManageTenant(req.user, tenant.id)) return workspaceError('Forbidden', 403)

  const body: { interval?: unknown } | null = await request.json().catch(() => null)
  if (!isBillingInterval(body?.interval)) return workspaceError('invalid interval', 400)
  const lang = request.nextUrl.searchParams.get('lang')
  const language = isTenantLanguage(lang) ? lang : defaultTenantLanguage
  const returnPath = site.tenant ? tenantWorkspaceSettingsPath(language) : workspacePlatformSettingsPath(language, tenant.slug)
  try {
    const url = await startPayment(req.payload, tenant, body.interval, language, `${site.origin}${returnPath}`)
    return Response.json({ url }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    if (isPayloadError(error)) return workspaceError(error.message, error.status)
    req.payload.logger.error({ err: error }, 'Could not start a billing payment')
    return workspaceError('provider', 500)
  }
}

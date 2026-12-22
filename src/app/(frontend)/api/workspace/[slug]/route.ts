import type { NextRequest } from 'next/server'

import { handleWorkspaceRequest } from '@/booking/workspace/server'
import { authenticateWorkspace, getWorkspaceSite, workspaceCookieName, workspaceTenants, workspaceTenantSlug } from '@/booking/workspace/session'
import { defaultTenantLanguage, isTenantLanguage } from '@/site/sitePaths'

const cacheHeaders = { 'Cache-Control': 'private, no-store' }
type Context = { params: Promise<{ slug: string }> }

function errorResponse(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: cacheHeaders })
}

async function workspaceRequest(request: NextRequest, context: Context) {
  const site = await getWorkspaceSite(request.headers)
  if (!site) return errorResponse('Not found', 404)
  if (request.method === 'POST' && request.headers.get('origin') !== site.origin) {
    return errorResponse('Forbidden', 403)
  }

  const session = await authenticateWorkspace(request.headers, request.cookies.get(workspaceCookieName('session'))?.value)
  if (!session) return errorResponse('Sign in required', 401)

  const slug = workspaceTenantSlug((await context.params).slug)
  if (!slug || (site.tenant && site.tenant.slug !== slug)) return errorResponse('Organization not found', 404)

  const [tenant] = await workspaceTenants(session.req, slug)
  if (!tenant) return errorResponse('Organization not found', 404)

  const lang = request.nextUrl.searchParams.get('lang')
  const response = await handleWorkspaceRequest(session.req, tenant, isTenantLanguage(lang) ? lang : defaultTenantLanguage, request)
  response.headers.set('Cache-Control', cacheHeaders['Cache-Control'])
  return response
}

export const GET = workspaceRequest
export const POST = workspaceRequest

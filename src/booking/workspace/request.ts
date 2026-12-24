import type { NextRequest } from 'next/server'

import { authenticateWorkspace, getWorkspaceSite, workspaceCookieName, workspaceTenants, workspaceTenantSlug } from './session'

export function workspaceError(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

/** Checks the host, origin, session and membership of a workspace API request. */
export async function openWorkspaceRequest(request: NextRequest, requestedSlug: string) {
  const site = await getWorkspaceSite(request.headers)
  if (!site) return { error: workspaceError('Not found', 404) }
  if (request.method === 'POST' && request.headers.get('origin') !== site.origin) {
    return { error: workspaceError('Forbidden', 403) }
  }

  const session = await authenticateWorkspace(request.headers, request.cookies.get(workspaceCookieName('session'))?.value)
  if (!session) return { error: workspaceError('Sign in required', 401) }

  const slug = workspaceTenantSlug(requestedSlug)
  if (!slug || (site.tenant && site.tenant.slug !== slug)) return { error: workspaceError('Organization not found', 404) }

  const [tenant] = await workspaceTenants(session.req, slug)
  if (!tenant) return { error: workspaceError('Organization not found', 404) }
  return { site, session, tenant }
}

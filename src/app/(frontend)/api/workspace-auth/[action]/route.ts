import { NextRequest, NextResponse } from 'next/server'
import { createLocalReq, getPayload } from 'payload'
import type { Payload } from 'payload'
import config from '@payload-config'

import type { User } from '@/payload-types'
import { isPayloadClientError } from '@/utilities/payloadError'
import {
  defaultTenantLanguage, isTenantLanguage, tenantWorkspaceLoginPath, tenantWorkspacePath, type TenantLanguage,
} from '@/site/sitePaths'
import {
  authenticateWorkspace, createGoogleSession, getWorkspaceSite, issueWorkspaceCookie, passwordSession,
  revokeWorkspaceSession, workspaceCookieName, workspaceCookieOptions, workspaceLoginPath,
  workspacePath, workspaceTenants, workspaceTenantSlug, type WorkspaceSite,
} from '@/booking/workspace/session'
import {
  googleFlowAge, googleWorkspaceEmail, googleWorkspaceEnabled, readGoogleReturnOrigin, readGoogleWorkspaceFlow,
  startGoogleWorkspaceLogin,
} from '@/booking/workspace/google'

type Context = { params: Promise<{ action: string }> }

function redirectTo(site: WorkspaceSite, path: string | URL) {
  return NextResponse.redirect(new URL(path, site.origin), {
    status: 303,
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  })
}

function redirectToLogin(site: WorkspaceSite, language: TenantLanguage, tenant?: string, failed = false) {
  return redirectTo(site, site.tenant
    ? tenantWorkspaceLoginPath(language, failed)
    : workspaceLoginPath(language, tenant, failed))
}

function languageFrom(value: unknown) {
  return isTenantLanguage(value) ? value : defaultTenantLanguage
}

async function canOpenWorkspace(payload: Payload, headers: Headers, user: User, tenant?: string) {
  const req = await createLocalReq({ user: { ...user, collection: 'users' }, req: { headers } }, payload)
  return (await workspaceTenants(req, tenant)).length > 0
}

async function signedIn(site: WorkspaceSite, payload: Payload, userId: number, session: { sessionId: string; expires: number }, language: TenantLanguage, tenant?: string) {
  const response = redirectTo(site, site.tenant ? tenantWorkspacePath(language) : workspacePath(language, tenant))
  const token = await issueWorkspaceCookie(payload, userId, session.sessionId, session.expires, site.tenant?.id)
  response.cookies.set(workspaceCookieName('session'), token, {
    ...workspaceCookieOptions(),
    expires: new Date(session.expires * 1000),
  })
  return response
}

export async function GET(request: NextRequest, context: Context) {
  const site = await getWorkspaceSite(request.headers)
  if (!site) return new Response(null, { status: 404 })
  const { action } = await context.params
  if (!googleWorkspaceEnabled() || (action !== 'google' && action !== 'google-callback')) {
    return new Response(null, { status: 404 })
  }

  const payload = await getPayload({ config })
  const query = request.nextUrl.searchParams
  if (action === 'google') {
    const language = languageFrom(query.get('lang'))
    const tenant = site.tenant?.slug ?? workspaceTenantSlug(query.get('tenant'))
    const { flow, url } = await startGoogleWorkspaceLogin(
      payload, language, tenant, site.tenant && site.origin,
    )
    const response = redirectTo(site, url)
    response.cookies.set(workspaceCookieName('oauth'), flow, { ...workspaceCookieOptions(), maxAge: googleFlowAge })
    return response
  }

  const code = query.get('code')
  const state = query.get('state')
  if (!site.tenant) {
    const origin = await readGoogleReturnOrigin(payload, state)
    if (origin && state) {
      // The tenant address holds the flow cookie, so the sign-in finishes there.
      const callback = new URL(request.nextUrl.pathname, origin)
      callback.searchParams.set('state', state)
      if (code) callback.searchParams.set('code', code)
      return redirectTo(site, callback)
    }
  }

  const flow = await readGoogleWorkspaceFlow(payload, request.cookies.get(workspaceCookieName('oauth'))?.value)
  const tenant = site.tenant?.slug ?? flow?.tenant
  let response = redirectToLogin(site, flow?.language ?? defaultTenantLanguage, tenant, true)
  if (flow && code && state === flow.state) {
    try {
      const email = await googleWorkspaceEmail(code, flow.verifier, flow.nonce)
      const { docs: [user] } = email ? await payload.find({
        collection: 'users', where: { email: { equals: email } }, limit: 1, depth: 0, overrideAccess: true,
      }) : { docs: [] }
      if (email && user && await canOpenWorkspace(payload, request.headers, user, tenant)) {
        const session = await createGoogleSession(payload, user.id, email)
        response = await signedIn(site, payload, user.id, session, flow.language, tenant)
      }
    } catch {
      payload.logger.warn('Workspace Google sign-in failed')
    }
  }
  response.cookies.set(workspaceCookieName('oauth'), '', { ...workspaceCookieOptions(), maxAge: 0 })
  return response
}

export async function POST(request: NextRequest, context: Context) {
  const site = await getWorkspaceSite(request.headers)
  if (!site) return new Response(null, { status: 404 })
  if (request.headers.get('origin') !== site.origin) return new Response(null, { status: 403 })
  const { action } = await context.params
  if (action !== 'login' && action !== 'logout') return new Response(null, { status: 404 })

  const form = await request.formData().catch(() => null)
  if (!form) return new Response(null, { status: 400 })
  const language = languageFrom(form.get('lang'))
  const tenant = site.tenant?.slug ?? workspaceTenantSlug(form.get('tenant'))
  if (action === 'logout') {
    const session = await authenticateWorkspace(request.headers, request.cookies.get(workspaceCookieName('session'))?.value)
    if (session) await revokeWorkspaceSession(session.req, session.userId, session.sessionId)
    const response = redirectToLogin(site, language, tenant)
    response.cookies.set(workspaceCookieName('session'), '', { ...workspaceCookieOptions(), maxAge: 0 })
    return response
  }

  const email = form.get('email')
  const password = form.get('password')
  const failure = () => redirectToLogin(site, language, tenant, true)
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password || email.length > 254 || password.length > 1024) {
    return failure()
  }

  const payload = await getPayload({ config })
  try {
    const result = await payload.login({
      collection: 'users', data: { email: email.trim().toLowerCase(), password }, depth: 0,
      req: { headers: request.headers },
    })
    const session = result.token && passwordSession(result.token)
    if (!session || !result.user) return failure()
    if (!await canOpenWorkspace(payload, request.headers, result.user, tenant)) {
      const req = await createLocalReq({}, payload)
      await revokeWorkspaceSession(req, result.user.id, session.sessionId)
      return failure()
    }

    return signedIn(site, payload, result.user.id, session, language, tenant)
  } catch (error) {
    if (!isPayloadClientError(error)) throw error
    return failure()
  }
}

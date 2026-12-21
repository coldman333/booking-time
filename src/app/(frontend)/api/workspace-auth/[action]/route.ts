import { NextRequest, NextResponse } from 'next/server'
import { APIError, createLocalReq, getPayload } from 'payload'
import type { Payload } from 'payload'
import config from '@payload-config'

import type { User } from '@/payload-types'
import { defaultTenantLanguage, isTenantLanguage, type TenantLanguage } from '@/site/sitePaths'
import {
  authenticateWorkspace, createGoogleSession, isWorkspaceHost, issueWorkspaceCookie, passwordSession,
  revokeWorkspaceSession, workspaceCookieName, workspaceCookieOptions, workspaceLoginPath, workspaceOrigin,
  workspacePath, workspaceTenants, workspaceTenantSlug,
} from '@/booking/workspace/session'
import {
  googleFlowAge, googleWorkspaceEmail, googleWorkspaceEnabled, readGoogleWorkspaceFlow, startGoogleWorkspaceLogin,
} from '@/booking/workspace/google'

type Context = { params: Promise<{ action: string }> }

function redirectTo(path: string | URL) {
  return NextResponse.redirect(new URL(path, workspaceOrigin()), {
    status: 303,
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  })
}

function languageFrom(value: unknown) {
  return isTenantLanguage(value) ? value : defaultTenantLanguage
}

async function canOpenWorkspace(payload: Payload, headers: Headers, user: User, tenant?: string) {
  const req = await createLocalReq({ user: { ...user, collection: 'users' }, req: { headers } }, payload)
  return (await workspaceTenants(req, tenant)).length > 0
}

async function signedIn(payload: Payload, userId: number, session: { sessionId: string; expires: number }, language: TenantLanguage, tenant?: string) {
  const response = redirectTo(workspacePath(language, tenant))
  response.cookies.set(workspaceCookieName('session'), await issueWorkspaceCookie(payload, userId, session.sessionId, session.expires), {
    ...workspaceCookieOptions(),
    expires: new Date(session.expires * 1000),
  })
  return response
}

export async function GET(request: NextRequest, context: Context) {
  if (!isWorkspaceHost(request.headers)) return new Response(null, { status: 404 })
  const { action } = await context.params
  if (!googleWorkspaceEnabled() || (action !== 'google' && action !== 'google-callback')) {
    return new Response(null, { status: 404 })
  }

  const payload = await getPayload({ config })
  const query = request.nextUrl.searchParams
  if (action === 'google') {
    const language = languageFrom(query.get('lang'))
    const tenant = workspaceTenantSlug(query.get('tenant'))
    const { flow, url } = await startGoogleWorkspaceLogin(payload, language, tenant)
    const response = redirectTo(url)
    response.cookies.set(workspaceCookieName('oauth'), flow, { ...workspaceCookieOptions(), maxAge: googleFlowAge })
    return response
  }

  const flow = await readGoogleWorkspaceFlow(payload, request.cookies.get(workspaceCookieName('oauth'))?.value)
  const failure = () => redirectTo(workspaceLoginPath(flow?.language ?? defaultTenantLanguage, flow?.tenant, true))
  const code = query.get('code')
  let response = failure()
  if (flow && code && query.get('state') === flow.state) {
    try {
      const email = await googleWorkspaceEmail(code, flow.verifier, flow.nonce)
      const { docs: [user] } = email ? await payload.find({
        collection: 'users', where: { email: { equals: email } }, limit: 1, depth: 0, overrideAccess: true,
      }) : { docs: [] }
      if (email && user && await canOpenWorkspace(payload, request.headers, user, flow.tenant)) {
        const session = await createGoogleSession(payload, user.id, email)
        response = await signedIn(payload, user.id, session, flow.language, flow.tenant)
      }
    } catch {
      payload.logger.warn('Workspace Google sign-in failed')
    }
  }
  response.cookies.set(workspaceCookieName('oauth'), '', { ...workspaceCookieOptions(), maxAge: 0 })
  return response
}

export async function POST(request: NextRequest, context: Context) {
  if (!isWorkspaceHost(request.headers)) return new Response(null, { status: 404 })
  if (request.headers.get('origin') !== workspaceOrigin()) return new Response(null, { status: 403 })
  const { action } = await context.params
  if (action !== 'login' && action !== 'logout') return new Response(null, { status: 404 })

  const form = await request.formData().catch(() => null)
  if (!form) return new Response(null, { status: 400 })
  const language = languageFrom(form.get('lang'))
  const tenant = workspaceTenantSlug(form.get('tenant'))
  if (action === 'logout') {
    const session = await authenticateWorkspace(request.headers, request.cookies.get(workspaceCookieName('session'))?.value)
    if (session) await revokeWorkspaceSession(session.req, session.userId, session.sessionId)
    const response = redirectTo(workspaceLoginPath(language, tenant))
    response.cookies.set(workspaceCookieName('session'), '', { ...workspaceCookieOptions(), maxAge: 0 })
    return response
  }

  const email = form.get('email')
  const password = form.get('password')
  const failure = () => redirectTo(workspaceLoginPath(language, tenant, true))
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

    return signedIn(payload, result.user.id, session, language, tenant)
  } catch (error) {
    if (!(error instanceof APIError) || error.status >= 500) throw error
    return failure()
  }
}

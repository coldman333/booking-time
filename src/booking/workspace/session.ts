import { randomUUID } from 'node:crypto'
import { sql } from '@payloadcms/db-postgres'
import { SignJWT, decodeJwt, jwtVerify } from 'jose'
import { commitTransaction, createLocalReq, getPayload, initTransaction, killTransaction } from 'payload'
import type { Payload, PayloadRequest } from 'payload'
import config from '@payload-config'

import { getTenantIDs, requireTransaction } from '@/access/tenantAccess'
import type { User } from '@/payload-types'
import { getPlatformHost, normalizeHost } from '@/site/hosts'
import { resolvePublicTenant, type PublicTenant } from '@/site/resolvePublicTenant'
import {
  tenantWorkspaceSectionPath, workspaceCalendarPath, workspaceLoginPagePath, workspaceSectionPath, workspaceSettingsPath,
  type TenantLanguage, type WorkspaceSection,
} from '@/site/sitePaths'
import { getServerSideURL } from '@/utilities/getURL'

const sessionAudience = 'booking-workspace'
const maxSessionAge = 7200

export function workspaceOrigin() {
  return new URL(getServerSideURL()).origin
}

export function isWorkspaceHost(headers: Headers) {
  const host = normalizeHost(headers.get('host'))
  return Boolean(host && host === getPlatformHost())
}

export type WorkspaceSite = { origin: string; tenant?: PublicTenant }

// The team workspace opens on the platform host and on the address of each active tenant.
export async function getWorkspaceSite(headers: Headers): Promise<WorkspaceSite | null> {
  if (isWorkspaceHost(headers)) return { origin: workspaceOrigin() }

  const payload = await getPayload({ config })
  const tenant = await resolvePublicTenant({ headers, payload })
  if (!tenant) return null
  return { origin: new URL(`${new URL(workspaceOrigin()).protocol}//${headers.get('host')}`).origin, tenant }
}

export function workspaceCookieOptions() {
  return {
    path: '/',
    sameSite: 'lax' as const,
    httpOnly: true,
    secure: workspaceOrigin().startsWith('https:'),
  }
}

export function workspaceCookieName(name: 'session' | 'oauth') {
  return `${workspaceCookieOptions().secure ? '__Host-' : ''}booking-workspace-${name}`
}

export function workspacePath(language: TenantLanguage, slug?: string, page = workspaceCalendarPath) {
  const query = new URLSearchParams({ lang: language })
  if (slug) query.set('tenant', slug)
  return `${page}?${query}`
}

export function workspacePlatformSettingsPath(language: TenantLanguage, slug?: string) {
  return workspacePath(language, slug, workspaceSettingsPath)
}

/** Pages of the workspace this person may open. Without a slug the links stay on the address of the tenant. */
export function workspaceLinks(language: TenantLanguage, manager: boolean, slug?: string) {
  const link = (section: WorkspaceSection) => slug
    ? workspacePath(language, slug, workspaceSectionPath(section)) : tenantWorkspaceSectionPath(language, section)
  return { customers: link('customers'), ...(manager && { services: link('services'), resources: link('resources'), staff: link('staff') }) }
}

export function workspaceLoginPath(language: TenantLanguage, slug?: string, failed = false) {
  const query = new URLSearchParams({ lang: language })
  if (slug) query.set('tenant', slug)
  if (failed) query.set('error', 'sign-in')
  return `${workspaceLoginPagePath}?${query}`
}

export function workspaceTenantSlug(value: unknown) {
  return typeof value === 'string' && value.length <= 63 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) ? value : undefined
}

export function workspaceSessionKey(payload: Payload) {
  return new TextEncoder().encode(payload.secret)
}

export function workspaceMemberships(user: User) {
  return [...new Set([...getTenantIDs(user, 'tenant-admin'), ...getTenantIDs(user, 'staff')])]
}

export async function workspaceTenants(req: PayloadRequest, slug?: string) {
  if (req.user?.collection !== 'users') return []
  const ids = workspaceMemberships(req.user)
  if (!ids.length) return []

  const { docs } = await req.payload.find({
    collection: 'tenants',
    req,
    overrideAccess: false,
    depth: 0,
    pagination: false,
    sort: 'name',
    where: {
      id: { in: ids },
      status: { equals: 'active' },
      ...(slug ? { slug: { equals: slug } } : {}),
    },
  })
  return docs
}

async function readSession(payload: Payload, token: string) {
  try {
    const { payload: claims } = await jwtVerify(token, workspaceSessionKey(payload), {
      algorithms: ['HS256'],
      audience: sessionAudience,
      requiredClaims: ['sub', 'jti', 'exp'],
    })
    const userId = Number(claims.sub)
    return Number.isSafeInteger(userId) && userId > 0 && claims.jti
      ? { userId, sessionId: claims.jti, tenantId: claims.tenant }
      : null
  } catch {
    return null
  }
}

export async function authenticateWorkspace(headers: Headers, token?: string) {
  if (!token) return null
  const site = await getWorkspaceSite(headers)
  if (!site) return null
  const payload = await getPayload({ config })
  const session = await readSession(payload, token)
  // A session issued on one tenant's domain must not work on another tenant or the platform.
  if (!session || session.tenantId !== site.tenant?.id) return null

  const user = await payload.findByID({
    collection: 'users',
    id: session.userId,
    depth: 0,
    disableErrors: true,
    overrideAccess: true,
    showHiddenFields: true,
  })
  const active = user?.sessions?.some(({ id, expiresAt }) =>
    id === session.sessionId && Date.parse(expiresAt) > Date.now(),
  )
  if (!user || !active) return null

  const req = await createLocalReq({ req: { headers }, user: { ...user, collection: 'users' } }, payload)
  return { req, userId: session.userId, sessionId: session.sessionId }
}

export async function openTenantWorkspace(headers: Headers, slug: string, token?: string) {
  const session = await authenticateWorkspace(headers, token)
  if (!session) return null
  const [tenant] = await workspaceTenants(session.req, slug)
  return tenant ? { tenant, req: session.req } : null
}

export function passwordSession(token: string) {
  // The token was just issued by Payload's Local API.
  const { sid, exp } = decodeJwt(token)
  return typeof sid === 'string' && typeof exp === 'number' ? { sessionId: sid, expires: exp } : null
}

export async function issueWorkspaceCookie(payload: Payload, userId: number, sessionId: string, expires: number, tenantId?: number) {
  return new SignJWT({ tenant: tenantId })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(sessionAudience)
    .setSubject(String(userId))
    .setJti(sessionId)
    .setIssuedAt()
    .setExpirationTime(expires)
    .sign(workspaceSessionKey(payload))
}

export async function createGoogleSession(payload: Payload, userId: number, email: string) {
  const sessionId = randomUUID()
  const expires = Math.floor(Date.now() / 1000) + maxSessionAge
  const expiresAt = new Date(expires * 1000).toISOString()
  const req = await createLocalReq({}, payload)
  await initTransaction(req)
  try {
    const transaction = await requireTransaction(req)
    const { rows } = await transaction.execute(sql`SELECT id FROM users WHERE id = ${userId} AND email = ${email} FOR UPDATE`)
    if (!rows.length) throw new Error('The workspace invitation email changed.')
    await transaction.execute(sql`DELETE FROM users_sessions WHERE _parent_id = ${userId} AND expires_at <= NOW()`)
    await transaction.execute(sql`
      INSERT INTO users_sessions ("_order", "_parent_id", id, created_at, expires_at)
      SELECT COALESCE(MAX("_order"), -1) + 1, ${userId}, ${sessionId}, NOW(), ${expiresAt}::timestamptz
      FROM users_sessions WHERE _parent_id = ${userId}
    `)
    await commitTransaction(req)
    return { sessionId, expires }
  } catch (error) {
    await killTransaction(req)
    throw error
  }
}

export async function revokeWorkspaceSession(req: PayloadRequest, userId: number, sessionId: string) {
  await initTransaction(req)
  try {
    const transaction = await requireTransaction(req)
    await transaction.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`)
    await transaction.execute(sql`DELETE FROM users_sessions WHERE _parent_id = ${userId} AND id = ${sessionId}`)
    await commitTransaction(req)
  } catch (error) {
    await killTransaction(req)
    throw error
  }
}

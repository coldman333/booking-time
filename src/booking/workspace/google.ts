import { createHash, randomBytes } from 'node:crypto'
import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose'
import type { Payload } from 'payload'

import { workspaceOrigin, workspaceSessionKey, workspaceTenantSlug } from './session'
import { isTenantLanguage, type TenantLanguage } from '@/site/sitePaths'

const oauthAudience = 'booking-workspace-google'
const returnAudience = 'booking-workspace-google-return'
const googleJWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
export const googleFlowAge = 600

export function googleWorkspaceEnabled() {
  return Boolean(process.env.BOOKING_GOOGLE_CLIENT_ID && process.env.BOOKING_GOOGLE_CLIENT_SECRET)
}

function callbackURL() {
  return new URL('/api/workspace-auth/google-callback', workspaceOrigin()).toString()
}

function randomToken() {
  return randomBytes(32).toString('base64url')
}

// Google accepts only the registered platform callback, so the state names the tenant address to return to.
function signReturnState(payload: Payload, returnOrigin: string) {
  return new SignJWT({ origin: returnOrigin })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(returnAudience)
    .setJti(randomToken())
    .setIssuedAt()
    .setExpirationTime(`${googleFlowAge}s`)
    .sign(workspaceSessionKey(payload))
}

export async function readGoogleReturnOrigin(payload: Payload, state: string | null) {
  if (!state) return null
  try {
    const { payload: { origin } } = await jwtVerify(state, workspaceSessionKey(payload), {
      algorithms: ['HS256'], audience: returnAudience, requiredClaims: ['exp'],
    })
    return typeof origin === 'string' ? origin : null
  } catch {
    return null
  }
}

export async function startGoogleWorkspaceLogin(payload: Payload, language: TenantLanguage, tenant?: string, returnOrigin?: string) {
  const state = returnOrigin ? await signReturnState(payload, returnOrigin) : randomToken()
  const nonce = randomToken()
  const verifier = randomToken()
  const flow = await new SignJWT({ state, nonce, verifier, language, tenant })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(oauthAudience)
    .setIssuedAt()
    .setExpirationTime(`${googleFlowAge}s`)
    .sign(workspaceSessionKey(payload))

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.search = new URLSearchParams({
    client_id: process.env.BOOKING_GOOGLE_CLIENT_ID!,
    redirect_uri: callbackURL(),
    response_type: 'code',
    scope: 'openid email',
    state,
    nonce,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString()
  return { flow, url }
}

export async function readGoogleWorkspaceFlow(payload: Payload, cookie?: string) {
  if (!cookie) return null
  try {
    const { payload: { state, nonce, verifier, language, tenant } } = await jwtVerify(cookie, workspaceSessionKey(payload), {
      algorithms: ['HS256'], audience: oauthAudience, requiredClaims: ['exp'],
    })
    if (typeof state !== 'string' || typeof nonce !== 'string' || typeof verifier !== 'string' || !isTenantLanguage(language)) {
      return null
    }

    return { state, nonce, verifier, language, tenant: workspaceTenantSlug(tenant) }
  } catch {
    return null
  }
}

export async function googleWorkspaceEmail(code: string, verifier: string, nonce: string) {
  const exchange = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.BOOKING_GOOGLE_CLIENT_ID!,
      client_secret: process.env.BOOKING_GOOGLE_CLIENT_SECRET!,
      code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: callbackURL(),
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
  if (!exchange.ok) return null
  const { id_token: token } = await exchange.json() as { id_token?: unknown }
  if (typeof token !== 'string') return null

  const { payload } = await jwtVerify(token, googleJWKS, {
    algorithms: ['RS256'],
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: process.env.BOOKING_GOOGLE_CLIENT_ID!,
    requiredClaims: ['sub', 'iat', 'exp'],
  })
  if (
    payload.nonce !== nonce || payload.email_verified !== true || typeof payload.email !== 'string' ||
    (payload.azp !== undefined && payload.azp !== process.env.BOOKING_GOOGLE_CLIENT_ID) ||
    (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp === undefined)
  ) return null

  const email = payload.email.trim().toLowerCase()
  // Invitations are addressed to an email only where Google is authoritative for the address.
  return email.endsWith('@gmail.com') || (typeof payload.hd === 'string' && payload.hd.length > 0) ? email : null
}

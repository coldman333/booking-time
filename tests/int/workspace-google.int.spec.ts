// @vitest-environment node
import { createHash } from 'node:crypto'
import { generateKeyPair, SignJWT } from 'jose'
import type { Payload } from 'payload'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { googleWorkspaceEmail, readGoogleReturnOrigin, readGoogleWorkspaceFlow, startGoogleWorkspaceLogin } from '@/booking/workspace/google'

const keys = generateKeyPair('RS256')
vi.mock('jose', async (importOriginal) => ({
  ...await importOriginal<typeof import('jose')>(),
  createRemoteJWKSet: () => async () => (await keys).publicKey,
}))

const app = { secret: 'workspace-oauth-test-only' } as Payload
const client = 'workspace-client.example'

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://booking.example.com')
  vi.stubEnv('BOOKING_GOOGLE_CLIENT_ID', client)
  vi.stubEnv('BOOKING_GOOGLE_CLIENT_SECRET', 'workspace-client-test-only')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('workspace Google login', () => {
  it('binds the tenant, language, state, nonce and PKCE verifier to a signed flow', async () => {
    const { flow, url } = await startGoogleWorkspaceLogin(app, 'en', 'team-a')
    const claims = await readGoogleWorkspaceFlow(app, flow)
    expect(claims).toMatchObject({ language: 'en', tenant: 'team-a' })
    expect(url.origin).toBe('https://accounts.google.com')
    expect(url.searchParams.get('redirect_uri')).toBe('https://booking.example.com/api/workspace-auth/google-callback')
    expect(url.searchParams.get('state')).toBe(claims?.state)
    expect(url.searchParams.get('nonce')).toBe(claims?.nonce)
    expect(url.searchParams.get('code_challenge')).toBe(createHash('sha256').update(claims!.verifier).digest('base64url'))
    expect(await readGoogleWorkspaceFlow({ secret: 'different-test-key' } as Payload, flow)).toBeNull()
  })

  it('returns a tenant sign-in to its own domain through the registered callback', async () => {
    const { flow, url } = await startGoogleWorkspaceLogin(app, 'uk', 'team-a', 'https://team-a.example.org')
    const state = url.searchParams.get('state')
    expect(url.searchParams.get('redirect_uri')).toBe('https://booking.example.com/api/workspace-auth/google-callback')
    expect((await readGoogleWorkspaceFlow(app, flow))?.state).toBe(state)
    expect(await readGoogleReturnOrigin(app, state)).toBe('https://team-a.example.org')
    expect(await readGoogleReturnOrigin({ secret: 'different-test-key' } as Payload, state)).toBeNull()
    // The flow cookie shares the key but must not work as a return address.
    expect(await readGoogleReturnOrigin(app, flow)).toBeNull()
  })

  it('accepts an authoritative verified address and checks the nonce and audience', async () => {
    const issue = async (email: string, extra: Record<string, unknown> = {}, audience = client) => new SignJWT({
      email, email_verified: true, nonce: 'workspace-nonce', ...extra,
    })
      .setProtectedHeader({ alg: 'RS256' }).setIssuer('https://accounts.google.com')
      .setAudience(audience).setSubject('google-user').setIssuedAt().setExpirationTime('5m')
      .sign((await keys).privateKey)

    const exchange = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', exchange)
    exchange.mockResolvedValueOnce(Response.json({ id_token: await issue('Staff@Example.com', { hd: 'example.com' }) }))
    expect(await googleWorkspaceEmail('code', 'workspace-verifier', 'workspace-nonce')).toBe('staff@example.com')
    expect(exchange.mock.calls[0]?.[1]?.body?.toString()).toContain('code_verifier=workspace-verifier')

    exchange.mockResolvedValueOnce(Response.json({ id_token: await issue('staff@example.com') }))
    expect(await googleWorkspaceEmail('code', 'workspace-verifier', 'workspace-nonce')).toBeNull()
    exchange.mockResolvedValueOnce(Response.json({ id_token: await issue('staff@gmail.com') }))
    expect(await googleWorkspaceEmail('code', 'workspace-verifier', 'different-nonce')).toBeNull()
    exchange.mockResolvedValueOnce(Response.json({ id_token: await issue('staff@gmail.com', {}, 'other-client') }))
    await expect(googleWorkspaceEmail('code', 'workspace-verifier', 'workspace-nonce')).rejects.toThrow()
  })
})

// @vitest-environment node
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { NextRequest } from 'next/server'
import { APIError, getPayload, ValidationError, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import type { Tenant } from '@/payload-types'
import { isPayloadClientError, isPayloadError } from '@/utilities/payloadError'
import { configureTestEnvironment, testBaseURL } from '../helpers/testEnvironment'

// Loads the class again under another URL, as the production bundle does with its second copy of Payload.
const apiErrorPath = path.join(path.dirname(createRequire(import.meta.url).resolve('payload')), 'errors/APIError.js')
const { APIError: OtherAPIError } = await import(/* @vite-ignore */ `${pathToFileURL(apiErrorPath)}?copy`) as { APIError: typeof APIError }
const foreignStatus = (status: number) => Object.assign(new Error('from another library'), { status })

describe('Payload error check', () => {
  it('recognises client errors from either copy of Payload', () => {
    const other = new OtherAPIError('taken', 409, undefined, true)
    expect(other).not.toBeInstanceOf(APIError)
    for (const error of [other, new APIError('no', 401), new ValidationError({ errors: [] })]) {
      expect(isPayloadClientError(error)).toBe(true)
    }
  })

  it('leaves everything unexpected as a server error', () => {
    const unavailable = new OtherAPIError('unavailable', 503)
    expect(isPayloadError(unavailable)).toBe(true)
    for (const error of [
      unavailable, new APIError('broken'), new TypeError('bug'), foreignStatus(401), { ...unavailable, status: 400 }, null, 'text',
    ]) expect(isPayloadClientError(error)).toBe(false)
  })
})

describe('workspace sign-in errors', () => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const email = `sign-in-${suffix}@example.com`
  const baseDomain = process.env.BOOKING_BASE_DOMAIN
  let payload: Payload
  let tenant: Tenant

  beforeAll(async () => {
    configureTestEnvironment()
    process.env.BOOKING_BASE_DOMAIN = 'booking-test.local'
    const { default: config } = await import('@/payload.config')
    payload = await getPayload({ config: await config })
    tenant = await payload.create({ collection: 'tenants', data: { name: 'Sign-in', slug: `sign-in-${suffix}`, status: 'active', tier: 'free', maxResources: 1 } })
    await payload.create({ collection: 'users', data: { email, password: 'test-password', roles: ['super-admin'] } })
  }, 60_000)

  afterEach(() => { vi.restoreAllMocks() })

  afterAll(async () => {
    if (baseDomain === undefined) delete process.env.BOOKING_BASE_DOMAIN
    else process.env.BOOKING_BASE_DOMAIN = baseDomain
    if (!payload) return
    await payload.delete({ collection: 'users', where: { email: { equals: email } } })
    if (tenant) {
      await payload.delete({ collection: 'booking-settings', where: { tenant: { equals: tenant.id } } })
      await payload.delete({ collection: 'tenants', id: tenant.id })
    }
    await payload.db.destroy?.()
  }, 60_000)

  async function signIn() {
    const { POST } = await import('@/app/(frontend)/api/workspace-auth/[action]/route')
    const host = `${tenant.slug}.booking-test.local:3100`
    return POST(new NextRequest(`${testBaseURL}/api/workspace-auth/login`, {
      method: 'POST',
      headers: { host, origin: `http://${host}` },
      body: new URLSearchParams({ email, password: 'wrong-password', lang: 'en' }),
    }), { params: Promise.resolve({ action: 'login' }) })
  }

  it('returns a wrong password to the login page', async () => {
    const response = await signIn()
    expect(response.status).toBe(303)
    expect(new URL(response.headers.get('location')!).pathname).toBe('/en/workspace/login')
    expect(new URL(response.headers.get('location')!).searchParams.get('error')).toBe('sign-in')
  })

  it('does the same when the other copy of Payload refuses the sign-in', async () => {
    vi.spyOn(payload, 'login').mockRejectedValue(new OtherAPIError('wrong password', 401))
    expect((await signIn()).status).toBe(303)
  })

  it('does not disguise an unexpected error as a wrong password', async () => {
    vi.spyOn(payload, 'login').mockRejectedValue(foreignStatus(401))
    await expect(signIn()).rejects.toThrow('from another library')
  })
})

// @vitest-environment node
import path from 'node:path'
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { configureTestEnvironment } from '../helpers/testEnvironment'

let payload: Payload
let tenantA: number
let tenantB: number
let adminA: PayloadRequest
let adminB: PayloadRequest
let pageA: number
let pageB: number
const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

describe('tenant page isolation and publishing', () => {
  beforeAll(async () => {
    configureTestEnvironment()
    process.env.BOOKING_BASE_DOMAIN = 'booking-test.local'
    const { default: config } = await import('@/payload.config')
    payload = await getPayload({ config: await config })
    tenantA = (await payload.create({ collection: 'tenants', data: { name: 'Pages A', slug: `pages-a-${suffix}`, status: 'active', maxResources: 1 } })).id
    tenantB = (await payload.create({ collection: 'tenants', data: { name: 'Pages B', slug: `pages-b-${suffix}`, status: 'active', maxResources: 1 } })).id
    const userA = await payload.create({ collection: 'users', data: { email: `pages-a-${suffix}@example.com`, password: 'test-password', roles: [], tenants: [{ tenant: tenantA, roles: ['tenant-admin'] }] } })
    const userB = await payload.create({ collection: 'users', data: { email: `pages-b-${suffix}@example.com`, password: 'test-password', roles: [], tenants: [{ tenant: tenantB, roles: ['tenant-admin'] }] } })
    const request = (user: typeof userA, tenant: number) => createLocalReq({ user: { ...user, collection: 'users' }, req: { headers: new Headers({ cookie: `payload-tenant=${tenant}` }) } }, payload)
    adminA = await request(userA, tenantA)
    adminB = await request(userB, tenantB)
  }, 60_000)

  afterAll(async () => {
    if (!payload) return
    await payload.delete({ collection: 'pages', where: { tenant: { in: [tenantA, tenantB].filter(Boolean) } } })
    await payload.delete({ collection: 'media', where: { tenant: { in: [tenantA, tenantB].filter(Boolean) } } })
    await payload.delete({ collection: 'users', where: { email: { in: [`pages-a-${suffix}@example.com`, `pages-b-${suffix}@example.com`] } } })
    await payload.delete({ collection: 'booking-settings', where: { tenant: { in: [tenantA, tenantB].filter(Boolean) } } })
    await payload.delete({ collection: 'tenants', where: { id: { in: [tenantA, tenantB].filter(Boolean) } } })
    await payload.db.destroy?.()
  }, 60_000)

  it('allows each administrator to manage their own pages and denies the other tenant', async () => {
    pageA = (await payload.create({ collection: 'pages', data: { tenant: tenantA, language: 'uk', slug: 'home', title: 'Home A', layout: [{ blockType: 'booking' }], hero: { type: 'none' }, _status: 'published' }, req: adminA, overrideAccess: false })).id
    pageB = (await payload.create({ collection: 'pages', data: { tenant: tenantB, language: 'uk', slug: 'home', title: 'Home B', layout: [{ blockType: 'booking' }], hero: { type: 'none' }, _status: 'published' }, req: adminB, overrideAccess: false })).id
    for (const [req, own, other] of [[adminA, pageA, pageB], [adminB, pageB, pageA]] as const) {
      const pages = await payload.find({ collection: 'pages', req, overrideAccess: false, depth: 0 })
      expect(pages.docs.map(({ id }) => id)).toContain(own)
      expect(pages.docs.map(({ id }) => id)).not.toContain(other)
      await expect(payload.update({ collection: 'pages', id: own, data: { title: 'Updated' }, req, overrideAccess: false })).resolves.toMatchObject({ title: 'Updated' })
      await expect(payload.findByID({ collection: 'pages', id: other, req, overrideAccess: false })).rejects.toThrow()
      await expect(payload.update({ collection: 'pages', id: other, data: { title: 'Forbidden' }, req, overrideAccess: false })).rejects.toThrow()
      await expect(payload.delete({ collection: 'pages', id: other, req, overrideAccess: false })).rejects.toThrow()
    }
    await expect(payload.create({ collection: 'pages', data: { tenant: tenantA, language: 'uk', slug: 'home', title: 'Duplicate', layout: [{ blockType: 'booking' }], hero: { type: 'none' } } })).rejects.toThrow()
    await expect(payload.create({ collection: 'pages', data: { tenant: tenantA, language: 'en', slug: 'home', title: 'English', layout: [{ blockType: 'booking' }], hero: { type: 'none' } }, req: adminA, overrideAccess: false })).resolves.toMatchObject({ language: 'en' })
  })

  it('exposes only published pages for the resolved public host', async () => {
    await payload.create({ collection: 'pages', data: { tenant: tenantA, language: 'en', slug: 'draft-page', title: 'Draft A', layout: [{ blockType: 'booking' }], hero: { type: 'none' }, _status: 'draft' }, draft: true })
    for (const [tenant, own, other] of [[`pages-a-${suffix}`, pageA, pageB], [`pages-b-${suffix}`, pageB, pageA]] as const) {
      const req = await createLocalReq({ req: { headers: new Headers({ host: `${tenant}.booking-test.local` }) } }, payload)
      const pages = await payload.find({ collection: 'pages', req, overrideAccess: false, depth: 0 })
      expect(pages.docs.map(({ id }) => id)).toContain(own)
      expect(pages.docs.map(({ id }) => id)).not.toContain(other)
      expect(pages.docs.map(({ title }) => title)).not.toContain('Draft A')
    }
  })

  it('rejects foreign media even in draft writes', async () => {
    const mediaB = await payload.create({ collection: 'media', data: { tenant: tenantB, alt: 'Tenant B image' }, filePath: path.resolve('public/your-logo.jpg'), req: adminB, overrideAccess: false })
    await expect(payload.create({ collection: 'pages', data: { tenant: tenantA, language: 'uk', slug: 'media-test', title: 'Foreign media', layout: [{ blockType: 'booking' }], hero: { type: 'none' }, brand: { logo: mediaB.id } }, draft: true, req: adminA, overrideAccess: false })).rejects.toThrow()
    const ownMedia = await payload.create({ collection: 'media', data: { tenant: tenantA, alt: 'Tenant A image' }, filePath: path.resolve('public/your-logo.jpg'), req: adminA, overrideAccess: false })
    await expect(payload.create({ collection: 'pages', data: { tenant: tenantA, language: 'uk', slug: 'media-test', title: 'Own media', layout: [{ blockType: 'booking' }], hero: { type: 'none' }, brand: { logo: ownMedia.id } }, draft: true, req: adminA, overrideAccess: false })).resolves.toMatchObject({ title: 'Own media' })
  })

})

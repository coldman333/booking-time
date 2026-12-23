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
    pageA = (await payload.create({ collection: 'pages', data: { tenant: tenantA, slug: 'home', title: 'Home A', layout: [{ blockType: 'booking' }], hero: { type: 'none' }, _status: 'published' }, req: adminA, overrideAccess: false })).id
    pageB = (await payload.create({ collection: 'pages', data: { tenant: tenantB, slug: 'home', title: 'Home B', layout: [{ blockType: 'booking' }], hero: { type: 'none' }, _status: 'published' }, req: adminB, overrideAccess: false })).id
    for (const [req, own, other] of [[adminA, pageA, pageB], [adminB, pageB, pageA]] as const) {
      const pages = await payload.find({ collection: 'pages', req, overrideAccess: false, depth: 0 })
      expect(pages.docs.map(({ id }) => id)).toContain(own)
      expect(pages.docs.map(({ id }) => id)).not.toContain(other)
      await expect(payload.update({ collection: 'pages', id: own, data: { title: 'Updated', _status: 'published' }, req, overrideAccess: false })).resolves.toMatchObject({ title: 'Updated' })
      await expect(payload.findByID({ collection: 'pages', id: other, locale: 'en', draft: true, req, overrideAccess: false })).rejects.toThrow()
      await expect(payload.update({ collection: 'pages', id: other, data: { title: 'Forbidden' }, req, overrideAccess: false })).rejects.toThrow()
      await expect(payload.delete({ collection: 'pages', id: other, req, overrideAccess: false })).rejects.toThrow()
      const versions = await payload.findVersions({
        collection: 'pages', locale: 'uk', req, overrideAccess: false,
        where: { parent: { in: [own, other] } },
      })
      expect(versions.docs.length).toBeGreaterThan(0)
      expect(versions.docs.every(({ parent }) => parent === own)).toBe(true)
    }
    await expect(payload.create({ collection: 'pages', data: { tenant: tenantA, slug: 'home', title: 'Duplicate', layout: [{ blockType: 'booking' }], hero: { type: 'none' } } })).rejects.toThrow()
    await expect(payload.create({ collection: 'pages', locale: 'en', data: { tenant: tenantA, slug: 'home', title: 'Duplicate EN', layout: [{ blockType: 'booking' }], hero: { type: 'none' } }, req: adminA, overrideAccess: false })).rejects.toThrow()
  })

  it('exposes only published pages for the resolved public host', async () => {
    await payload.create({ collection: 'pages', locale: 'en', data: { tenant: tenantA, slug: 'draft-page', title: 'Draft A', layout: [{ blockType: 'booking' }], hero: { type: 'none' }, _status: 'draft' }, draft: true })
    for (const [tenant, own, other] of [[`pages-a-${suffix}`, pageA, pageB], [`pages-b-${suffix}`, pageB, pageA]] as const) {
      const req = await createLocalReq({ req: { headers: new Headers({ host: `${tenant}.booking-test.local` }) } }, payload)
      const pages = await payload.find({ collection: 'pages', req, overrideAccess: false, depth: 0 })
      expect(pages.docs.map(({ id }) => id)).toContain(own)
      expect(pages.docs.map(({ id }) => id)).not.toContain(other)
      expect(pages.docs.map(({ title }) => title)).not.toContain('Draft A')
    }
  })

  it('publishes and hides a locale independently on the same page', async () => {
    const req = { headers: new Headers({ host: `pages-a-${suffix}.booking-test.local` }) }
    const publicPage = (locale: 'uk' | 'en', draft = false) => payload.findByID({
      collection: 'pages', id: pageA, locale, fallbackLocale: false, draft, req, overrideAccess: false, disableErrors: true,
    })
    const english = {
      collection: 'pages' as const, id: pageA, locale: 'en' as const, fallbackLocale: false as const,
      req: adminA, overrideAccess: false,
    }
    const content = { title: 'English live', hero: { type: 'none' as const }, layout: [{ blockType: 'booking' as const }] }
    const ukrainian = await publicPage('uk')
    expect(ukrainian).toMatchObject({ id: pageA, title: 'Updated', _status: 'published' })
    expect(await publicPage('en')).toBeNull()

    await payload.update({ ...english, data: { ...content, _status: 'published' }, publishSpecificLocale: 'en' })
    expect(await publicPage('en')).toMatchObject({ id: pageA, title: 'English live', _status: 'published' })

    await payload.update({ ...english, data: { title: 'English draft' }, draft: true })
    expect(await publicPage('en')).toMatchObject({ title: 'English live' })
    expect(await publicPage('en', true)).toMatchObject({ title: 'English live' })
    expect(await payload.findByID({ ...english, draft: true })).toMatchObject({ title: 'English draft' })
    await expect(payload.update({ ...english, req: adminB, draft: true, data: { title: 'Foreign edit' } })).rejects.toThrow()

    await payload.update({ ...english, data: { title: 'English draft', _status: 'published' }, publishSpecificLocale: 'en' })
    expect(await publicPage('en')).toMatchObject({ title: 'English draft', _status: 'published' })
    await payload.update({ ...english, data: { _status: 'draft' } })
    expect(await publicPage('en')).toBeNull()
    expect(await publicPage('uk')).toMatchObject({ title: ukrainian?.title, layout: ukrainian?.layout, _status: 'published' })
  })

  it('rejects foreign media even in draft writes', async () => {
    const mediaB = await payload.create({ collection: 'media', data: { tenant: tenantB, alt: 'Tenant B image' }, filePath: path.resolve('public/booktime-og.png'), req: adminB, overrideAccess: false })
    await expect(payload.create({ collection: 'pages', data: { tenant: tenantA, slug: 'media-test', title: 'Foreign media', layout: [{ blockType: 'booking' }], hero: { type: 'none' }, brand: { logo: mediaB.id } }, draft: true, req: adminA, overrideAccess: false })).rejects.toThrow()
    const ownMedia = await payload.create({ collection: 'media', data: { tenant: tenantA, alt: 'Tenant A image' }, filePath: path.resolve('public/booktime-og.png'), req: adminA, overrideAccess: false })
    await expect(payload.create({ collection: 'pages', data: { tenant: tenantA, slug: 'media-test', title: 'Own media', layout: [{ blockType: 'booking' }], hero: { type: 'none' }, brand: { logo: ownMedia.id } }, draft: true, req: adminA, overrideAccess: false })).resolves.toMatchObject({ title: 'Own media' })
    const update = { collection: 'pages' as const, id: pageA, locale: 'en' as const, draft: true, req: adminA, overrideAccess: false }
    await expect(payload.update({ ...update, data: { meta: { image: mediaB.id } } })).rejects.toThrow('Page media must belong to the same organization.')
    await expect(payload.update({ ...update, data: { meta: { image: ownMedia.id } }, depth: 0 })).resolves.toMatchObject({ meta: { image: ownMedia.id } })
  })

})

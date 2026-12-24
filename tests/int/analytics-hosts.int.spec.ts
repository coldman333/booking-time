// @vitest-environment node
import { NextRequest } from 'next/server'
import { getPayload, type Payload } from 'payload'
import { isValidElement, type ReactNode } from 'react'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { demoTenantSlugs } from '@/site/analytics/config'
import { Tracker } from '@/site/analytics/Tracker'
import { generateTenantPreviewPath, tenantPreviewCookie } from '@/site/tenantPreview'
import { configureTestEnvironment } from '../helpers/testEnvironment'

const request = vi.hoisted(() => ({ headers: new Headers(), cookies: new Map<string, string>(), draft: false }))
vi.mock('next/headers', () => ({
  headers: async () => request.headers,
  cookies: async () => ({ get: (name: string) => request.cookies.has(name) ? { value: request.cookies.get(name) } : undefined }),
  draftMode: async () => ({ isEnabled: request.draft }),
}))
vi.mock('next/cache', async (original) => ({
  ...await original<object>(), unstable_cache: (run: unknown) => run, revalidatePath: () => {}, revalidateTag: () => {},
}))
// Page content is not under test, and it pulls in admin styles that Node cannot load.
vi.mock('@/blocks/RenderBlocks', () => ({ RenderBlocks: () => null }))
vi.mock('@/heros/RenderHero', () => ({ RenderHero: () => null }))
vi.mock('@/site/themes/tenantThemes', () => ({ tenantThemes: new Map() }))
vi.mock('geist/font/mono', () => ({ GeistMono: { variable: '' } }))
vi.mock('geist/font/sans', () => ({ GeistSans: { variable: '' } }))

const suffix = `${Date.now()}`
const customer = `customer-${suffix}`
const customDomain = `staging.customer-${suffix}.example`
const demo = demoTenantSlugs[0]
const created: number[] = []
let payload: Payload
let demoID: number
let demoPage: number
const platformPages: number[] = []

function hasTracker(node: ReactNode): boolean {
  if (Array.isArray(node)) return node.some(hasTracker)
  if (!isValidElement<{ children?: ReactNode }>(node)) return false
  return node.type === Tracker || hasTracker(node.props.children)
}

async function proxied(host: string, path: string) {
  const { proxy } = await import('@/proxy')
  return proxy(new NextRequest(`https://${host}${path}`, { headers: { host } }))
}

async function tenantPage(host: string, tenant: string) {
  request.headers = new Headers({ host })
  const { default: Page } = await import('@/app/(frontend)/tenant-sites/[tenant]/[lang]/[slug]/page')
  return hasTracker(await Page({ params: Promise.resolve({ tenant, lang: 'uk', slug: 'home' }) }))
}

async function platformLayout(headers: Record<string, string>) {
  request.headers = new Headers(headers)
  const { default: Layout } = await import('@/app/(frontend)/layout')
  return hasTracker(await Layout({ children: null }))
}

describe('analytics and search by host', () => {
  beforeAll(async () => {
    configureTestEnvironment()
    process.env.NEXT_PUBLIC_SERVER_URL = 'https://booktime.test'
    process.env.BOOKING_BASE_DOMAIN = 'booktime.test'
    const { default: config } = await import('@/payload.config')
    payload = await getPayload({ config: await config })
    for (const slug of [demo, customer]) {
      const { docs: [found] } = await payload.find({ collection: 'tenants', where: { slug: { equals: slug } }, limit: 1 })
      if (found) throw new Error(`${slug} already exists in the test database.`)
      const tenant = await payload.create({ collection: 'tenants', data: { name: slug, slug, status: 'active', maxResources: 1 } })
      created.push(tenant.id)
      const page = await payload.create({
        collection: 'pages', locale: 'uk',
        data: { tenant: tenant.id, slug: 'home', title: slug, hero: { type: 'none' }, layout: [{ blockType: 'booking' }], _status: 'published' },
      })
      if (slug === demo) [demoID, demoPage] = [tenant.id, page.id]
    }
    await payload.update({ collection: 'tenants', id: created[1], data: { customDomain } })
    await payload.update({ collection: 'tenants', id: created[1], data: { customDomainStatus: 'verified' } })
  }, 60_000)

  beforeEach(() => {
    process.env.NEXT_PUBLIC_SERVER_URL = 'https://booktime.test'
    process.env.BOOKING_BASE_DOMAIN = 'booktime.test'
    request.cookies.clear()
    request.draft = false
  })

  afterAll(async () => {
    if (!payload) return
    if (platformPages.length) await payload.delete({ collection: 'pages', where: { id: { in: platformPages } } })
    if (created.length) {
      await payload.delete({ collection: 'pages', where: { tenant: { in: created } } })
      await payload.delete({ collection: 'booking-settings', where: { tenant: { in: created } } })
      await payload.db.deleteMany({ collection: 'tenants', where: { id: { in: created } } })
    }
    await payload.db.destroy?.()
  }, 60_000)

  it('puts the tracker on a published demo page, never on a customer site or a preview', async () => {
    expect(await tenantPage(`${demo}.booktime.test`, demo)).toBe(true)
    expect(await tenantPage(`${customer}.booktime.test`, customer)).toBe(false)
    expect(await tenantPage(customDomain, customer)).toBe(false)

    const preview = await generateTenantPreviewPath({
      organization: { id: demoID, slug: demo }, pageId: demoPage, language: 'uk', slug: 'home', secret: payload.secret,
    })
    request.cookies.set(tenantPreviewCookie, new URL(String(preview)).searchParams.get('token') ?? '')
    expect(await tenantPage(`${demo}.booktime.test`, demo)).toBe(false)
  })

  it('puts the tracker on public platform pages only', async () => {
    expect(await platformLayout({ host: 'booktime.test' })).toBe(true)
    expect(await platformLayout({ host: 'booktime.test', 'x-booking-workspace': 'true' })).toBe(false)
    expect(await platformLayout({ host: `${customer}.booktime.test` })).toBe(false)
    request.draft = true
    expect(await platformLayout({ host: 'booktime.test' })).toBe(false)
  })

  it('verifies only the platform host with Google, and only when configured', async () => {
    const { generateMetadata } = await import('@/app/(frontend)/layout')
    request.headers = new Headers({ host: 'booktime.test' })
    delete process.env.GOOGLE_SITE_VERIFICATION
    expect(await generateMetadata()).not.toHaveProperty('verification')
    process.env.GOOGLE_SITE_VERIFICATION = 'code'
    try {
      expect(await generateMetadata()).toMatchObject({ verification: { google: 'code' } })
      request.headers = new Headers({ host: `${customer}.booktime.test` })
      expect(await generateMetadata()).not.toHaveProperty('verification')
    } finally {
      delete process.env.GOOGLE_SITE_VERIFICATION
    }
  })

  it('gives demos a robots.txt and keeps production hosts indexable', async () => {
    const robots = await proxied(`${demo}.booktime.test`, '/robots.txt')
    expect(robots.status).toBe(200)
    expect(await robots.text()).toBe(`User-agent: *\nAllow: /\n\nSitemap: https://${demo}.booktime.test/sitemap.xml\n`)
    expect((await proxied(`${customer}.booktime.test`, '/robots.txt')).status).toBe(404)
    for (const host of ['booktime.test', `${demo}.booktime.test`, `${customer}.booktime.test`, customDomain]) {
      const response = await proxied(host, '/')
      expect(response.status).toBe(200)
      expect(response.headers.has('x-robots-tag')).toBe(false)
    }
  })

  it('keeps every staging host out of search', async () => {
    process.env.NEXT_PUBLIC_SERVER_URL = 'https://staging.booktime.test'
    process.env.BOOKING_BASE_DOMAIN = 'staging.booktime.test'
    for (const host of ['staging.booktime.test', `${demo}.staging.booktime.test`, `${customer}.staging.booktime.test`]) {
      const response = await proxied(host, '/')
      expect(response.status).toBe(200)
      expect(response.headers.get('x-robots-tag')).toBe('noindex')
    }
  })

  it('lists the English home by its canonical address and no service pages', async () => {
    const { docs: [home] } = await payload.find({
      collection: 'pages', where: { slug: { equals: 'home' }, tenant: { exists: false } }, limit: 1,
    })
    if (!home) {
      const data = { title: 'Home', hero: { type: 'none' as const }, layout: [{ blockType: 'booking' as const }], _status: 'published' as const }
      const { id } = await payload.create({ collection: 'pages', locale: 'uk', data: { ...data, slug: 'home' } })
      platformPages.push(id)
      await payload.update({ collection: 'pages', id, locale: 'en', data })
    }
    const { GET } = await import('@/app/(frontend)/(sitemaps)/pages-sitemap.xml/route')
    const xml = await (await GET()).text()
    expect(xml).toContain('<loc>https://booktime.test/</loc>')
    expect(xml).toContain('<loc>https://booktime.test/en</loc>')
    for (const path of ['/en/home', '/search', '/posts']) expect(xml).not.toContain(`<loc>https://booktime.test${path}</loc>`)
  })

  it('stores the source with a lead without a schema change', async () => {
    const form = await payload.create({
      collection: 'forms',
      data: { title: `Source ${suffix}`, fields: [{ blockType: 'text', name: 'name' }], confirmationType: 'redirect', redirect: { url: '/' } },
    })
    const submissionData = [
      { field: 'name', value: 'Test' }, { field: 'utm_source', value: 'mail' }, { field: 'referrer', value: 'example.com' },
    ]
    const lead = await payload.create({ collection: 'form-submissions', data: { form: form.id, submissionData }, overrideAccess: false })
    try {
      const saved = await payload.findByID({ collection: 'form-submissions', id: lead.id, depth: 0 })
      expect(saved.submissionData).toMatchObject(submissionData)
    } finally {
      await payload.delete({ collection: 'form-submissions', id: lead.id })
      await payload.delete({ collection: 'forms', id: form.id })
    }
  })
})

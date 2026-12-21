import { test, expect } from '@playwright/test'
import { getPayload } from 'payload'
import config from '../../src/payload.config'
import { testBaseURL } from '../helpers/testEnvironment'
import { homeStatic } from '../../src/endpoints/seed/home-static'
import { generateTenantPreviewPath } from '../../src/site/tenantPreview'
import { login } from '../helpers/login'

test.describe('Frontend', () => {
  test('can load homepage', async ({ page }) => {
    expect((await page.goto('/'))?.status()).toBe(200)
    await expect(page).toHaveTitle('BookingTime')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
  })

  test('opens the organization identified by the homepage host', async ({ page, request }) => {
    test.setTimeout(90_000)
    const suffix = `${Date.now()}-${test.info().retry}`
    const payload = await getPayload({ config, key: `frontend-hosts-${suffix}` })
    const port = new URL(testBaseURL).port
    const customDomain = `barbershop-${suffix}.example.com`
    const tenants = []
    const editor = { email: `locale-editor-${suffix}@example.com`, password: 'locale-editor-password' }

    try {
      for (const [slug, name, status] of [
        [`demo-barbershop-${suffix}`, 'Demo Barbershop', 'active'],
        [`demo-studio-${suffix}`, 'Demo Studio', 'active'],
        [`paused-studio-${suffix}`, 'Paused Studio', 'suspended'],
      ] as const) {
        tenants.push(await payload.create({ collection: 'tenants', data: { slug, name, status, maxResources: 1 } }))
      }
      const [barbershop, studio, paused] = tenants
      await payload.create({
        collection: 'users',
        data: { ...editor, roles: [], tenants: [{ tenant: barbershop.id, roles: ['tenant-admin'] }] },
      })
      const pages = new Map<number, number>()
      for (const tenant of [barbershop, studio]) {
        let id: number | undefined
        for (const language of ['uk', 'en'] as const) {
          const hero = { type: 'lowImpact' as const, richText: structuredClone(homeStatic.hero.richText!) }
          const heading = hero.richText!.root.children[0] as unknown as { children: { text: string }[] }
          heading.children[0].text = `${tenant.name} ${language}`
          const data = { title: `${tenant.name} ${language}`, layout: [{ blockType: 'booking' as const }], hero, _status: 'published' as const }
          if (id) {
            await payload.update({ collection: 'pages', id, locale: language, publishSpecificLocale: language, data })
          } else {
            const result = await payload.create({ collection: 'pages', locale: language, data: { tenant: tenant.id, slug: 'home', ...data } })
            id = result.id
            pages.set(tenant.id, id)
          }
        }
      }
      const draftPage = await payload.create({
        collection: 'pages',
        locale: 'en',
        data: { tenant: barbershop.id, slug: 'draft-only', title: 'Secret draft', layout: [{ blockType: 'booking' }], hero: { type: 'none' }, _status: 'draft' },
        draft: true,
      })
      for (const tenant of [barbershop, studio]) {
        const response = await page.goto(`http://${tenant.slug}.localhost:${port}/`)
        expect(response?.status()).toBe(200)
        await expect(page).toHaveTitle(`${tenant.name} uk`)
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${tenant.name} uk`)
        await expect(page.locator('html')).toHaveAttribute('lang', 'uk')
        const englishURL = `http://${tenant.slug}.localhost:${port}/en`
        await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', englishURL)
        await page.goto(`http://${tenant.slug}.localhost:${port}/en`)
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${tenant.name} en`)
        await expect(page.locator('html')).toHaveAttribute('lang', 'en')
        await expect(page).toHaveURL(englishURL)
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', englishURL)
      }

      const tenantHost = `${barbershop.slug}.localhost:${port}`
      const tenantHeaders = { host: tenantHost }
      expect((await request.get('/api/booking/resources', { headers: tenantHeaders })).status()).toBe(200)
      expect((await request.get('/admin/login')).status()).toBe(200)
      for (const path of [
        '/admin', '/admin/login', '/api/pages', '/api/graphql', '/api/payload-jobs',
        '/api/booking/resources/extra', '/auth/callback', '/login', '/en/admin', '/uk/api/pages',
        '/posts', '/en/missing', '/en/draft-only', `/tenant-sites/${studio.slug}/uk/home`,
      ]) {
        const response = await request.get(path, { headers: tenantHeaders, maxRedirects: 0 })
        expect(response.status(), path).toBe(404)
      }
      expect((await request.post('/api/booking/resources', { headers: tenantHeaders })).status()).toBe(404)
      expect((await request.get(`/tenant-sites/${barbershop.slug}/uk/home`)).status()).toBe(404)
      const platformWithRouteHeader = await request.get('/', {
        headers: { 'x-booking-site-route': `${barbershop.slug}/uk/home` },
      })
      expect(platformWithRouteHeader.status()).toBe(200)
      expect(await platformWithRouteHeader.text()).toContain('<title>BookingTime</title>')
      expect((await request.get('/api/booking/resources', { headers: { host: 'auth.localhost' } })).status()).toBe(404)

      const preview = await generateTenantPreviewPath({
        organization: barbershop,
        pageId: draftPage.id,
        language: 'en',
        slug: draftPage.slug,
        secret: payload.secret,
      })
      expect(preview).toContain('/tenant-preview?')
      const { pathname, search } = new URL(preview!)
      expect((await request.get(pathname + search, { headers: { host: `${studio.slug}.localhost:${port}` } })).status()).toBe(404)
      await page.goto(preview!)
      await expect(page).toHaveURL(`http://${tenantHost}/en/draft-only`)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Secret draft')

      await payload.update({ collection: 'tenants', id: barbershop.id, data: { customDomain } })
      const getCustomHome = () => request.get('/', { headers: { host: customDomain } })
      expect((await getCustomHome()).status()).toBe(404)
      await payload.update({ collection: 'tenants', id: barbershop.id, data: { customDomainStatus: 'verified' } })
      const customHome = await getCustomHome()
      expect(customHome.status()).toBe(200)
      expect(await customHome.text()).toContain('Demo Barbershop uk')
      const customEnglish = await request.get('/en', { headers: { host: customDomain } })
      expect(customEnglish.status()).toBe(200)
      expect(await customEnglish.text()).toContain('lang="en"')

      const sitemap = async () => (await request.get('/sitemap.xml', { headers: tenantHeaders })).text()
      const englishURL = `https://${customDomain}/en`
      expect(await sitemap()).toContain(englishURL)
      const bilingual = await request.get('/', { headers: tenantHeaders })
      expect(await bilingual.text()).toMatch(/hreflang="en"/i)

      await login({ page, user: editor })
      await page.context().addCookies([{ name: 'payload-tenant', value: String(barbershop.id), url: testBaseURL }])
      const editPath = `/admin/collections/pages/${pages.get(barbershop.id)}`
      expect((await page.goto(`${editPath}?locale=uk`))?.status()).toBe(200)
      await expect(page.locator('input[name="title"]')).toHaveValue('Demo Barbershop uk')
      expect((await page.goto(`${editPath}?locale=en`))?.status()).toBe(200)
      await expect(page.locator('input[name="title"]')).toHaveValue('Demo Barbershop en')
      const previewButton = page.locator('#preview-button')
      await expect(previewButton).toHaveAttribute('href', /\/tenant-preview\?/)
      const activePreview = new URL((await previewButton.getAttribute('href'))!)
      const previewResponse = await request.get(activePreview.pathname + activePreview.search, {
        headers: { host: customDomain },
        maxRedirects: 0,
      })
      expect(previewResponse.status()).toBe(303)
      expect(previewResponse.headers().location).toBe('/en')

      const englishStatus = async () => (await request.get('/en', { headers: tenantHeaders })).status()
      await page.locator('.doc-controls__dots').click()
      await page.getByRole('button', { name: 'Unpublish in English' }).click()
      await page.getByRole('button', { name: 'Confirm', exact: true }).click()
      await expect.poll(englishStatus).toBe(404)
      const ukrainian = await request.get('/', { headers: tenantHeaders })
      expect(ukrainian.status()).toBe(200)
      expect(await ukrainian.text()).not.toMatch(/hreflang="en"/i)
      expect(await sitemap()).not.toContain(englishURL)
      await page.locator('#action-save-popup button').click()
      await page.getByRole('button', { name: 'Publish in English' }).click()
      await expect.poll(englishStatus).toBe(200)
      expect(await sitemap()).toContain(englishURL)

      for (const slug of [paused.slug, `unknown-${suffix}`]) {
        const response = await page.goto(`http://${slug}.localhost:${port}/`)
        expect(response?.status()).toBe(404)
      }
    } finally {
      const ids = tenants.map(({ id }) => id)
      if (ids.length) {
        await payload.delete({ collection: 'users', where: { email: { equals: editor.email } } })
        await payload.delete({ collection: 'pages', where: { tenant: { in: ids } } })
        await payload.delete({ collection: 'booking-settings', where: { tenant: { in: ids } } })
        await payload.delete({ collection: 'tenants', where: { id: { in: ids } } })
      }
      await payload.db.destroy?.()
    }
  })
})

import { test, expect } from '@playwright/test'
import { login } from '../helpers/login'
import { seedTestUser, cleanupTestUser, testUser } from '../helpers/seedUser'

test.describe('Admin Panel', () => {
  test.beforeAll(async () => {
    await seedTestUser()
  })

  test.beforeEach(async ({ page }) => {
    await login({ page, user: testUser })
  })

  test.afterAll(async () => {
    await cleanupTestUser()
  })

  test('can sign in to the dashboard', async ({ page }) => {
    await expect(page.getByRole('link', { name: 'Users', exact: true }).first()).toBeVisible()
  })

  test('can navigate to list view', async ({ page }) => {
    await page.goto('/admin/collections/users')
    await expect(page).toHaveURL((url) => url.pathname === '/admin/collections/users')
    const listViewArtifact = page.locator('h1', { hasText: 'Users' }).first()
    await expect(listViewArtifact).toBeVisible()
  })

  test('can navigate to edit view', async ({ page }) => {
    await page.goto('/admin/collections/pages/create')
    await expect(page).toHaveURL(/\/admin\/collections\/pages\/[a-zA-Z0-9-_]+/)
    const editViewArtifact = page.locator('input[name="title"]')
    await expect(editViewArtifact).toBeVisible()
  })

  test('updates the platform sitemap when a published locale is hidden', async ({ page, request }) => {
    const slug = `platform-locales-${Date.now()}`
    const create = await page.request.post('/api/pages?locale=uk', {
      data: {
        slug, title: 'Platform UK', hero: { type: 'none' }, layout: [{ blockType: 'booking' }], _status: 'published',
      },
    })
    expect(create.ok(), await create.text()).toBe(true)
    const { doc } = await create.json()
    try {
      const edit = `/api/pages/${doc.id}?locale=en`
      const publish = await page.request.patch(`${edit}&publishSpecificLocale=en`, {
        data: { title: 'Platform EN', hero: { type: 'none' }, layout: [{ blockType: 'booking' }], _status: 'published' },
      })
      expect(publish.ok(), await publish.text()).toBe(true)
      const sitemap = async () => (await request.get('/pages-sitemap.xml')).text()
      const english = `/en/${slug}`
      expect((await request.get(english)).status()).toBe(200)
      expect(await sitemap()).toContain(`${english}</loc>`)
      expect(await sitemap()).toContain(`${english}</loc>`)

      const unpublish = await page.request.patch(edit, { data: { _status: 'draft' } })
      expect(unpublish.ok(), await unpublish.text()).toBe(true)
      expect((await request.get(english)).status()).toBe(404)
      expect((await request.get(`/${slug}`)).status()).toBe(200)
      const updatedSitemap = await sitemap()
      expect(updatedSitemap).not.toContain(`${english}</loc>`)
      expect(updatedSitemap).toContain(`/${slug}</loc>`)
    } finally {
      await page.request.delete(`/api/pages/${doc.id}`)
    }
  })
})

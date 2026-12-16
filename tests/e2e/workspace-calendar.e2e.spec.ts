import { expect, test } from '@playwright/test'
import { getPayload, type Payload } from 'payload'
import config from '../../src/payload.config'

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const slugs = [`workspace-a-${suffix}`, `workspace-b-${suffix}`, `workspace-private-${suffix}`]
const email = `workspace-e2e-${suffix}@example.com`
const password = 'test-password'
let payload: Payload
const tenants: number[] = []

test.describe('Authenticated workspace', () => {
  test.beforeAll(async () => {
    payload = await getPayload({ config })
    await payload.create({ collection: 'users', data: { email: `bootstrap-${suffix}@example.com`, password, roles: ['super-admin'] } })
    for (const [index, slug] of slugs.entries()) {
      const tenant = await payload.create({ collection: 'tenants', data: { name: `Workspace ${index}`, slug, status: 'active', tier: 'free', maxResources: 2 } })
      tenants.push(tenant.id)
      const resource = await payload.create({ collection: 'resources', data: { tenant: tenant.id, name: `Resource ${index}` } })
      const customer = await payload.create({ collection: 'customers', data: { tenant: tenant.id, email: `customer-${index}-${suffix}@example.com`, name: `Customer ${index}` } })
      const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv', dateStyle: 'short' }).format(new Date())
      const start = new Date(`${day}T10:00:00.000Z`)
      await payload.create({ collection: 'bookings', data: { tenant: tenant.id, resource: resource.id, customer: customer.id, startTime: start.toISOString(), endTime: new Date(+start + 1800000).toISOString(), status: 'confirmed', createdBy: 'admin' } })
    }
    await payload.create({ collection: 'users', data: { email, password, roles: [], tenants: [{ tenant: tenants[0], roles: ['staff'] }, { tenant: tenants[1], roles: ['staff'] }] } })
  })
  test.afterAll(async () => {
    if (!payload) return
    for (const collection of ['bookings', 'schedules', 'customers', 'resources', 'booking-settings'] as const) await payload.delete({ collection, where: { tenant: { in: tenants } } })
    await payload.delete({ collection: 'users', where: { email: { in: [email, `bootstrap-${suffix}@example.com`] } } })
    await payload.delete({ collection: 'tenants', where: { id: { in: tenants } } })
    await payload.db.destroy?.()
  })

  for (const [label, width, height] of [['desktop', 1280, 800], ['mobile', 390, 844]] as const) {
    test(`logs in and isolates switched organizations on ${label}`, async ({ page, request }) => {
      await page.setViewportSize({ width, height })
      expect((await request.get(`/api/workspace/${slugs[0]}?lang=en&action=calendar&from=2030-01-01&to=2030-01-02`)).status()).toBe(401)
      await page.goto(`/workspace/calendar?tenant=${slugs[0]}&lang=en`)
      await expect(page).toHaveURL(/workspace\/login/)
      await page.getByLabel('Email').fill(email)
      await page.getByLabel('Password').fill(password)
      await page.getByRole('button', { name: 'Sign in' }).click()
      await expect(page).toHaveURL(/workspace\/calendar/)
      await expect(page.getByRole('combobox', { name: 'Resource' }).locator('option', { hasText: 'Resource 0' })).toHaveCount(1)
      await expect(page.getByText('Customer 0', { exact: true }).filter({ visible: true }).first()).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      const own = await page.request.get(`/api/workspace/${slugs[0]}?lang=en&action=calendar&from=2030-01-01&to=2030-01-02`)
      expect(own.status()).toBe(200)
      expect((await page.request.get(`/api/workspace/${slugs[2]}?lang=en&action=calendar&from=2030-01-01&to=2030-01-02`)).status()).toBe(404)
      await page.getByLabel('Organization').selectOption(slugs[1])
      await page.getByRole('button', { name: 'Switch' }).click()
      await expect(page.getByRole('combobox', { name: 'Resource' }).locator('option', { hasText: 'Resource 1' })).toHaveCount(1)
      await expect(page.getByText('Customer 1', { exact: true }).filter({ visible: true }).first()).toBeVisible()
      await expect(page.getByText('Customer 0')).toHaveCount(0)
    })
  }
})

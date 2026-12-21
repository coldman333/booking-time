import { expect, test } from '@playwright/test'
import { getPayload, type Payload } from 'payload'
import config from '../../src/payload.config'
import { login } from '../helpers/login'

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const staff = { email: `slots-staff-${suffix}@example.com`, password: 'test-password' }
let payload: Payload
let tenantA: number
let tenantB: number

test.describe('Tenant free slots', () => {
  test.beforeAll(async () => {
    payload = await getPayload({ config })
    tenantA = (await payload.create({ collection: 'tenants', data: { name: 'Slots A', slug: `slots-a-${suffix}`, status: 'active', tier: 'free', maxResources: 2 } })).id
    tenantB = (await payload.create({ collection: 'tenants', data: { name: 'Slots B', slug: `slots-b-${suffix}`, status: 'active', tier: 'free', maxResources: 2 } })).id
    await payload.create({ collection: 'users', data: { email: `slots-platform-${suffix}@example.com`, password: 'test-password', roles: ['super-admin'] } })
    await payload.create({ collection: 'users', data: { ...staff, roles: [], tenants: [{ tenant: tenantA, roles: ['staff'] }] } })
    await payload.create({ collection: 'resources', data: { tenant: tenantA, name: 'Visible zone A' } })
    await payload.create({ collection: 'resources', data: { tenant: tenantB, name: 'Private zone B' } })
  })

  test.afterAll(async () => {
    if (!payload) return
    await payload.delete({ collection: 'resources', where: { tenant: { in: [tenantA, tenantB].filter(Boolean) } } })
    await payload.delete({ collection: 'booking-settings', where: { tenant: { in: [tenantA, tenantB].filter(Boolean) } } })
    await payload.delete({ collection: 'users', where: { email: { in: [staff.email, `slots-platform-${suffix}@example.com`] } } })
    await payload.delete({ collection: 'tenants', where: { id: { in: [tenantA, tenantB].filter(Boolean) } } })
    await payload.db.destroy?.()
  })

  for (const [label, width, height] of [['desktop', 1280, 800], ['mobile', 390, 844]] as const) {
    test(`shows only the selected tenant's resources on ${label}`, async ({ page, context }) => {
      await page.setViewportSize({ width, height })
      await login({ page, user: staff })
      await context.addCookies([{ name: 'payload-tenant', value: String(tenantA), url: 'http://127.0.0.1:3100' }])
      await page.goto('/admin/free-slots')
      const resource = page.getByLabel('Resource:')
      await expect(resource.locator('option')).toHaveCount(1)
      await expect(resource.locator('option')).toContainText('Visible zone A')
      await expect(resource).not.toContainText('Private zone B')
    })
  }
})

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

  test('keeps the team on the tenant domain through sign-in', async ({ page, request }) => {
    const [home, other] = ['a', 'b'].map((name) => `http://team-${name}-${suffix}.localhost:3100`)
    for (const [index, origin] of [home, other].entries()) {
      await payload.update({ collection: 'tenants', id: tenants[index], data: { customDomain: new URL(origin).hostname } })
      await payload.update({ collection: 'tenants', id: tenants[index], data: { customDomainStatus: 'verified' } })
    }

    await page.goto(`${home}/workspace/calendar?tenant=${slugs[0]}&lang=en`)
    await expect(page).toHaveURL(`${home}/en/workspace/login`)
    await page.goto(`${home}/workspace`)
    await expect(page).toHaveURL(`${home}/workspace/login`)
    await page.goto(`${home}/en/workspace`)
    await expect(page).toHaveURL(`${home}/en/workspace/login`)

    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill('wrong-password')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(`${home}/en/workspace/login?error=sign-in`)
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(`${home}/en/workspace/calendar`)
    await expect(page.getByText('Customer 0', { exact: true }).filter({ visible: true }).first()).toBeVisible()
    await page.goto(`${home}/workspace/`)
    await expect(page).toHaveURL(`${home}/workspace/calendar`)

    const query = 'lang=en&action=calendar&from=2030-01-01&to=2030-01-02'
    expect((await page.request.get(`${home}/api/workspace/${slugs[0]}?${query}`)).status()).toBe(200)
    expect((await page.request.get(`${home}/api/workspace/${slugs[1]}?${query}`)).status()).toBe(404)
    const session = (await page.context().cookies(home)).find(({ name }) => name.endsWith('booking-workspace-session'))!
    const cookie = `${session.name}=${session.value}`
    expect((await request.get(`${other}/api/workspace/${slugs[1]}?${query}`, { headers: { cookie } })).status()).toBe(401)

    await page.goto(`${home}/en/workspace/calendar`)
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(`${home}/en/workspace/login`)
    await page.goto(`${home}/en/workspace/calendar`)
    await expect(page).toHaveURL(`${home}/en/workspace/login`)
  })

  test('returns the Google callback to the tenant domain', async ({ request }) => {
    const { startGoogleWorkspaceLogin } = await import('../../src/booking/workspace/google')
    const origin = `http://team-c-${suffix}.localhost:3100`
    const { url } = await startGoogleWorkspaceLogin(payload, 'uk', slugs[0], origin)
    const state = url.searchParams.get('state')!
    const callback = await request.get('/api/workspace-auth/google-callback', { params: { state, code: 'test-code' }, maxRedirects: 0 })
    expect(callback.status()).toBe(303)
    const target = new URL(callback.headers().location)
    expect(target.origin + target.pathname).toBe(`${origin}/api/workspace-auth/google-callback`)
    expect(target.searchParams.get('code')).toBe('test-code')
    const forged = await request.get('/api/workspace-auth/google-callback', { params: { state: 'forged', code: 'test-code' }, maxRedirects: 0 })
    expect(new URL(forged.headers().location).pathname).toBe('/workspace/login')
  })

  test('opens the login from the workspace root on the platform', async ({ page }) => {
    await page.goto('/workspace/')
    await expect(page).toHaveURL(/127\.0\.0\.1:3100\/workspace\/login/)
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

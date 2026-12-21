// @vitest-environment node
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { configureTestEnvironment } from '../helpers/testEnvironment'

describe('shared billing catalog', () => {
  let payload: Payload
  let req: PayloadRequest
  let tenant: number
  let user: number
  let plan: number
  const suffix = Date.now().toString(36)
  const code = `billing-${suffix}`

  beforeAll(async () => {
    configureTestEnvironment()
    const { default: config } = await import('@/payload.config')
    payload = await getPayload({ config })
    const admin = await payload.create({
      collection: 'users', data: { email: `${code}@example.com`, password: 'test-password', roles: ['super-admin'] },
    })
    user = admin.id
    req = await createLocalReq({ user: { ...admin, collection: 'users' } }, payload)
    tenant = (await payload.create({
      collection: 'tenants',
      data: { name: 'Billing fixture', slug: code, status: 'active', maxResources: 2 },
    })).id
  }, 60_000)

  afterAll(async () => {
    if (!payload) return
    if (tenant) await payload.delete({ collection: 'tenant-subscriptions', where: { tenant: { equals: tenant } } })
    if (plan) {
      await payload.delete({ collection: 'billing-prices', where: { plan: { equals: plan } } })
      await payload.delete({ collection: 'billing-plans', id: plan })
    }
    if (tenant) {
      await payload.delete({ collection: 'booking-settings', where: { tenant: { equals: tenant } } })
      await payload.delete({ collection: 'tenants', id: tenant })
    }
    if (user) await payload.delete({ collection: 'users', id: user })
    await payload.db.destroy?.()
  })

  it('publishes new prices without changing the price already assigned to a tenant', async () => {
    const access = { req, overrideAccess: false, depth: 0 }
    plan = (await payload.create({
      ...access, collection: 'billing-plans', data: { code, name: 'Plan', active: true, maxResources: 3 },
    })).id
    const monthlyData = { plan, currency: 'USD', interval: 'month', status: 'published' } as const
    const first = await payload.create({
      ...access, collection: 'billing-prices', data: { ...monthlyData, name: 'Launch', amount: 2900 },
    })
    const current = await payload.create({
      ...access, collection: 'billing-prices', data: { ...monthlyData, name: 'Standard', amount: 3900 },
    })
    const annual = await payload.create({
      ...access, collection: 'billing-prices', data: { ...monthlyData, name: 'Annual', interval: 'year', amount: 36000 },
    })
    const seasonal = await payload.create({
      ...access, collection: 'billing-prices',
      data: { ...monthlyData, name: 'Black Friday', interval: 'year', amount: 24000, introPeriods: 1, renewalPrice: annual.id },
    })
    await payload.update({ ...access, collection: 'billing-plans', id: plan, data: { monthlyPrice: first.id } })
    await expect(payload.update({
      ...access, collection: 'billing-prices', id: first.id, data: { status: 'retired' },
    })).rejects.toThrow()
    await expect(payload.update({
      ...access, collection: 'billing-prices', id: first.id, data: { amount: 3100 },
    })).rejects.toThrow()

    const subscription = await payload.create({
      ...access, collection: 'tenant-subscriptions', data: { tenant, price: first.id, status: 'pending', discountPercent: 10 },
    })
    await expect(payload.update({
      ...access, collection: 'tenant-subscriptions', id: subscription.id, data: { status: 'active' },
    })).rejects.toThrow()
    await payload.update({
      ...access, collection: 'tenant-subscriptions', id: subscription.id,
      data: { status: 'active', startsAt: '2030-01-01T00:00:00.000Z', paidThrough: '2030-02-01T00:00:00.000Z',
        paymentConfirmedAt: '2030-01-01T00:00:00.000Z', paymentReference: 'fixture invoice' },
    })

    await payload.update({
      ...access, collection: 'billing-plans', id: plan, data: { monthlyPrice: current.id, annualPrice: seasonal.id },
    })
    await payload.update({ ...access, collection: 'billing-prices', id: first.id, data: { status: 'retired' } })
    await expect(payload.update({
      ...access, collection: 'tenant-subscriptions', id: subscription.id, data: { price: current.id },
    })).rejects.toThrow()
    await expect(payload.findByID({ ...access, collection: 'tenant-subscriptions', id: subscription.id }))
      .resolves.toMatchObject({ price: first.id, status: 'active', discountPercent: 10, paymentReference: 'fixture invoice' })
    await expect(payload.findByID({ ...access, collection: 'billing-prices', id: first.id }))
      .resolves.toMatchObject({ amount: 2900, status: 'retired' })
    await expect(payload.findByID({ ...access, collection: 'billing-plans', id: plan }))
      .resolves.toMatchObject({ monthlyPrice: current.id, annualPrice: seasonal.id })
    await expect(payload.findByID({ ...access, collection: 'tenants', id: tenant }))
      .resolves.toMatchObject({ tier: 'free', maxResources: 2, subscriptions: { docs: [subscription.id] } })
    await expect(payload.create({
      ...access, collection: 'tenant-subscriptions',
      data: { tenant, price: current.id, status: 'active', startsAt: '2030-01-01T00:00:00.000Z',
        paidThrough: '2030-02-01T00:00:00.000Z', paymentConfirmedAt: '2030-01-01T00:00:00.000Z',
        paymentReference: 'second fixture invoice' },
    })).rejects.toThrow()
  })
})

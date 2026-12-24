// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const steps = vi.hoisted(() => ({
  expire: vi.fn(), queue: vi.fn(), send: vi.fn(), clean: vi.fn(), error: vi.fn(),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({ getPayload: async () => ({ logger: { error: steps.error } }) }))
vi.mock('@/booking/jobs/expirePendingBookings', () => ({ expirePendingBookings: steps.expire }))
vi.mock('@/notifications/reminders', () => ({ queueReminders: steps.queue }))
vi.mock('@/notifications/deliver', () => ({ sendNotifications: steps.send, cleanNotifications: steps.clean }))

import { startNotificationWorker } from '@/notifications/worker'

const seconds = (count: number) => vi.advanceTimersByTimeAsync(count * 1000)

beforeEach(() => {
  vi.useFakeTimers()
  delete (globalThis as { bookingNotificationWorker?: boolean }).bookingNotificationWorker
  for (const step of Object.values(steps)) step.mockReset()
  steps.expire.mockResolvedValue(0)
  vi.stubEnv('NODE_ENV', 'production')
  for (const key of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_WEBHOOK_SECRET', 'BREVO_API_KEY', 'EMAIL_FROM_ADDRESS']) vi.stubEnv(key, '')
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

const connectTelegram = () => {
  vi.stubEnv('TELEGRAM_BOT_TOKEN', 'test-token')
  vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', 'test-webhook-secret')
}

it('expires bookings every five minutes without any notification keys', async () => {
  startNotificationWorker()
  await seconds(4)
  expect(steps.expire).toHaveBeenCalledTimes(1)
  await seconds(290)
  expect(steps.expire).toHaveBeenCalledTimes(1)
  await seconds(15)
  expect(steps.expire).toHaveBeenCalledTimes(2)
  expect(steps.queue).not.toHaveBeenCalled()
  expect(steps.send).not.toHaveBeenCalled()
})

it('lets messages out between full batches', async () => {
  connectTelegram()
  steps.expire.mockImplementationOnce(async (_, limit: number) => limit)
  startNotificationWorker()
  await seconds(7)
  expect(steps.expire).toHaveBeenCalledTimes(2)
  expect(steps.send.mock.invocationCallOrder[1]).toBeGreaterThan(steps.expire.mock.invocationCallOrder[0])
  expect(steps.send.mock.invocationCallOrder[1]).toBeLessThan(steps.expire.mock.invocationCallOrder[1])
})

it('keeps sending messages when expiring fails', async () => {
  connectTelegram()
  steps.expire.mockRejectedValue(new Error('no database'))
  startNotificationWorker()
  await seconds(10)
  expect(steps.error).toHaveBeenCalledTimes(1)
  expect(steps.send).toHaveBeenCalledTimes(3)
})

it('expires bookings when sending fails', async () => {
  connectTelegram()
  steps.send.mockRejectedValue(new Error('no network'))
  startNotificationWorker()
  await seconds(4)
  expect(steps.expire).toHaveBeenCalledTimes(1)
})

it('expires nothing from a local server', async () => {
  vi.stubEnv('NODE_ENV', 'development')
  connectTelegram()
  startNotificationWorker()
  await seconds(10)
  expect(steps.send).toHaveBeenCalled()
  expect(steps.expire).not.toHaveBeenCalled()
})

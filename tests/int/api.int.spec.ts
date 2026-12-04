import { getPayload, type Payload } from 'payload'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { configureTestEnvironment } from '../helpers/testEnvironment'

let payload: Payload

describe('API', () => {
  beforeAll(async () => {
    configureTestEnvironment()
    const { default: config } = await import('@/payload.config')
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })
  })

  afterAll(async () => {
    await payload?.db.destroy?.()
  })

  it('fetches users', async () => {
    const users = await payload.find({
      collection: 'users',
    })
    expect(users).toBeDefined()
  })
})

import { sql } from '@payloadcms/db-postgres'
import type { Payload, TaskConfig } from 'payload'

import { withBookingTenantTransaction } from '../requestTenant'
import { requireTransaction } from '@/access/tenantAccess'
import { defaultPendingExpiration } from '../utils/defaults'

/**
 * Expires unconfirmed bookings that nobody answered in time, at most `limit` per call, and returns how many.
 * Only successes count towards the limit, so a booking that cannot be saved never holds up other salons.
 */
export async function expirePendingBookings(payload: Payload, limit = 500) {
  const now = new Date().toISOString()
  const tenants = await payload.find({
    collection: 'tenants',
    where: { status: { equals: 'active' } },
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })

  let expired = 0
  for (const { id: tenantId } of tenants.docs) {
    if (expired >= limit) break
    const scope = { tenant: { equals: tenantId } }
    const { docs: [settings] } = await payload.find({
      collection: 'booking-settings',
      where: scope,
      limit: 1,
      depth: 0,
      select: { pendingExpiration: true },
      overrideAccess: true,
    })
    if (!(settings?.pendingExpiration?.enabled ?? defaultPendingExpiration.enabled)) continue

    const criteria = {
      ...scope,
      status: { equals: 'pending' },
      expiresAt: { less_than: now },
    }
    const { docs } = await payload.find({
      collection: 'bookings',
      where: criteria,
      sort: 'expiresAt',
      limit: limit - expired,
      depth: 0,
      overrideAccess: true,
    })
    for (const { id } of docs) {
      try {
        const changed = await withBookingTenantTransaction(payload, tenantId, async (req) => {
          const transaction = await requireTransaction(req)
          const { rows } = await transaction.execute(sql`
            SELECT id FROM bookings
            WHERE id = ${id} AND tenant_id = ${tenantId}
              AND status = 'pending' AND expires_at < ${now}
            FOR UPDATE
          `)
          if (!rows.length) return false

          await req.payload.update({
            collection: 'bookings',
            id,
            data: { status: 'expired' },
            req,
            depth: 0,
            overrideAccess: true,
          })
          return true
        })
        if (changed) expired++
      } catch (err) {
        payload.logger.warn({ err, id, tenantId }, 'expire job: update failed')
      }
    }
  }

  return expired
}

export const expirePendingBookingsTask: TaskConfig<'expirePendingBookings'> = {
  slug: 'expirePendingBookings',
  handler: async ({ req }) => ({ output: { expired: await expirePendingBookings(req.payload) } }),
  schedule: [{ cron: '*/15 * * * *', queue: 'background' }],
}

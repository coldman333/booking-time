import { sql } from '@payloadcms/db-postgres'
import type { TaskConfig } from 'payload'

import { withBookingTenantTransaction } from '../requestTenant'
import { requireTransaction } from '@/access/tenantAccess'
import { defaultPendingExpiration } from '../utils/defaults'

export const expirePendingBookingsTask: TaskConfig<'expirePendingBookings'> = {
  slug: 'expirePendingBookings',
  handler: async ({ req }) => {
    const now = new Date().toISOString()
    const tenants = await req.payload.find({
      collection: 'tenants',
      where: { status: { equals: 'active' } },
      pagination: false,
      depth: 0,
      overrideAccess: true,
    })

    let expired = 0
    for (const { id: tenantId } of tenants.docs) {
      const scope = { tenant: { equals: tenantId } }
      const { docs: [settings] } = await req.payload.find({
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
      const { docs } = await req.payload.find({
        collection: 'bookings',
        where: criteria,
        sort: 'expiresAt',
        limit: 500,
        depth: 0,
        overrideAccess: true,
      })
      for (const { id } of docs) {
        try {
          const changed = await withBookingTenantTransaction(req.payload, tenantId, async (req) => {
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
          req.payload.logger.warn({ err, id, tenantId }, 'expire job: update failed')
        }
      }
    }

    return { output: { expired } }
  },
  schedule: [{ cron: '*/15 * * * *', queue: 'background' }],
}

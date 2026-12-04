import type { TaskConfig } from 'payload'

export const expirePendingBookingsTask: TaskConfig<'expirePendingBookings'> = {
  slug: 'expirePendingBookings',
  handler: async ({ req }) => {
    const now = new Date().toISOString()
    const result = await req.payload.find({
      collection: 'bookings',
      where: {
        and: [
          { status: { equals: 'pending' } },
          { expiresAt: { less_than: now } },
        ],
      },
      limit: 500,
      depth: 0,
    })

    let updated = 0
    for (const doc of result.docs) {
      try {
        await req.payload.update({
          collection: 'bookings',
          id: (doc as { id: string | number }).id,
          data: { status: 'expired' },
        })
        updated++
      } catch (err) {
        req.payload.logger.warn({ err, id: (doc as { id: string | number }).id }, 'expire job: update failed')
      }
    }

    return { output: { expired: updated } }
  },
  schedule: [
    { cron: '*/15 * * * *', queue: 'background' },
  ],
}

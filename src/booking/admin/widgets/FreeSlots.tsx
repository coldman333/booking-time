import type { WidgetServerProps } from 'payload'
import { getBookingTenant } from '@/booking/requestTenant'
import { FreeSlotsView } from '@/booking/admin/views/FreeSlots'

export default async function FreeSlotsWidget({ req }: WidgetServerProps) {
  const tenant = await getBookingTenant(req)
  if (!tenant?.staff) return null

  const scope = { req, overrideAccess: false, where: { tenant: { equals: tenant.tenantId } } }
  const [userCount, bookingCount] = await Promise.all([
    req.payload.count({ collection: 'customers', ...scope }),
    req.payload.count({ collection: 'bookings', ...scope }),
  ])

  return (
    <>
      <div className="card">
        <FreeSlotsView />
      </div>
      <div className="card margin-top-10 m-6">
        <h3>Total Customers</h3>
        <p style={{ fontSize: '32px', fontWeight: 'bold' }}>{userCount.totalDocs}</p>
      </div>
      <div className="card margin-top-10">
        <h3>Total bookings</h3>
        <p style={{ fontSize: '32px', fontWeight: 'bold' }}>{bookingCount.totalDocs}</p>
      </div>
    </>
  )
}

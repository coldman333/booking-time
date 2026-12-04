import type { WidgetServerProps } from 'payload'
import { FreeSlotsView } from '@/booking/admin/views/FreeSlots'

export default async function FreeSlotsWidget({ req }: WidgetServerProps) {
  const { payload } = req

  // Fetch data server-side
  const userCount = await payload.count({ collection: 'customers' })
  const bookingCount = await payload.count({ collection: 'bookings' })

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

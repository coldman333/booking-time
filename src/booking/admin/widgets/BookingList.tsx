import type { WidgetServerProps } from 'payload'
import { getBookingTenant } from '@/booking/requestTenant'

export default async function BookingListWidget({ req }: WidgetServerProps) {
  const tenant = await getBookingTenant(req)
  if (!tenant?.staff) return null

  const bookings = await req.payload.find({
    collection: 'bookings',
    req,
    overrideAccess: false,
    where: {
      and: [
        { tenant: { equals: tenant.tenantId } },
        { startTime: { greater_than: new Date().toISOString() } },
      ],
    },
    sort: 'startTime',
  })

  const notChosen = req.i18n?.language === 'en' ? 'Service not chosen' : 'Послугу не обрано'

  return (
    <div className="card margin-top-10">
      <h3>Upcoming bookings</h3>
      {bookings.docs.map(({ id, customer, status, startTime, serviceSnapshot }) => (
        <div key={id} style={{ display: 'flex', justifyContent: 'space-between' }}>
          <h3>{typeof customer === 'object' && customer?.name}</h3>
          <p>{serviceSnapshot?.name ?? notChosen}</p>
          <p>{status}</p>
          <p>{startTime}</p>
        </div>
      ))}
    </div>
  )
}

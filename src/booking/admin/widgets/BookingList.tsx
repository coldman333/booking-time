import type { WidgetServerProps } from 'payload'
import { Booking, Customer } from '@/payload-types'

export default async function BookingListWidget({ req }: WidgetServerProps) {
  const { payload } = req

  // Fetch data server-side
  const bookings = await payload.find({
    collection: 'bookings',
    where: {
      startTime: {
        greater_than: new Date(),
      }
    },
  })
  console.log('bookingCount', bookings)

  return (
    <>
      <div
        className="card margin-top-10"
        style={{
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <h3>Total bookings</h3>
        <div
          className={' '}
          style={{
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {bookings?.docs?.map((item, key) => {
            const customer: Customer = item.customer as Customer ;
            return (
            <div
              key={item.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
              }}
            >
              <h3>{customer?.name}</h3>
              <p>{item.status}</p>
              <p>{item.startTime}</p>
            </div>
          )})}
        </div>

      </div>
    </>
  )
}

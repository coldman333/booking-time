import type { CollectionAfterChangeHook } from 'payload'

import { BOOKING_COLLECTION_SLUG, type BookingStatus } from '../types'

interface BookingDoc {
  id: string | number
  status: BookingStatus
  customer: string | number
  startTime: string
}

const formatStatus = (s: BookingStatus) => {
  const map: Record<BookingStatus, string> = {
    pending: 'Pending confirmation',
    confirmed: 'Confirmed',
    rejected: 'Rejected',
    cancelled: 'Cancelled',
    expired: 'Expired',
  }
  return map[s]
}

export const afterBookingStatusChange: CollectionAfterChangeHook = async ({
  doc,
  previousDoc,
  operation,
  req,
}) => {
  const booking = doc as unknown as BookingDoc
  const prev = previousDoc as unknown as BookingDoc | undefined

  if (operation === 'create' && booking.status === 'pending') {
    return doc
  }

  if (operation === 'update' && prev?.status === booking.status) {
    return doc
  }

  try {
    const customer = await req.payload.findByID({
      collection: 'customers',
      id: booking.customer,
      depth: 0,
    })

    const email = (customer as { email?: string })?.email
    if (!email) return doc

    await req.payload.sendEmail({
      to: email,
      subject: `Booking ${formatStatus(booking.status)}`,
      html: `<p>Your booking on <strong>${booking.startTime}</strong> is now: <strong>${formatStatus(booking.status)}</strong>.</p>`,
    })
  } catch (err) {
    req.payload.logger.error({ err, bookingId: booking.id }, 'Failed to send booking status email')
  }

  return doc
}

export const BOOKING_STATUS_HOOK_KEY = BOOKING_COLLECTION_SLUG

import type { CollectionAfterChangeHook } from 'payload'

import type { Booking } from '@/payload-types'
import { getRelationshipID } from '@/access/tenantAccess'
import { BOOKING_COLLECTION_SLUG, type BookingStatus } from '../types'

const statusLabels: Record<BookingStatus, string> = {
  pending: 'Pending confirmation',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  expired: 'Expired',
}

export const afterBookingStatusChange: CollectionAfterChangeHook<Booking> = async ({
  doc,
  previousDoc,
  operation,
  req,
}) => {
  if (operation === 'create' && doc.status === 'pending') return doc
  if (operation === 'update' && previousDoc?.status === doc.status) return doc

  const tenantId = getRelationshipID(doc.tenant)
  const customerId = getRelationshipID(doc.customer)
  if (!tenantId || !customerId) return doc

  try {
    const scope = { tenant: { equals: tenantId } }
    const { docs: [settings] } = await req.payload.find({
      collection: 'booking-settings',
      where: scope,
      limit: 1,
      depth: 0,
      select: { notifications: true },
      req,
      overrideAccess: true,
    })
    if (settings?.notifications?.enabled === false) return doc

    const { docs: [customer] } = await req.payload.find({
      collection: 'customers',
      where: { ...scope, id: { equals: customerId } },
      limit: 1,
      depth: 0,
      select: { email: true },
      req,
      overrideAccess: true,
    })
    if (!customer?.email) return doc

    const status = statusLabels[doc.status]
    const serviceName = doc.serviceSnapshot?.name
    await req.payload.sendEmail({
      to: customer.email,
      subject: `Booking ${status}`,
      ...(serviceName
        ? { text: `Your booking on ${doc.startTime} is now: ${status}.\nService: ${serviceName}` }
        : { html: `<p>Your booking on <strong>${doc.startTime}</strong> is now: <strong>${status}</strong>.</p>` }),
    })
  } catch (err) {
    req.payload.logger.error({ err, bookingId: doc.id, tenantId }, 'Failed to send booking status email')
  }

  return doc
}

export const BOOKING_STATUS_HOOK_KEY = BOOKING_COLLECTION_SLUG

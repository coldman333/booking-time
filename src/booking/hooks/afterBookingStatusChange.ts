import type { CollectionAfterChangeHook } from 'payload'

import type { Booking } from '@/payload-types'
import { getRelationshipID } from '@/access/tenantAccess'
import { BOOKING_COLLECTION_SLUG } from '../types'
import { isMissedVisit } from '../utils/isMissedVisit'
import { loadBookingEmail } from './loadBookingEmail'

export const afterBookingStatusChange: CollectionAfterChangeHook<Booking> = async ({
  doc,
  previousDoc,
  operation,
  req,
}) => {
  if (operation === 'create' && doc.status === 'pending') return doc
  if (operation === 'update' && previousDoc?.status === doc.status) return doc
  if (isMissedVisit(doc)) return doc

  try {
    const message = await loadBookingEmail(req, doc)
    if (message) await req.payload.sendEmail(message)
  } catch (err) {
    req.payload.logger.error({ err, bookingId: doc.id, tenantId: getRelationshipID(doc.tenant) }, 'Failed to send booking status email')
  }

  return doc
}

export const BOOKING_STATUS_HOOK_KEY = BOOKING_COLLECTION_SLUG

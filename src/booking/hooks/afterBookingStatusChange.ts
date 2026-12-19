import type { CollectionAfterChangeHook } from 'payload'

import type { Booking } from '@/payload-types'
import { getRelationshipID } from '@/access/tenantAccess'
import { getTenantSiteOrigin } from '@/site/tenantSiteURL'
import { BOOKING_COLLECTION_SLUG } from '../types'
import { bookingStatusEmail } from './bookingStatusEmail'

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
  const resourceId = getRelationshipID(doc.resource)
  if (!tenantId || !customerId || !resourceId) return doc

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

    const read = { limit: 1, depth: 0, req, overrideAccess: true } as const
    const [tenants, resources, pages] = await Promise.all([
      req.payload.find({ ...read, collection: 'tenants', where: { id: { equals: tenantId } } }),
      req.payload.find({ ...read, collection: 'resources', where: { ...scope, id: { equals: resourceId } },
        select: { name: true } }),
      req.payload.find({ ...read, collection: 'pages', locale: 'uk', draft: false,
        where: { ...scope, slug: { equals: 'home' }, _status: { equals: 'published' } },
        select: { brand: true } }),
    ])
    const tenant = tenants.docs[0]
    if (!tenant) return doc
    const brand = pages.docs[0]?.brand
    const logoID = getRelationshipID(brand?.logo)
    let logoURL: string | undefined
    if (logoID) {
      const { docs: [logo] } = await req.payload.find({
        ...read, collection: 'media', where: { ...scope, id: { equals: logoID } }, select: { url: true },
      })
      const origin = getTenantSiteOrigin(tenant)
      if (logo?.url && origin) {
        const url = new URL(logo.url, origin)
        if (url.protocol === 'https:') logoURL = url.href
      }
    }

    const message = bookingStatusEmail({
      booking: doc,
      organization: tenant.name,
      slug: tenant.slug,
      timeZone: tenant.timeZone ?? 'Europe/Kyiv',
      resource: resources.docs[0]?.name,
      color: brand?.primaryColor,
      logoURL,
    })
    await req.payload.sendEmail({ to: customer.email, ...message })
  } catch (err) {
    req.payload.logger.error({ err, bookingId: doc.id, tenantId }, 'Failed to send booking status email')
  }

  return doc
}

export const BOOKING_STATUS_HOOK_KEY = BOOKING_COLLECTION_SLUG

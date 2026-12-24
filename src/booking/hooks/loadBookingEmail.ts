import type { PayloadRequest } from 'payload'

import { getRelationshipID } from '@/access/tenantAccess'
import type { Booking } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'
import { getTenantSiteOrigin } from '@/site/tenantSiteURL'
import { bookingStatusEmail } from './bookingStatusEmail'

/** The email about a booking for its customer, or null when there is nobody to write to. */
export async function loadBookingEmail(
  req: PayloadRequest, booking: Booking, { reminder = false, language = 'uk' }: { reminder?: boolean; language?: TenantLanguage } = {},
) {
  const tenantId = getRelationshipID(booking.tenant)
  const customerId = getRelationshipID(booking.customer)
  const resourceId = getRelationshipID(booking.resource)
  if (!tenantId || !customerId || !resourceId) return null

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
  if (settings?.notifications?.enabled === false) return null

  const { docs: [customer] } = await req.payload.find({
    collection: 'customers',
    where: { ...scope, id: { equals: customerId } },
    limit: 1,
    depth: 0,
    select: { email: true },
    req,
    overrideAccess: true,
  })
  if (!customer?.email) return null

  const read = { limit: 1, depth: 0, req, overrideAccess: true } as const
  const [tenants, resources, pages] = await Promise.all([
    req.payload.find({ ...read, collection: 'tenants', where: { id: { equals: tenantId } } }),
    req.payload.find({ ...read, collection: 'resources', where: { ...scope, id: { equals: resourceId } },
      select: { name: true } }),
    req.payload.find({ ...read, collection: 'pages', locale: 'uk', draft: false,
      where: { ...scope, slug: { equals: 'home' }, _status: { equals: 'published' } },
      select: { brand: true, contact: true } }),
  ])
  const tenant = tenants.docs[0]
  if (!tenant || (reminder && tenant.status !== 'active')) return null
  const home = pages.docs[0]
  const brand = home?.brand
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
    booking,
    organization: tenant.name,
    slug: tenant.slug,
    timeZone: tenant.timeZone ?? 'Europe/Kyiv',
    resource: resources.docs[0]?.name,
    color: brand?.primaryColor,
    logoURL,
    language,
    reminder,
    address: reminder ? home?.contact?.address : undefined,
  })
  return { to: customer.email, ...message }
}

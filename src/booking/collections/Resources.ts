import type { CollectionConfig, CollectionBeforeChangeHook } from 'payload'
import { APIError } from 'payload'

import {
  RESOURCE_COLLECTION_SLUG,
  TIER_MAX_RESOURCES,
  type BookingSettingsShape,
  type BookingTier,
} from '../types'

const enforceResourceLimit: CollectionBeforeChangeHook = async ({ data, operation, req }) => {
  if (operation !== 'create') return

  const settings = (await req.payload.findGlobal({
    slug: 'booking-settings',
    depth: 0,
  })) as BookingSettingsShape | null

  const tier: BookingTier = settings?.tier ?? 'free'
  const max = settings?.maxResources ?? TIER_MAX_RESOURCES[tier]

  const { totalDocs } = await req.payload.count({
    collection: RESOURCE_COLLECTION_SLUG,
    where: { active: { equals: true } },
  })

  if (totalDocs >= max) {
    throw new APIError(
      `Resource limit reached for tier "${tier}" (${max}). Upgrade your plan to add more resources.`,
      402,
    )
  }
}

export const Resources: CollectionConfig = {
  slug: RESOURCE_COLLECTION_SLUG,
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'active'],
    group: 'Booking',
  },
  access: {
    read: () => true,
    create: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  hooks: {
    beforeChange: [enforceResourceLimit],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'description', type: 'textarea' },
    { name: 'active', type: 'checkbox', defaultValue: true },
  ],
  timestamps: true,
}

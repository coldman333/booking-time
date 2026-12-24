import type { CollectionConfig } from 'payload'

import { superAdminOnly } from '@/access/tenantAccess'

/**
 * Messages waiting to be sent, and a record of those that were. The unique key names the event, the
 * channel and the recipient, so nothing is queued twice however often the scheduler runs.
 */
export const Notifications: CollectionConfig = {
  slug: 'notifications',
  access: { read: superAdminOnly, create: () => false, update: () => false, delete: () => false },
  admin: { hidden: true },
  graphQL: false,
  lockDocuments: false,
  indexes: [{ fields: ['channel', 'status', 'nextAttemptAt'] }],
  fields: [
    { name: 'key', type: 'text', required: true, unique: true },
    { name: 'channel', type: 'select', options: ['telegram', 'email'], required: true },
    { name: 'kind', type: 'select', options: ['booking', 'reminder', 'broadcast'], required: true },
    { name: 'booking', type: 'relationship', relationTo: 'bookings', index: true, maxDepth: 0 },
    { name: 'chat', type: 'relationship', relationTo: 'telegram-chats', index: true, maxDepth: 0 },
    { name: 'link', type: 'relationship', relationTo: 'telegram-links', index: true, maxDepth: 0 },
    { name: 'broadcast', type: 'relationship', relationTo: 'telegram-broadcasts', index: true, maxDepth: 0 },
    { name: 'data', type: 'json' },
    { name: 'status', type: 'select', options: ['queued', 'sending', 'sent', 'failed', 'skipped'], required: true, defaultValue: 'queued' },
    { name: 'attempts', type: 'number', required: true, defaultValue: 0 },
    { name: 'nextAttemptAt', type: 'date', required: true },
    { name: 'claimedAt', type: 'date' },
    { name: 'error', type: 'text' },
  ],
}

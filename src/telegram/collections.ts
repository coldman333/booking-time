import type { CollectionConfig, Field } from 'payload'

import { isSuperAdmin, superAdminOnly } from '@/access/tenantAccess'

// The bot writes with trusted server code. People can only look, and only on the platform side.
const shared = {
  access: { read: superAdminOnly, create: () => false, update: () => false, delete: () => false },
  graphQL: false,
  lockDocuments: false,
} satisfies Partial<CollectionConfig>

const group = 'Telegram'
const visible = { group, hidden: ({ user }: { user: unknown }) => !isSuperAdmin(user as Parameters<typeof isSuperAdmin>[0]) }
const internal = { group, hidden: true }

const chat: Field = { name: 'chat', type: 'relationship', relationTo: 'telegram-chats', index: true, maxDepth: 1 }

export const TelegramChats: CollectionConfig = {
  ...shared,
  slug: 'telegram-chats',
  labels: { singular: { en: 'Subscriber', uk: 'Підписник' }, plural: { en: 'Subscribers', uk: 'Підписники' } },
  admin: {
    ...visible,
    useAsTitle: 'firstName',
    defaultColumns: ['firstName', 'username', 'source', 'subscribed', 'lastMessageAt', 'blockedAt'],
  },
  defaultSort: '-lastMessageAt',
  fields: [
    { name: 'telegramId', type: 'text', required: true, unique: true },
    { name: 'firstName', type: 'text' },
    { name: 'lastName', type: 'text' },
    { name: 'username', type: 'text' },
    { name: 'languageCode', type: 'text' },
    { name: 'source', type: 'text', admin: { description: 'The start parameter of the link that opened the bot.' } },
    {
      name: 'lead', type: 'checkbox', defaultValue: false,
      admin: { description: 'Came to BookTime itself, not only for a visit to a salon.' },
    },
    { name: 'subscribed', type: 'checkbox', defaultValue: true, admin: { description: 'BookTime news.' } },
    { name: 'bookingNotifications', type: 'checkbox', defaultValue: true },
    { name: 'soloRequestedAt', type: 'date' },
    { name: 'lastMessageAt', type: 'date' },
    { name: 'blockedAt', type: 'date' },
  ],
}

/** Who gets booking messages. A row without a chat is an unused one-time link. */
export const TelegramLinks: CollectionConfig = {
  ...shared,
  slug: 'telegram-links',
  labels: { singular: { en: 'Connection', uk: 'Підключення' }, plural: { en: 'Connections', uk: 'Підключення' } },
  admin: { ...visible, defaultColumns: ['kind', 'tenant', 'chat', 'linkedAt'] },
  fields: [
    { name: 'kind', type: 'select', options: ['staff', 'customer'], required: true },
    { name: 'tenant', type: 'relationship', relationTo: 'tenants', required: true, index: true, maxDepth: 1 },
    chat,
    { name: 'user', type: 'relationship', relationTo: 'users', index: true, maxDepth: 1 },
    { name: 'booking', type: 'relationship', relationTo: 'bookings', index: true, maxDepth: 1 },
    { name: 'language', type: 'select', options: ['uk', 'en'], required: true, defaultValue: 'uk' },
    { name: 'tokenHash', type: 'text', unique: true, hidden: true },
    { name: 'tokenExpiresAt', type: 'date', admin: { hidden: true } },
    { name: 'linkedAt', type: 'date' },
  ],
}

export const TelegramBroadcasts: CollectionConfig = {
  ...shared,
  slug: 'telegram-broadcasts',
  labels: { singular: { en: 'Broadcast', uk: 'Розсилка' }, plural: { en: 'Broadcasts', uk: 'Розсилки' } },
  admin: { ...visible, defaultColumns: ['createdAt', 'status', 'requestedBy', 'recipients', 'sent', 'failed'] },
  fields: [
    { name: 'status', type: 'select', options: ['draft', 'sending', 'done', 'cancelled'], required: true, defaultValue: 'draft', index: true },
    { name: 'groupId', type: 'text', required: true },
    { name: 'messageId', type: 'number', required: true },
    { name: 'requestedBy', type: 'text' },
    { name: 'recipients', type: 'number' },
    { name: 'sent', type: 'number' },
    { name: 'failed', type: 'number' },
    { name: 'finishedAt', type: 'date' },
  ],
}

/** Telegram repeats an update until it gets an answer; this remembers the ones already handled. */
export const TelegramUpdates: CollectionConfig = {
  ...shared,
  slug: 'telegram-updates',
  admin: internal,
  fields: [
    { name: 'updateId', type: 'text', required: true, unique: true },
    { name: 'done', type: 'checkbox', required: true, defaultValue: false },
    { name: 'attempts', type: 'number', required: true, defaultValue: 1 },
    { name: 'claimedAt', type: 'date' },
  ],
}

/** Which person a message in the support group came from, so that a reply finds them. */
export const TelegramSupportMessages: CollectionConfig = {
  ...shared,
  slug: 'telegram-support-messages',
  admin: internal,
  indexes: [{ fields: ['groupId', 'messageId'], unique: true }],
  fields: [
    { name: 'groupId', type: 'text', required: true },
    { name: 'messageId', type: 'number', required: true },
    { ...chat, required: true } as Field,
  ],
}

export const telegramCollections = [
  TelegramChats, TelegramLinks, TelegramBroadcasts, TelegramUpdates, TelegramSupportMessages,
]

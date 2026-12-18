import { postgresAdapter } from '@payloadcms/db-postgres'
import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import { BillingPlans, BillingPrices } from '@/billing/collections'
import { TenantSubscriptions } from '@/billing/TenantSubscriptions'
import { multiTenantPlugin } from '@payloadcms/plugin-multi-tenant'
import { s3Storage } from '@payloadcms/storage-s3'
import sharp from 'sharp'
import path from 'path'
import { buildConfig, PayloadRequest } from 'payload'
import { fileURLToPath } from 'url'

import { Categories } from './collections/Categories'
import { Media } from './collections/Media'
import { Pages } from './collections/Pages'
import { Posts } from './collections/Posts'
import { Users } from './collections/Users'
import { Tenants } from './collections/Tenants'
import { isSuperAdmin, superAdminOnly } from './access/tenantAccess'
import { Footer } from './Footer/config'
import { Header } from './Header/config'
import { plugins } from './plugins'
import { bookingPlugin } from './booking'
import { defaultLexical } from '@/fields/defaultLexical'
import { getServerSideURL } from './utilities/getURL'

const tenantCollections = [
  'resources',
  'services',
  'schedules',
  'bookings',
  'customers',
  'access-codes',
  'booking-settings',
]

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const mediaStorage = process.env.BOOKING_MEDIA_STORAGE ?? 'local'
if (mediaStorage !== 'local' && mediaStorage !== 'r2') {
  throw new Error(`Invalid BOOKING_MEDIA_STORAGE value: ${mediaStorage}`)
}
const r2Enabled = mediaStorage === 'r2'
const r2Variables = ['R2_BUCKET', 'R2_ENDPOINT', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'] as const
if (r2Enabled) {
  const missing = r2Variables.filter((name) => !process.env[name])
  if (missing.length) throw new Error(`Missing R2 configuration: ${missing.join(', ')}`)
}

const smtpHost = process.env.SMTP_HOST?.trim()
const smtpUser = process.env.SMTP_USER?.trim()
const smtpPass = process.env.SMTP_PASS
const smtpPortValue = process.env.SMTP_PORT?.trim()
const emailFromAddress = process.env.EMAIL_FROM_ADDRESS?.trim()
const emailFromName = process.env.EMAIL_FROM_NAME?.trim() || 'BookTime'

const smtpPort = Number(smtpPortValue)
const smtpConfigured = Boolean(smtpHost || smtpPortValue || smtpUser || smtpPass)
if (smtpConfigured) {
  if (!smtpHost || !smtpPortValue || !smtpUser || !smtpPass || !emailFromAddress) {
    const missing = Object.entries({
      SMTP_HOST: smtpHost,
      SMTP_PORT: smtpPortValue,
      SMTP_USER: smtpUser,
      SMTP_PASS: smtpPass,
      EMAIL_FROM_ADDRESS: emailFromAddress,
    }).filter(([, value]) => !value).map(([key]) => key)
    throw new Error(`Missing SMTP configuration: ${missing.join(', ')}`)
  }
  if (!/^\d+$/.test(smtpPortValue) || smtpPort < 1 || smtpPort > 65535) {
    throw new Error('SMTP_PORT must be an integer from 1 to 65535.')
  }
}

export default buildConfig({
  ...(smtpHost && smtpUser && smtpPass && emailFromAddress ? {
    email: nodemailerAdapter({
      defaultFromAddress: emailFromAddress,
      defaultFromName: emailFromName,
      transportOptions: {
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        requireTLS: smtpPort !== 465,
        auth: { user: smtpUser, pass: smtpPass },
      },
    }),
  } : {}),
  experimental: { localizeStatus: true },
  localization: {
    locales: [{ code: 'uk', label: 'Українська' }, { code: 'en', label: 'English' }],
    defaultLocale: 'uk',
    fallback: true,
  },
  admin: {
    components: {
      // The `BeforeLogin` component renders a message that you see while logging into your admin panel.
      // Feel free to delete this at any time. Simply remove the line below.
      beforeLogin: ['@/components/BeforeLogin'],
      // The `BeforeDashboard` component renders the 'welcome' block that you see after logging into your admin panel.
      // Feel free to delete this at any time. Simply remove the line below.
      // beforeDashboard: ['@/components/BeforeDashboard'],
    },
    dashboard: {
      widgets: [
        {
          slug: 'free-slots',
          Component: './booking/admin/widgets/FreeSlots.tsx#default',
          minWidth: 'small',
          maxWidth: 'full',
        },
        {
          slug: 'booking-list',
          Component: './booking/admin/widgets/BookingList.tsx#default',
          minWidth: 'small',
          maxWidth: 'full',
        },
      ],
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
    user: Users.slug,
    livePreview: {
      breakpoints: [
        {
          label: 'Mobile',
          name: 'mobile',
          width: 375,
          height: 667,
        },
        {
          label: 'Tablet',
          name: 'tablet',
          width: 768,
          height: 1024,
        },
        {
          label: 'Desktop',
          name: 'desktop',
          width: 1440,
          height: 900,
        },
      ],
    },
  },
  // This config helps us configure global or default features that the other editors can inherit
  editor: defaultLexical,
  db: postgresAdapter({
    migrationDir: path.resolve(dirname, 'migrations'),
    push: false,
    pool: {
      connectionString: process.env.DATABASE_URL || '',
    },
  }),
  collections: [Pages, Posts, Media, Categories, Users, Tenants, BillingPlans, BillingPrices, TenantSubscriptions],
  cors: [getServerSideURL()].filter(Boolean),
  globals: [Header, Footer],
  plugins: [
    ...plugins,
    s3Storage({
      enabled: r2Enabled,
      alwaysInsertFields: true,
      collections: { media: true },
      bucket: process.env.R2_BUCKET || '',
      config: {
        region: 'auto',
        endpoint: process.env.R2_ENDPOINT,
        forcePathStyle: true,
        credentials: {
          accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
          secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
        },
      },
    }),
    bookingPlugin(),
    multiTenantPlugin({
      cleanupAfterTenantDelete: false,
      userHasAccessToAllTenants: isSuperAdmin,
      collections: {
        resources: {},
        services: {},
        schedules: {},
        bookings: {},
        customers: {},
        'access-codes': {},
        'booking-settings': { isGlobal: true },
      },
      tenantField: {
        access: { update: () => false },
        admin: { allowCreate: false, allowEdit: false },
      },
      tenantsArrayField: {
        rowFields: [
          {
            name: 'roles',
            type: 'select',
            hasMany: true,
            required: true,
            defaultValue: ['staff'],
            options: [
              { label: 'Tenant administrator', value: 'tenant-admin' },
              { label: 'Staff', value: 'staff' },
            ],
          },
        ],
      },
    }),
    (config) => {
      for (const collection of config.collections ?? []) {
        // Payload's shared lock collection is reserved for platform editors.
        if (tenantCollections.includes(collection.slug) || ['users', 'tenants'].includes(collection.slug)) {
          collection.lockDocuments = false
        }
        if (!tenantCollections.includes(collection.slug)) continue
        for (const field of collection.fields) {
          if (field.type === 'relationship' && field.name === 'tenant') field.required = true
        }
      }
      return config
    },
  ],
  secret: process.env.PAYLOAD_SECRET,
  sharp,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  jobs: {
    access: {
      run: ({ req }: { req: PayloadRequest }): boolean => {
        if (isSuperAdmin(req.user)) return true

        const secret = process.env.CRON_SECRET
        if (!secret) return false

        // If there is no logged in user, then check
        // for the Vercel Cron secret to be present as an
        // Authorization header:
        const authHeader = req.headers.get('authorization')
        return authHeader === `Bearer ${secret}`
      },
    },
    tasks: [],
  },
}).then((config) => {
  const locks = config.collections.find(({ slug }) => slug === 'payload-locked-documents')
  if (locks) {
    locks.access = {
      ...locks.access,
      create: superAdminOnly,
      delete: superAdminOnly,
      // The admin dashboard queries locks for every signed-in user.
      read: ({ req }) => isSuperAdmin(req.user) || { id: { exists: false } },
      update: superAdminOnly,
    }
  }
  return config
})

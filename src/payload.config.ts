import { postgresAdapter } from '@payloadcms/db-postgres'
import { brevoAdapter } from './email/brevoAdapter'
import { BillingPayments } from '@/billing/BillingPayments'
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
import { EmployeePhotos } from './booking/collections/EmployeePhotos'
import { defaultLexical } from '@/fields/defaultLexical'
import { getServerSideURL } from './utilities/getURL'
import { Notifications } from './notifications/collection'
import { telegramCollections } from './telegram/collections'

const tenantCollections = [
  'resources',
  'employees',
  'employee-photos',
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

const brevoAPIKey = process.env.BREVO_API_KEY?.trim()
const emailFromAddress = process.env.EMAIL_FROM_ADDRESS?.trim()
const emailFromName = process.env.EMAIL_FROM_NAME?.trim() || 'BookTime'

if (brevoAPIKey && !emailFromAddress) {
  throw new Error('EMAIL_FROM_ADDRESS is required when BREVO_API_KEY is configured.')
}

export default buildConfig({
  ...(brevoAPIKey && emailFromAddress ? {
    email: brevoAdapter({ apiKey: brevoAPIKey, fromAddress: emailFromAddress, fromName: emailFromName }),
  } : {}),
  experimental: { localizeStatus: true },
  localization: {
    locales: [{ code: 'uk', label: 'Українська' }, { code: 'en', label: 'English' }],
    defaultLocale: 'uk',
    fallback: true,
  },
  admin: {
    components: {
      graphics: {
        Icon: '@/components/Logo/Logo#LogoMark',
        Logo: '@/components/Logo/Logo#Logo',
      },
    },
    meta: {
      titleSuffix: '· BookTime',
      description: 'Панель керування BookTime',
      defaultOGImageType: 'off',
      icons: [
        { rel: 'icon', url: '/favicon.ico', sizes: '32x32' },
        { rel: 'icon', url: '/favicon.svg', type: 'image/svg+xml' },
      ],
      openGraph: {
        siteName: 'BookTime',
        title: 'BookTime',
        description: 'Панель керування BookTime',
        images: [{ url: '/booktime-og.png', width: 1200, height: 630 }],
      },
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
  collections: [Pages, Posts, Media, Categories, Users, Tenants, BillingPlans, BillingPrices, TenantSubscriptions, BillingPayments, ...telegramCollections, Notifications, EmployeePhotos],
  cors: [getServerSideURL()].filter(Boolean),
  globals: [Header, Footer],
  plugins: [
    ...plugins,
    s3Storage({
      enabled: r2Enabled,
      alwaysInsertFields: true,
      collections: { media: true, 'employee-photos': { prefix: 'employee-photos' } },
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
        employees: {},
        'employee-photos': {},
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

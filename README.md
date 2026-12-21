# Payload Website Template

This is the official [Payload Website Template](https://github.com/payloadcms/payload/blob/3.x/templates/website). Use it to power websites, blogs, or portfolios from small to enterprise. This repo includes a fully-working backend, enterprise-grade admin panel, and a beautifully designed, production-ready website.

This template is right for you if you are working on:

- A personal or enterprise-grade website, blog, or portfolio
- A content publishing platform with a fully featured publication workflow
- Exploring the capabilities of Payload

Core features:

- [Pre-configured Payload Config](#how-it-works)
- [Authentication](#users-authentication)
- [Access Control](#access-control)
- [Layout Builder](#layout-builder)
- [Draft Preview](#draft-preview)
- [Live Preview](#live-preview)
- [On-demand Revalidation](#on-demand-revalidation)
- [SEO](#seo)
- [Search](#search)
- [Redirects](#redirects)
- [Jobs and Scheduled Publishing](#jobs-and-scheduled-publish)
- [Website](#website)

## Quick Start

To spin up this example locally, follow these steps:

### Clone

If you have not done so already, you need to have standalone copy of this repo on your machine. If you've already cloned this repo, skip to [Development](#development).

Use the `create-payload-app` CLI to clone this template directly to your machine:

```bash
pnpx create-payload-app my-project -t website
```

### Development

1. First [clone the repo](#clone) if you have not done so already
1. `cd my-project && cp .env.example .env` to copy the example environment variables
1. Start PostgreSQL (for example, `docker compose up -d --wait postgres`). Set `DATABASE_URL` in `.env` if using a different database.
1. Run `pnpm install --frozen-lockfile`, `pnpm payload migrate`, then `pnpm dev`.
1. Open `http://localhost:3001` with the example `PORT` in `.env`. Update `PORT` to use another local port.

That's it! Changes made in `./src` will be reflected in your app. Follow the on-screen instructions to login and create your first admin user. Then check out [Production](#production) once you're ready to build and serve your app, and [Deployment](#deployment) when you're ready to go live.

### Booking tenants

The first platform user created in a fresh database is the super-admin. From the Payload admin, create an active tenant, configure its active resource limit, and assign users a role for that organization. Select the organization before opening booking settings, slots, or the dashboard widgets.

Set `BOOKING_BASE_DOMAIN` to the suffix used for tenant booking requests. With the example environment, a tenant with slug `salon` uses `salon.localhost:3001`. Point that hostname to the local application. The booking API resolves the tenant from the request host. Staff use the platform host (localhost by default, or the host in `NEXT_PUBLIC_SERVER_URL`) or the explicit `BOOKING_ADMIN_HOST` and select their organization in the admin panel. The reverse proxy must preserve the original Host header.

To check homepage routing locally, open `http://localhost:3001/` for BookingTime. Create an active tenant named **Demo Barbershop** with slug `demo-barbershop` in Payload, then open `http://demo-barbershop.localhost:3001/` or `/en` to see its current homepage. The tenant's public URL remains visible while Next.js routes it internally by tenant, language and page slug. Unknown or inactive tenant hostnames return 404 for site pages.

A platform super-admin can save one custom hostname on a tenant. Confirm ownership with a DNS record, point traffic to the application, and configure the ingress to enforce HTTPS and preserve the original `Host`. After checking the certificate and hostname, set **Custom Domain Status** to **Verified**. The site and booking API then resolve that hostname to the active tenant. Changing the hostname resets verification. When changing `BOOKING_BASE_DOMAIN`, configure wildcard DNS and TLS for the new base before switching it. The tenant's slug determines its new subdomain, while its ID, bookings and verified custom domain stay associated with the same tenant.

The admin host serves `/admin` and Payload's API. On tenant hosts, `/api` is limited to the registered public booking endpoints and methods. `/auth` and `/login` are reserved for the future sign-in flow and currently return 404. `BOOKING_AUTH_HOST` reserves a separate callback host if configured.

### Organization landing pages

Tenant administrators manage **Pages** and **Media** and select their organization in the **Tenant** field. Create a page with slug `home` for each language (`uk` and `en`), add Hero, Content, CTA, Media or Booking blocks, and publish each language independently. Ukrainian pages open at `/`, English pages at `/en`. Only published translations appear in the language switcher. The booking calendar is shared between both versions.

Brand, contact details and SEO belong to each page. Media is stored in `.site-media` and served through tenant-scoped access checks. Include this directory in persistent storage and backups. Before starting the updated application, apply the migrations and move existing CMS uploads from `public/media` to `.site-media`, keeping their filenames.

The Preview action creates a five-minute link scoped to the organization, page and language. Public pages render per request. `/sitemap.xml` lists the organization's published pages using its verified custom domain, or its configured platform subdomain.

### Tenant site themes

Add a CSS module in `src/site/themes/` and register its `.site` class in
`tenantThemes.ts` under the tenant slug. Scope rules to `.site`. Shared
components read the CSS variables defined in `globals.css`. The theme applies
on the tenant subdomain and verified custom domain, across languages and draft
previews. A page's Brand primary color overrides the theme's primary color.
Tenants without an entry use the shared styles.

The platform's `/booking` and `/en/booking` use `booking-landing.module.css`.

## How it works

The Payload config is tailored specifically to the needs of most websites. It is pre-configured in the following ways:

### Collections

See the [Collections](https://payloadcms.com/docs/configuration/collections) docs for details on how to extend this functionality.

- #### Users (Authentication)

  Users are auth-enabled collections that have access to the admin panel and unpublished content. See [Access Control](#access-control) for more details.

  For additional help, see the official [Auth Example](https://github.com/payloadcms/payload/tree/3.x/examples/auth) or the [Authentication](https://payloadcms.com/docs/authentication/overview#authentication-overview) docs.

- #### Posts

  Posts are used to generate blog posts, news articles, or any other type of content that is published over time. All posts are layout builder enabled so you can generate unique layouts for each post using layout-building blocks, see [Layout Builder](#layout-builder) for more details. Posts are also draft-enabled so you can preview them before publishing them to your website, see [Draft Preview](#draft-preview) for more details.

- #### Pages

  All pages are layout builder enabled so you can generate unique layouts for each page using layout-building blocks, see [Layout Builder](#layout-builder) for more details. Pages are also draft-enabled so you can preview them before publishing them to your website, see [Draft Preview](#draft-preview) for more details.

- #### Media

  This is the uploads enabled collection used by pages, posts, and projects to contain media like images, videos, downloads, and other assets. It features pre-configured sizes, focal point and manual resizing to help you manage your pictures.

- #### Categories

  A taxonomy used to group posts together. Categories can be nested inside of one another, for example "News > Technology". See the official [Payload Nested Docs Plugin](https://payloadcms.com/docs/plugins/nested-docs) for more details.

### Globals

See the [Globals](https://payloadcms.com/docs/configuration/globals) docs for details on how to extend this functionality.

- `Header`

  The data required by the header on your front-end like nav links.

- `Footer`

  Same as above but for the footer of your site.

## Access control

Basic access control is setup to limit access to various content based based on publishing status.

- `users`: Users can access the admin panel and create or edit content.
- `posts`: Everyone can access published posts, but only users can create, update, or delete them.
- `pages`: Everyone can access published pages, but only users can create, update, or delete them.

For more details on how to extend this functionality, see the [Payload Access Control](https://payloadcms.com/docs/access-control/overview#access-control) docs.

## Layout Builder

Create unique page layouts for any type of content using a powerful layout builder. This template comes pre-configured with the following layout building blocks:

- Hero
- Content
- Media
- Call To Action
- Archive

Each block is fully designed and built into the front-end website that comes with this template. See [Website](#website) for more details.

## Lexical editor

A deep editorial experience that allows complete freedom to focus just on writing content without breaking out of the flow with support for Payload blocks, media, links and other features provided out of the box. See [Lexical](https://payloadcms.com/docs/rich-text/overview) docs.

## Draft Preview

All posts and pages are draft-enabled so you can preview them before publishing them to your website. To do this, these collections use [Versions](https://payloadcms.com/docs/configuration/collections#versions) with `drafts` set to `true`. This means that when you create a new post, project, or page, it will be saved as a draft and will not be visible on your website until you publish it. This also means that you can preview your draft before publishing it to your website. To do this, we automatically format a custom URL which redirects to your front-end to securely fetch the draft version of your content.

Since the front-end of this template is statically generated, this also means that pages, posts, and projects will need to be regenerated as changes are made to published documents. To do this, we use an `afterChange` hook to regenerate the front-end when a document has changed and its `_status` is `published`.

For more details on how to extend this functionality, see the official [Draft Preview Example](https://github.com/payloadcms/payload/tree/3.x/examples/draft-preview).

## Live preview

In addition to draft previews you can also enable live preview to view your end resulting page as you're editing content with full support for SSR rendering. See [Live preview docs](https://payloadcms.com/docs/live-preview/overview) for more details.

## On-demand Revalidation

We've added hooks to collections and globals so that all of your pages, posts, footer, or header changes will automatically be updated in the frontend via on-demand revalidation supported by Nextjs.

> Note: if an image has been changed, for example it's been cropped, you will need to republish the page it's used on in order to be able to revalidate the Nextjs image cache.

## SEO

This template comes pre-configured with the official [Payload SEO Plugin](https://payloadcms.com/docs/plugins/seo) for complete SEO control from the admin panel. All SEO data is fully integrated into the front-end website that comes with this template. See [Website](#website) for more details.

## Search

This template also pre-configured with the official [Payload Search Plugin](https://payloadcms.com/docs/plugins/search) to showcase how SSR search features can easily be implemented into Next.js with Payload. See [Website](#website) for more details.

## Redirects

If you are migrating an existing site or moving content to a new URL, you can use the `redirects` collection to create a proper redirect from old URLs to new ones. This will ensure that proper request status codes are returned to search engines and that your users are not left with a broken link. This template comes pre-configured with the official [Payload Redirects Plugin](https://payloadcms.com/docs/plugins/redirects) for complete redirect control from the admin panel. All redirects are fully integrated into the front-end website that comes with this template. See [Website](#website) for more details.

## Jobs and Scheduled Publish

We have configured [Scheduled Publish](https://payloadcms.com/docs/versions/drafts#scheduled-publish) which uses the [jobs queue](https://payloadcms.com/docs/jobs-queue/jobs) in order to publish or unpublish your content on a scheduled time. The tasks are run on a cron schedule and can also be run as a separate instance if needed.

> Note: When deployed on Vercel, depending on the plan tier, you may be limited to daily cron only.

## Website

This template includes a beautifully designed, production-ready front-end built with the [Next.js App Router](https://nextjs.org), served right alongside your Payload app in a instance. This makes it so that you can deploy both your backend and website where you need it.

Core features:

- [Next.js App Router](https://nextjs.org)
- [TypeScript](https://www.typescriptlang.org)
- [React Hook Form](https://react-hook-form.com)
- [Payload Admin Bar](https://github.com/payloadcms/payload/tree/3.x/packages/admin-bar)
- [TailwindCSS styling](https://tailwindcss.com/)
- [shadcn/ui components](https://ui.shadcn.com/)
- User Accounts and Authentication
- Fully featured blog
- Publication workflow
- Dark mode
- Pre-made layout building blocks
- SEO
- Search
- Redirects
- Live preview

### Cache

Although Next.js includes a robust set of caching strategies out of the box, Payload Cloud proxies and caches all files through Cloudflare using the [Official Cloud Plugin](https://www.npmjs.com/package/@payloadcms/payload-cloud). This means that Next.js caching is not needed and is disabled by default. If you are hosting your app outside of Payload Cloud, you can easily reenable the Next.js caching mechanisms by removing the `no-store` directive from all fetch requests in `./src/app/_api` and then removing all instances of `export const dynamic = 'force-dynamic'` from pages files, such as `./src/app/(pages)/[slug]/page.tsx`. For more details, see the official [Next.js Caching Docs](https://nextjs.org/docs/app/building-your-application/caching).

## Development

To spin up this example locally, follow the [Quick Start](#quick-start). Then [Seed](#seed) the database with a few pages, posts, and projects.

### Verification

Use Node.js 24.22.3 (`nvm use`) and pnpm 11.1.2. The CI workflow checks types, lint, the production build, and integration and browser tests.

Create a separate PostgreSQL database with a name ending in `_test`. Use its connection string for `BOOKING_TEST_DATABASE_URL`. Playwright starts its own app at `http://127.0.0.1:3100`.

```bash
pnpm install --frozen-lockfile
pnpm exec tsc --noEmit --incremental false
pnpm lint
export BOOKING_TEST_DATABASE_URL='postgresql://localhost:5432/booking_test'
export DATABASE_URL="$BOOKING_TEST_DATABASE_URL"
export PAYLOAD_SECRET=booking-time-test-only-secret
pnpm payload migrate
pnpm test:int
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

### Working with Postgres

Payload applies versioned [migrations](https://payloadcms.com/docs/database/migrations) from `src/migrations`. Automatic schema push is disabled in all environments. Apply pending migrations before booting the app or running a build that reads PostgreSQL.

```bash
pnpm payload migrate
pnpm payload migrate:status
```

Generate a new migration with `pnpm payload migrate:create <name>` after changing the Payload schema. Review and commit the generated migration, schema snapshot, and migration index together.

The initial migration creates the schema on an empty database. For an existing database created by schema push, make a backup and compare its catalog and migration history with the baseline on an isolated copy before choosing an adoption path. The initial migration's rollback drops the tables it creates. For a database with data, plan recovery from a verified backup and rehearse it on a copy.

### Docker

Copy `.env.example` to `.env` and set the application secrets. Compose supplies the PostgreSQL URL inside the container and exposes the development database on `127.0.0.1:5433` for host tools.

```bash
docker compose up -d --wait postgres
docker compose run --rm payload sh -c 'corepack enable && pnpm install --frozen-lockfile && pnpm payload migrate'
docker compose up payload
```

Open `http://localhost:3001/admin`. PostgreSQL uses a dedicated `postgres_data` volume.

### Seed

To seed the database with a few pages, posts, and projects you can click the 'seed database' link from the admin panel.

The seed script will also create a demo user for demonstration purposes only:

- Demo Author
  - Email: `demo-author@payloadcms.com`
  - Password: `password`

> NOTICE: seeding the database is destructive because it drops your current database to populate a fresh one from the seed template. Only run this command if you are starting a new project or can afford to lose your current data.

## Production

To run Payload in production, you need to build and start the Admin panel. To do so, follow these steps:

1. Prepare PostgreSQL and apply the reviewed migrations for the target schema before building. Follow [the migration instructions](#working-with-postgres) if the database already has data.
1. Invoke the `next build` script by running `pnpm build` in your project root. This creates a `.next` directory with a production-ready admin bundle.
1. Finally run `pnpm start` or `npm run start` to run Node in production and serve Payload from the `.build` directory.
1. When you're ready to go live, see Deployment below for more details.

### Deploying to Vercel

This template can also be deployed to Vercel for free. You can get started by choosing the Vercel DB adapter during the setup of the template or by manually installing and configuring it:

```bash
pnpm add @payloadcms/db-vercel-postgres
```

```ts
// payload.config.ts
import { vercelPostgresAdapter } from '@payloadcms/db-vercel-postgres'

export default buildConfig({
  // ...
  db: vercelPostgresAdapter({
    pool: {
      connectionString: process.env.POSTGRES_URL || '',
    },
  }),
  // ...
```

We also support Vercel's blob storage:

```bash
pnpm add @payloadcms/storage-vercel-blob
```

```ts
// payload.config.ts
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'

export default buildConfig({
  // ...
  plugins: [
    vercelBlobStorage({
      collections: {
        [Media.slug]: true,
      },
      token: process.env.BLOB_READ_WRITE_TOKEN || '',
    }),
  ],
  // ...
```

There is also a simplified [one click deploy](https://github.com/payloadcms/payload/tree/3.x/templates/with-vercel-postgres) to Vercel should you need it.

### Self-hosting

Before deploying your app, you need to:

1. Ensure your app builds and serves in production. See [Production](#production) for more details.
2. You can then deploy Payload as you would any other Node.js or Next.js application either directly on a VPS, DigitalOcean's Apps Platform, via Coolify or more. More guides coming soon.

You can also deploy your app manually, check out the [deployment documentation](https://payloadcms.com/docs/production/deployment) for full details.

## Questions

If you have any issues or questions, reach out to us on [Discord](https://discord.com/invite/payload) or start a [GitHub discussion](https://github.com/payloadcms/payload/discussions).

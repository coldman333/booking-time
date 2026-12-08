import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)
import { redirects } from './redirects'
import { tenantRouteHeader, tenantSitePrefix, tenantSitemapPath } from './src/site/sitePaths'

const NEXT_PUBLIC_SERVER_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.__NEXT_PRIVATE_ORIGIN || 'http://localhost:3000'

const nextConfig: NextConfig = {
  // Temporarily required on Windows until Next.js fixes Turbopack Sass resolution.
  // See: https://github.com/vercel/next.js/issues/86431
  sassOptions: {
    loadPaths: ['./node_modules/@payloadcms/ui/dist/scss/'],
  },
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
    qualities: [100],
    remotePatterns: [
      ...[NEXT_PUBLIC_SERVER_URL /* 'https://example.com' */].map((item) => {
        const url = new URL(item)

        return {
          hostname: url.hostname,
          protocol: url.protocol.replace(':', '') as 'http' | 'https',
        }
      }),
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  reactStrictMode: true,
  redirects,
  async rewrites() {
    // Keep the rewrite inside Next.js even when the ingress and the app use different origins.
    return {
      beforeFiles: [
        {
          source: '/sitemap.xml',
          has: [{ type: 'header', key: tenantRouteHeader, value: 'sitemap' }],
          destination: tenantSitemapPath,
        },
        {
          source: '/((?!_next/static/|favicon\\.ico$|favicon\\.svg$).*)',
          has: [{
            type: 'header',
            key: tenantRouteHeader,
            value: '(?<tenant>[a-z0-9-]+)/(?<lang>uk|en)/(?<slug>[a-zA-Z0-9_-]+)',
          }],
          destination: `/${tenantSitePrefix}/:tenant/:lang/:slug`,
        },
      ],
      afterFiles: [],
      fallback: [],
    }
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })

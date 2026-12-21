import type { Metadata } from 'next'

import { cn } from '@/utilities/ui'
import { GeistMono } from 'geist/font/mono'
import { GeistSans } from 'geist/font/sans'
import React from 'react'

import { AdminBar } from '@/components/AdminBar'
import { Footer } from '@/Footer/Component'
import { Header } from '@/Header/Component'
import { Providers } from '@/providers'
import { InitTheme } from '@/providers/Theme/InitTheme'
import { mergeOpenGraph } from '@/utilities/mergeOpenGraph'
import { draftMode, headers } from 'next/headers'
import { getPlatformHost, normalizeHost } from '@/site/hosts'
import { isTenantLanguage, platformPageLanguageHeader, tenantLanguageHeader, workspaceHeader } from '@/site/sitePaths'

import './globals.css'
import { getServerSideURL } from '@/utilities/getURL'

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const requestHeaders = await headers()
  const host = normalizeHost(requestHeaders.get('host'))
  const isPlatform = Boolean(host && host === getPlatformHost())
  const showPlatformChrome = isPlatform && requestHeaders.get(workspaceHeader) !== 'true'
  const preview = showPlatformChrome && (await draftMode()).isEnabled
  const pageLanguage = requestHeaders.get(isPlatform ? platformPageLanguageHeader : tenantLanguageHeader)
  const lang = isTenantLanguage(pageLanguage) ? pageLanguage : 'en'

  return (
    <html className={cn(GeistSans.variable, GeistMono.variable)} lang={lang} suppressHydrationWarning>
      <head>
        <InitTheme />
        <link href="/favicon.ico" rel="icon" sizes="32x32" />
        <link href="/favicon.svg" rel="icon" type="image/svg+xml" />
      </head>
      <body>
        <Providers>
          {showPlatformChrome && <AdminBar adminBarProps={{ preview }} />}
          {showPlatformChrome && <div className="contents" data-platform-chrome><Header /></div>}
          {children}
          {showPlatformChrome && <div className="contents" data-platform-chrome><Footer /></div>}
        </Providers>
      </body>
    </html>
  )
}

export const metadata: Metadata = {
  metadataBase: new URL(getServerSideURL()),
  openGraph: mergeOpenGraph(),
  twitter: {
    card: 'summary_large_image',
    creator: '@payloadcms',
  },
}

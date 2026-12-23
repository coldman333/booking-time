import { headers } from 'next/headers'
import Link from 'next/link'
import React from 'react'

import { Button } from '@/components/ui/button'
import { platformPageLanguageHeader, tenantLanguageHeader } from '@/site/sitePaths'

export default async function NotFound() {
  const requestHeaders = await headers()
  const english = (requestHeaders.get(tenantLanguageHeader) ?? requestHeaders.get(platformPageLanguageHeader)) === 'en'

  return (
    <div className="container py-28" lang={english ? 'en' : 'uk'}>
      <div className="prose max-w-none">
        <h1 style={{ marginBottom: 0 }}>404</h1>
        <p className="mb-4">{english ? 'This page could not be found.' : 'Такої сторінки немає.'}</p>
      </div>
      <Button asChild variant="default">
        <Link href={english ? '/en' : '/'}>{english ? 'Go home' : 'На головну'}</Link>
      </Button>
    </div>
  )
}

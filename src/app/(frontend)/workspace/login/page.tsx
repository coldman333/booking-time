import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'

import { authenticateWorkspace, isWorkspaceHost, workspaceCookieName, workspacePath, workspaceTenantSlug } from '@/booking/workspace/session'
import { WorkspaceSignIn } from '@/booking/workspace/WorkspaceSignIn'
import { defaultTenantLanguage, isTenantLanguage } from '@/site/sitePaths'

export const metadata: Metadata = {
  title: 'Booking Time · Team sign-in',
  robots: { index: false, follow: false },
}

type PageProps = { searchParams: Promise<{ tenant?: string; lang?: string; error?: string }> }

export default async function WorkspaceLoginPage({ searchParams }: PageProps) {
  const requestHeaders = await headers()
  if (!isWorkspaceHost(requestHeaders)) notFound()

  const params = await searchParams
  const language = isTenantLanguage(params.lang) ? params.lang : defaultTenantLanguage
  const tenant = workspaceTenantSlug(params.tenant)
  if (params.tenant !== undefined && !tenant) notFound()
  const session = await authenticateWorkspace(requestHeaders, (await cookies()).get(workspaceCookieName('session'))?.value)
  if (session && !params.error) redirect(workspacePath(language, tenant))

  return <WorkspaceSignIn language={language} tenant={tenant} failed={Boolean(params.error)} />
}

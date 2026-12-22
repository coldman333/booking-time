import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'

import { getWorkspaceSite, openTenantWorkspace, workspaceCookieName } from '@/booking/workspace/session'
import { WorkspaceSignIn } from '@/booking/workspace/WorkspaceSignIn'
import { isTenantLanguage, tenantWorkspacePath } from '@/site/sitePaths'

type Props = {
  params: Promise<{ tenant: string; lang: string }>
  searchParams: Promise<{ error?: string | string[] }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params
  return {
    title: `${lang === 'en' ? 'Team sign-in' : 'Вхід для команди'} · Booking Time`,
    robots: { index: false, follow: false },
  }
}

export default async function TenantWorkspaceLoginPage({ params, searchParams }: Props) {
  const { tenant: slug, lang } = await params
  if (!isTenantLanguage(lang)) notFound()

  const requestHeaders = await headers()
  const site = await getWorkspaceSite(requestHeaders)
  if (site?.tenant?.slug !== slug) notFound()

  const { error } = await searchParams
  const token = (await cookies()).get(workspaceCookieName('session'))?.value
  if (!error && await openTenantWorkspace(requestHeaders, slug, token)) redirect(tenantWorkspacePath(lang))

  return <WorkspaceSignIn language={lang} failed={Boolean(error)} />
}

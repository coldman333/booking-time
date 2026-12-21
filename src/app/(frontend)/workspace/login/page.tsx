import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'

import { googleWorkspaceEnabled } from '@/booking/workspace/google'
import { authenticateWorkspace, isWorkspaceHost, workspaceCookieName, workspacePath, workspaceTenantSlug } from '@/booking/workspace/session'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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

  const english = language === 'en'
  const provider = new URLSearchParams({ lang: language })
  if (tenant) provider.set('tenant', tenant)

  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 px-5 py-12">
      <h1 className="text-2xl font-semibold">{english ? 'Team sign-in' : 'Вхід для команди'}</h1>
      {params.error && <p role="alert" className="text-destructive">
        {english ? 'Sign-in failed. Use the account invited to the organization.' : 'Не вдалося увійти. Використайте обліковий запис, запрошений до організації.'}
      </p>}
      {googleWorkspaceEnabled() && (
        <Button asChild variant="outline">
          <a href={`/api/workspace-auth/google?${provider}`}>{english ? 'Sign in with Google' : 'Увійти через Google'}</a>
        </Button>
      )}
      <form method="post" action="/api/workspace-auth/login" className="grid gap-4">
        <input type="hidden" name="lang" value={language} />
        {tenant && <input type="hidden" name="tenant" value={tenant} />}
        <label className="grid gap-1">
          {english ? 'Email' : 'Електронна пошта'}
          <Input type="email" name="email" autoComplete="username" required />
        </label>
        <label className="grid gap-1">
          {english ? 'Password' : 'Пароль'}
          <Input type="password" name="password" autoComplete="current-password" required />
        </label>
        <Button type="submit">{english ? 'Sign in' : 'Увійти'}</Button>
      </form>
    </main>
  )
}

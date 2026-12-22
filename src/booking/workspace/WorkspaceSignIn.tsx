import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { TenantLanguage } from '@/site/sitePaths'

import { googleWorkspaceEnabled } from './google'

// On a tenant's own address the host identifies the organization, so `tenant` is passed only on the platform.
type Props = { language: TenantLanguage; tenant?: string }

export function WorkspaceSignIn({ language, tenant, failed }: Props & { failed: boolean }) {
  const english = language === 'en'
  const provider = new URLSearchParams({ lang: language })
  if (tenant) provider.set('tenant', tenant)

  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-6 px-5 py-12">
      <h1 className="text-2xl font-semibold">{english ? 'Team sign-in' : 'Вхід для команди'}</h1>
      {failed && <p role="alert" className="text-destructive">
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

export function WorkspaceSignOut({ language, tenant }: Props) {
  return (
    <form method="post" action="/api/workspace-auth/logout">
      <input type="hidden" name="lang" value={language} />
      {tenant && <input type="hidden" name="tenant" value={tenant} />}
      <Button type="submit" size="sm" variant="ghost">{language === 'en' ? 'Sign out' : 'Вийти'}</Button>
    </form>
  )
}

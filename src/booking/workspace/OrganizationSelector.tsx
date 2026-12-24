import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import type { Tenant } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'

import { WorkspaceSignOut } from './WorkspaceSignIn'

export function OrganizationSelector({ language, organizations, current, action, children }: {
  language: TenantLanguage; organizations: Pick<Tenant, 'id' | 'slug' | 'name'>[]; current: string; action: string
  children?: ReactNode
}) {
  const english = language === 'en'
  return (
    <div className="flex flex-wrap items-end gap-2">
      <form method="get" action={action} className="flex items-end gap-2">
        <input type="hidden" name="lang" value={language} />
        <label className="grid gap-1 text-sm">
          {english ? 'Organization' : 'Організація'}
          <select className="h-9 max-w-64 rounded-md border bg-background px-2" name="tenant" defaultValue={current}>
            {organizations.map(({ id, slug, name }) => <option key={id} value={slug}>{name}</option>)}
          </select>
        </label>
        {organizations.length > 1 && <Button type="submit" size="sm" variant="outline">{english ? 'Switch' : 'Перемкнути'}</Button>}
      </form>
      {children}
      <WorkspaceSignOut language={language} tenant={current} />
    </div>
  )
}

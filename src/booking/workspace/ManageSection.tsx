import type { Tenant } from '@/payload-types'
import type { TenantLanguage, WorkspaceSection } from '@/site/sitePaths'

import { CustomersManager } from './CustomersManager'
import { manageMessages } from './manageMessages'
import { ResourcesManager } from './ResourcesManager'
import { ServicesManager } from './ServicesManager'
import { StaffManager } from './StaffManager'

export const manageTitle = (section: WorkspaceSection, language: TenantLanguage) => manageMessages[language].titles[section]

/** The API checks the access again; `manager` only decides what the page offers. */
export function ManageSection({ section, language, tenant, manager }: {
  section: WorkspaceSection; language: TenantLanguage; tenant: Tenant; manager: boolean
}) {
  const timeZone = tenant.timeZone ?? 'Europe/Kyiv'
  const props = { language, tenant: tenant.slug }
  if (section === 'services') return <ServicesManager {...props} />
  if (section === 'resources') return <ResourcesManager {...props} />
  if (section === 'staff') return <StaffManager {...props} timeZone={timeZone} />
  return <CustomersManager {...props} manager={manager} timeZone={timeZone} />
}

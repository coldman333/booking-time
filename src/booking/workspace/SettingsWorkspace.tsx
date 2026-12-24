'use client'

import { useState, type ReactNode } from 'react'

import type { TenantLanguage, WorkspaceSection } from '@/site/sitePaths'

import styles from './calendar.module.css'
import { workspaceBillingMessages, workspaceMessages } from './workspaceMessages'
import { WorkspaceSidebar, type WorkspaceLinks } from './WorkspaceSidebar'

export function SettingsWorkspace({ language, logo, scheduleHref, settingsHref, links, page, organizationSelector, children }: {
  language: TenantLanguage
  logo?: ReactNode
  scheduleHref: string
  settingsHref?: string
  links?: WorkspaceLinks
  /** The settings page by default. */
  page?: { section: WorkspaceSection; title: string }
  organizationSelector: ReactNode
  children: ReactNode
}) {
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className={styles.workspace} data-sidebar-collapsed={collapsed}>
      <WorkspaceSidebar
        copy={workspaceMessages[language]}
        current={page?.section ?? 'settings'}
        logo={logo}
        scheduleHref={scheduleHref}
        settingsHref={settingsHref}
        links={links}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
      />
      <main className={styles.main}>
        <header className={styles.header}>
          <div className={styles.title}><h1>{page?.title ?? workspaceBillingMessages[language].settings}</h1>{organizationSelector}</div>
        </header>
        <div className={styles.settings}>{children}</div>
      </main>
    </div>
  )
}

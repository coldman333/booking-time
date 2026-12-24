'use client'

import { CalendarCheck2, CalendarDays, Layers, List, PanelLeftClose, PanelLeftOpen, Settings, Users } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'

import styles from './calendar.module.css'
import type { WorkspaceMessages } from './workspaceMessages'

const icons = [List, Users, Layers, CalendarDays, Settings]

export function WorkspaceSidebar({ copy, current, logo, scheduleHref, settingsHref, collapsed, setCollapsed, children }: {
  copy: WorkspaceMessages
  current: 'schedule' | 'settings'
  logo?: ReactNode
  scheduleHref: string
  /** Set only for people who may open the settings. */
  settingsHref?: string
  collapsed: boolean
  setCollapsed: (collapsed: boolean) => void
  children?: ReactNode
}) {
  const toggleLabel = collapsed ? copy.expandSidebar : copy.collapseSidebar

  return (
    <aside className={styles.sidebar} id="workspace-sidebar">
      <div className={styles.sidebarTop}>
        <div className={styles.brand}>
          {logo ?? <><span className={styles.brandIcon}><CalendarCheck2 /></span><span className={styles.brandLabel}>BookTime</span></>}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={styles.sidebarToggle}
          aria-label={toggleLabel}
          title={toggleLabel}
          aria-expanded={!collapsed}
          aria-controls="workspace-sidebar"
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Button>
      </div>
      {!collapsed && children}
      <nav className={styles.navigation} aria-label={copy.workspace}>
        <a href={scheduleHref} aria-current={current === 'schedule' ? 'page' : undefined} title={collapsed ? copy.schedule : undefined}>
          <CalendarDays /><span className={styles.navLabel}>{copy.schedule}</span>
        </a>
        {copy.navigation.map((label, index) => {
          const Icon = icons[index]
          const content = <><Icon /><span className={styles.navLabel}>{label}</span></>
          const title = collapsed ? label : undefined
          return Icon === Settings && settingsHref
            ? <a key={label} href={settingsHref} aria-current={current === 'settings' ? 'page' : undefined} title={title}>{content}</a>
            : <span key={label} aria-disabled="true" title={title}>{content}</span>
        })}
      </nav>
    </aside>
  )
}

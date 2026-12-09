import type { ReactNode } from 'react'

import type { ContentBlock } from '@/payload-types'

import styles from './content.module.css'

type Column = NonNullable<ContentBlock['columns']>[number]
type Icon = NonNullable<Column['icon']>

const icons = {
  garage: <path d="M3 17h18M5 17V8l7-4 7 4v9M7 17v-5h10v5" />,
  tire: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    </>
  ),
  barber: <path d="M6 4l3 8 3-3 3 3 3-8M4 21h16" />,
  beauty: <path d="M8 3l4 8 4-8M5 21c0-4 3-7 7-7s7 3 7 7" />,
  spa: <path d="M12 3c2 4 5 5 5 9a5 5 0 01-10 0c0-2 1-3 2-4M9 21h6" />,
  pet: (
    <>
      <path d="M4 11c0-3 2-5 5-5h2l2-2 2 2h2c3 0 5 2 5 5v6a2 2 0 01-2 2H6a2 2 0 01-2-2v-6z" />
      <circle cx="9" cy="13" r="1.2" />
      <circle cx="15" cy="13" r="1.2" />
      <path d="M10 16h4" />
    </>
  ),
  clinic: (
    <>
      <path d="M12 4v16M4 12h16" />
      <circle cx="12" cy="12" r="9" />
    </>
  ),
  local: (
    <>
      <path d="M3 8l9-5 9 5v8l-9 5-9-5V8z" />
      <path d="M3 8l9 5 9-5M12 13v8" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 9h18M8 3v4M16 3v4" />
    </>
  ),
  dashboard: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18M7 14h6" />
    </>
  ),
  confirmation: (
    <>
      <path d="M5 12l4 4L19 6" />
      <path d="M3 20h18" />
    </>
  ),
  email: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </>
  ),
  telegram: (
    <>
      <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      <path d="M8 12l2 2 5-5" />
    </>
  ),
  phone: (
    <>
      <rect x="6" y="3" width="12" height="18" rx="2" />
      <path d="M10 18h4" />
    </>
  ),
  calendarSync: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 9h18M7 3v4M17 3v4M7 13h2M11 13h2M15 13h2M7 17h2M11 17h6" />
    </>
  ),
  rules: <path d="M4 6h16M4 12h16M4 18h10" />,
  zones: (
    <>
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" />
    </>
  ),
} satisfies Record<Icon, ReactNode>

export function ContentIcon({ icon }: { icon: Icon }) {
  return (
    <svg
      className={styles.icon}
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
    >
      {icons[icon]}
    </svg>
  )
}

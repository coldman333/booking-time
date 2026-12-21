import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { TenantLanguage } from '@/site/sitePaths'
import { bookingMessages } from './bookingMessages'
import styles from './booking-widget.module.css'

interface Resource {
  id: string | number
  name: string
  description?: string | null
}

interface ResourceSelectorProps {
  resources: Resource[]
  resourceId: string
  language?: TenantLanguage
  onPickResource: (id: string) => void
}

export const ResourceSelector: React.FC<ResourceSelectorProps> = ({ resources, resourceId, language = 'uk', onPickResource }) => {
  const messages = bookingMessages[language]
  const currentIndex = resources.findIndex((r) => String(r.id) === resourceId)
  const currentResource = resources[currentIndex]

  if (!currentResource) return null

  const previous = resources[currentIndex - 1]
  const next = resources[currentIndex + 1]
  const described = resources.filter((r) => r.description?.trim())

  return (
    <div className={styles.resource}>
      {resources.length > 1 && (
        <button
          type="button"
          aria-label={messages.previousResource}
          className={styles.arrow}
          disabled={!previous}
          onClick={() => onPickResource(String(previous.id))}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
      )}
      <span aria-live="polite" className={styles.resourceName}>{currentResource.name}</span>
      {resources.length > 1 && (
        <button
          type="button"
          aria-label={messages.nextResource}
          className={styles.arrow}
          disabled={!next}
          onClick={() => onPickResource(String(next.id))}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      )}
      {described.length > 0 && (
        <div className={styles.descriptions}>
          {/* All descriptions share one cell, so switching resources keeps the height. */}
          {described.map((r) => (
            <p key={r.id} data-current={r === currentResource || undefined}>{r.description?.trim()}</p>
          ))}
        </div>
      )}
    </div>
  )
}

'use client'
import { useHeaderTheme } from '@/providers/HeaderTheme'
import React, { useEffect } from 'react'

import type { Page } from '@/payload-types'

import { CMSLink } from '@/components/Link'
import { Media } from '@/components/Media'
import RichText from '@/components/RichText'
import { cn } from '@/utilities/ui'

import styles from './high-impact.module.css'

export const HighImpactHero: React.FC<Page['hero'] & { tenantSite?: boolean }> = ({
  links, media, richText, tenantSite,
}) => {
  const { setHeaderTheme } = useHeaderTheme()

  useEffect(() => {
    setHeaderTheme('dark')
  }, [setHeaderTheme])

  return (
    <section className={cn(styles.hero, !tenantSite && '-mt-[10.4rem]')} data-hero="highImpact" data-theme="dark">
      {media && typeof media === 'object' && (
        <Media fill imgClassName={styles.image} priority resource={media} size="100vw" />
      )}
      <div className={cn('container', styles.content)}>
        {richText && <RichText className={styles.text} data={richText} enableGutter={false} />}
        {Array.isArray(links) && links.length > 0 && (
          <ul className={styles.actions}>
            {links.map(({ id, link }, i) => (
              <li key={id ?? i}>
                <CMSLink {...link} className={cn(styles.button, link.appearance === 'outline' && styles.outline)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

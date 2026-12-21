import { cn } from '@/utilities/ui'
import React from 'react'
import RichText from '@/components/RichText'

import type { ContentBlock as ContentBlockProps } from '@/payload-types'

import { CMSLink } from '../../components/Link'
import { ContentIcon } from './ContentIcon'
import styles from './content.module.css'

type Column = NonNullable<ContentBlockProps['columns']>[number]

function ColumnContent({ column, card = false }: { column: Column; card?: boolean }) {
  const { enableLink, icon, link, richText, subtitle } = column
  return (
    <>
      {icon && <ContentIcon icon={icon} />}
      {subtitle && <p className={styles.columnSubtitle}>{subtitle}</p>}
      {richText && <RichText data={richText} enableGutter={false} enableProse={!card} />}
      {enableLink && <CMSLink {...link} />}
    </>
  )
}

export const ContentBlock: React.FC<ContentBlockProps> = (props) => {
  const { cardLayout, columns = [], subtitle } = props
  const first = columns?.[0]
  const intro = first?.size === 'full' ? first : undefined
  const cards = intro ? columns?.slice(1) : columns

  if (cardLayout && cards?.length) {
    return (
      <div className="container my-16">
        {(subtitle || intro) && (
          <div className={styles.intro}>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
            {intro && <ColumnContent column={intro} />}
          </div>
        )}
        <div className={styles.grid} data-columns={cardLayout}>
          {cards.map((column, index) => (
            <article className={styles.card} key={column.id ?? index}>
              <ColumnContent column={column} card />
            </article>
          ))}
        </div>
      </div>
    )
  }

  const colsSpanClasses = {
    full: 'lg:col-span-12',
    half: 'lg:col-span-6',
    oneThird: 'lg:col-span-4',
    twoThirds: 'lg:col-span-8',
  }

  return (
    <div className="container my-16">
      {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      <div className="grid grid-cols-4 lg:grid-cols-12 gap-y-8 gap-x-16" data-content-grid>
        {columns &&
          columns.length > 0 &&
          columns.map((col, index) => {
            const { size } = col

            return (
              <div
                data-column-size={size ?? 'full'}
                className={cn('col-span-4', colsSpanClasses[size ?? 'full'], {
                  'md:col-span-2': size !== 'full',
                })}
                key={index}
              >
                <ColumnContent column={col} />
              </div>
            )
          })}
      </div>
    </div>
  )
}

import Image from 'next/image'

import { ContentIcon } from '@/blocks/Content/ContentIcon'
import type { DemosBlock as DemosBlockData, Media } from '@/payload-types'
import { getMediaUrl } from '@/utilities/getMediaUrl'

import styles from './demos.module.css'

/** Large uploads have a 1400px copy; smaller ones are already light enough to send as they are. */
const screenshotURL = ({ sizes, url, updatedAt }: Media) => getMediaUrl(sizes?.large?.url ?? url, updatedAt)

export function DemosBlock({ label, heading, description, cards, anchor }: DemosBlockData & { anchor: string }) {
  if (!cards?.length) return null
  return (
    <section id={anchor} className={styles.demos}>
      <div className="container">
        <div className={styles.intro}>
          {label && <p data-demos-label>{label}</p>}
          <h2>{heading}</h2>
          {description && <p className={styles.description}>{description}</p>}
        </div>
        <ul className={styles.grid} role="list" data-count={cards.length}>
          {cards.map(({ id, title, description, image, icon, url, buttonLabel }) => {
            const host = URL.parse(url)?.host
            return (
              <li key={id ?? url} className={styles.card}>
                <div className={styles.browser} aria-hidden="true">
                  <div className={styles.bar}><i /><i /><i />{host && <span>{host}</span>}</div>
                  <div className={styles.screen}>
                    {/* The host check in proxy.ts rejects the image optimizer, so the file is requested directly. */}
                    {image && typeof image === 'object'
                      ? <Image src={screenshotURL(image)} alt="" fill unoptimized className={styles.image} />
                      : <ContentIcon icon={icon ?? 'calendar'} />}
                  </div>
                </div>
                <div className={styles.body}>
                  <div>
                    <h3>{title}</h3>
                    {description && <p>{description}</p>}
                  </div>
                  <a href={url} target="_blank" rel="noopener" className={styles.button} aria-label={`${buttonLabel}: ${title}`}>
                    {buttonLabel} <span aria-hidden="true">↗</span>
                  </a>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

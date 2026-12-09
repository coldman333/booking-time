import React from 'react'

import type { CallToActionBlock as CTABlockProps } from '@/payload-types'

import RichText from '@/components/RichText'
import { CMSLink } from '@/components/Link'
import { getTenantSiteOrigin } from '@/site/tenantSiteURL'

function resolveDemoURL(href: string | null | undefined) {
  const url = href && URL.parse(href)
  if (!url) return href
  const slug = url.hostname.match(/^([a-z0-9-]+)\.localhost$/)?.[1]
  const origin = slug && getTenantSiteOrigin({ slug })
  if (!origin) return href

  origin.pathname = url.pathname
  origin.search = url.search
  origin.hash = url.hash
  return origin.href
}

export const CallToActionBlock: React.FC<CTABlockProps> = ({ blockName, links, richText }) => {
  return (
    <div className="container">
      <div className="bg-card rounded border-border border p-4 flex flex-col gap-8 md:flex-row md:justify-between md:items-center">
        <div className="max-w-[48rem] flex items-center">
          {richText && <RichText className="mb-0" data={richText} enableGutter={false} />}
        </div>
        <div className="flex flex-col gap-8">
          {(links || []).map(({ link }, i) => {
            const url = blockName === 'Booking demos' ? resolveDemoURL(link.url) : link.url
            return <CMSLink key={i} size="lg" {...link} url={url} />
          })}
        </div>
      </div>
    </div>
  )
}

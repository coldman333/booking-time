import type { PublicTenant } from '@/site/resolvePublicTenant'
import React, { Fragment } from 'react'

import type { Page, ServiceCatalogBlock } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'

import { DemosBlock } from '@/blocks/Demos/Component'
import { FAQBlock } from '@/blocks/FAQ/Component'
import { PricingBlock } from '@/blocks/Pricing/Component'
import { ArchiveBlock } from '@/blocks/ArchiveBlock/Component'
import { CallToActionBlock } from '@/blocks/CallToAction/Component'
import { ContentBlock } from '@/blocks/Content/Component'
import { FormBlock } from '@/blocks/Form/Component'
import { MediaBlock } from '@/blocks/MediaBlock/Component'
import { BookingBlock } from '@/blocks/BookingBlock/Component'

import { ServiceCatalogComponent } from '@/blocks/ServiceCatalog/Component'

const blockComponents = {
  archive: ArchiveBlock,
  content: ContentBlock,
  cta: CallToActionBlock,
  formBlock: FormBlock,
  faq: FAQBlock,
  mediaBlock: MediaBlock,
}

export const RenderBlocks: React.FC<{
  blocks: Page['layout'][0][]
  language?: TenantLanguage
  bookingLead?: boolean
  demosAnchor?: string
  pricingAnchor?: string
  pricingLeadHref?: string
  tenant?: PublicTenant
  preview?: boolean
}> = (props) => {
  const { blocks, language, bookingLead, demosAnchor, pricingAnchor, pricingLeadHref, tenant, preview } = props

  const hasBlocks = blocks && Array.isArray(blocks) && blocks.length > 0

  if (hasBlocks) {
    const leadHref = pricingLeadHref ?? (blocks.some((block) => block.blockType === 'formBlock' && block.blockName === 'lead')
      ? '#lead'
      : `${language === 'en' ? '/en' : ''}/booking#lead`)
    const firstDemos = blocks.findIndex((block) => block.blockType === 'demos')
    const firstPricing = blocks.findIndex((block) => block.blockType === 'pricing')
    // Stable targets for hero links on tenant sites: #booking and #pricing.
    const firstBooking = blocks.findIndex((block) => block.blockType === 'booking')
    const firstCatalog = blocks.findIndex((block) => block.blockType === 'serviceCatalog')
    const bookingCatalog = blocks.find((block) => block.blockType === 'serviceCatalog' && block.showBooking !== false) as
      ServiceCatalogBlock | undefined
    return (
      <Fragment>
        {blocks.map((block, index) => {
          const { blockType } = block

          if (blockType === 'pricing') {
            return tenant ? null : (
              <PricingBlock key={block.id ?? index} {...block} language={language}
                anchor={pricingAnchor ?? (index === firstPricing ? 'pricing' : `pricing-${block.id ?? index}`)} leadHref={leadHref} />
            )
          }

          if (blockType === 'demos') {
            return tenant ? null : (
              <DemosBlock key={block.id ?? index} {...block}
                anchor={demosAnchor ?? (index === firstDemos ? 'demos' : `demos-${block.id ?? index}`)} />
            )
          }

          if (blockType === 'serviceCatalog') {
            return tenant ? (
              <div key={block.id ?? index} id={index === firstCatalog ? 'pricing' : undefined}>
                <ServiceCatalogComponent {...block} tenant={tenant} language={language ?? 'uk'} preview={preview} />
              </div>
            ) : null
          }

          if (blockType === 'booking') {
            return <div key={index} id={tenant && index === firstBooking ? 'booking' : undefined}><BookingBlock {...block} language={language} tenant={tenant} catalog={bookingCatalog} /></div>
          }

          if (blockType && blockType in blockComponents) {

            const Block = blockComponents[blockType]

            if (Block) {
              return (
                <div key={index} data-block={blockType} id={block.blockName && /^[a-z][a-z0-9-]*$/.test(block.blockName) ? block.blockName : undefined}>
                  {/* @ts-expect-error there may be some mismatch between the expected types here */}
                  <Block {...block} disableInnerContainer language={language} bookingLead={blockType === 'formBlock' ? bookingLead : undefined} />
                </div>
              )
            }
          }
          return null
        })}
      </Fragment>
    )
  }

  return null
}

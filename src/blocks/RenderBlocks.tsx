import type { PublicTenant } from '@/site/resolvePublicTenant'
import React, { Fragment } from 'react'

import type { Page } from '@/payload-types'
import type { TenantLanguage } from '@/site/sitePaths'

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
  offer?: Page['publicOffer']
  bookingLead?: boolean
  tenant?: PublicTenant
}> = (props) => {
  const { blocks, language, offer, bookingLead, tenant } = props

  const hasBlocks = blocks && Array.isArray(blocks) && blocks.length > 0

  if (hasBlocks) {
    return (
      <Fragment>
        {blocks.map((block, index) => {
          const { blockType } = block

          if (blockType === 'pricing') {
            return <PricingBlock key={block.id ?? index} {...block} language={language} offer={offer} />
          }

          if (blockType === 'serviceCatalog') {
            return tenant ? <ServiceCatalogComponent key={block.id ?? index} {...block} tenant={tenant} language={language ?? 'uk'} /> : null
          }

          if (blockType === 'booking') {
            return <div key={index}><BookingBlock {...block} language={language} /></div>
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

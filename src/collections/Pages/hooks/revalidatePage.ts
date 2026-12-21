import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'

import { revalidatePath, revalidateTag } from 'next/cache'

import type { Page } from '../../../payload-types'

function revalidatePlatformPage(slug: string) {
  // The English platform URL rewrites to the same slug route.
  revalidatePath(`/${slug}`)
  if (slug === 'home') revalidatePath('/')
  revalidateTag('pages-sitemap', { expire: 0 })
}

export const revalidatePage: CollectionAfterChangeHook<Page> = ({
  doc,
  previousDoc,
  req: { context },
}) => {
  if (!doc.tenant && !context.disableRevalidate) {
    if (doc._status === 'published') {
      revalidatePlatformPage(doc.slug)
    }

    // If the page was previously published, we need to revalidate the old path
    if (previousDoc?._status === 'published' && (doc._status !== 'published' || previousDoc.slug !== doc.slug)) {
      revalidatePlatformPage(previousDoc.slug)
    }
  }
  return doc
}

export const revalidateDelete: CollectionAfterDeleteHook<Page> = ({ doc, req: { context } }) => {
  if (!doc.tenant && !context.disableRevalidate) {
    revalidatePlatformPage(doc.slug)
  }

  return doc
}

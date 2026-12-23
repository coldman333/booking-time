import type { Metadata } from 'next'
import { getServerSideURL } from './getURL'

const defaultOpenGraph: Metadata['openGraph'] = {
  type: 'website',
  description: 'Онлайн-запис і сайт для локального сервісного бізнесу.',
  images: [
    {
      url: `${getServerSideURL()}/booktime-og.png`,
    },
  ],
  siteName: 'BookTime',
  title: 'BookTime',
}

export const mergeOpenGraph = (og?: Metadata['openGraph']): Metadata['openGraph'] => {
  return {
    ...defaultOpenGraph,
    ...og,
    images: og?.images ? og.images : defaultOpenGraph.images,
  }
}

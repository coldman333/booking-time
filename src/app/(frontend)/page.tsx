import type { Metadata } from 'next'

import PageTemplate, { generateMetadata as generatePageMetadata } from './[slug]/page'

const platformHome = { params: Promise.resolve({ slug: 'home' }) }

export default function Home() {
  return <PageTemplate {...platformHome} />
}

export async function generateMetadata(): Promise<Metadata> {
  const metadata = await generatePageMetadata(platformHome)
  const title = metadata.title ?? 'BookTime'
  return { ...metadata, title, openGraph: { ...metadata.openGraph, title } }
}

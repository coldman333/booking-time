import { useId } from 'react'

import type { FAQBlock as FAQBlockData } from '@/payload-types'

export function FAQBlock({ heading, items }: FAQBlockData) {
  const group = useId()

  return (
    <section id="faq" className="container my-16">
      <p data-faq-label>FAQ</p>
      <h2 className="mb-8 text-3xl font-semibold">{heading}</h2>
      <div className="divide-y rounded-xl border px-6" data-faq-items>
        {items.map(({ id, question, answer }, index) => (
          <details key={id || question} className="py-4" name={group} open={index === 0}>
            <summary className="cursor-pointer font-medium">
              {question}
              <span data-faq-indicator aria-hidden="true" />
            </summary>
            <p className="mt-3 text-muted-foreground">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

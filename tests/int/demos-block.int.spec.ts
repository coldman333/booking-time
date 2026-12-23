import { render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { expect, it } from 'vitest'

import { DemosBlock } from '@/blocks/Demos/Component'
import { Demos } from '@/blocks/Demos/config'

it('links every demo card, with or without a screenshot', () => {
  render(createElement(DemosBlock, {
    blockType: 'demos', anchor: 'demos', heading: 'Live demos',
    cards: [
      { title: 'Barbershop', url: 'https://demo-barbershop.booktime.site/en', buttonLabel: 'View demo' },
      { title: 'Beauty', icon: 'beauty', url: 'https://demo-beauty.booktime.site/en', buttonLabel: 'View demo' },
    ],
  }))
  expect(screen.getByRole('link', { name: 'View demo: Barbershop' }).getAttribute('href')).toBe('https://demo-barbershop.booktime.site/en')
  expect(screen.getByRole('link', { name: 'View demo: Beauty' })).toBeTruthy()
})

it('accepts only web addresses and site paths', () => {
  const cards = Demos.fields.find((field) => 'name' in field && field.name === 'cards')
  const url = cards && 'fields' in cards ? cards.fields.find((field) => 'name' in field && field.name === 'url') : undefined
  const validate = url && 'validate' in url ? url.validate as (value: unknown) => string | true : undefined
  for (const value of ['https://demo.booktime.site', '/booking']) expect(validate?.(value)).toBe(true)
  for (const value of ['', 'demo.booktime.site', '//evil.test', 'javascript:alert(1)']) expect(validate?.(value)).toBeTypeOf('string')
})

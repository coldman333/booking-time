import { fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { expect, it } from 'vitest'

import { PricingView } from '@/blocks/Pricing/PricingView'

it('shows the full annual charge and calculates savings from the published prices', () => {
  render(createElement(PricingView, {
    heading: 'Pricing', anchor: 'pricing', leadHref: '/booking#lead', language: 'en',
    cards: [{
      code: 'standard', name: 'Standard', buttonLabel: 'Contact',
      monthly: { amount: 3900, currency: 'USD' },
      annual: { amount: 36000, currency: 'USD' },
    }],
  }))
  expect(screen.getByText('$39')).toBeTruthy()
  fireEvent.click(screen.getByRole('radio', { name: 'Yearly' }))
  expect(screen.getByText('$30')).toBeTruthy()
  expect(screen.getByText('$360 billed yearly')).toBeTruthy()
  expect(screen.getByText('Save $108 per year')).toBeTruthy()
})

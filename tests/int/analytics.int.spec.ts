import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { FormBlock } from '@/blocks/Form/Component'
import { demoRequestEmail } from '@/email/demoRequestEmail'
import { getDemoSlug, getTrackerConfig, isStagingDeployment } from '@/site/analytics/config'
import { captureLeadSource, getLeadSource } from '@/site/analytics/leadSource'
import { beforeSendScript, Tracker } from '@/site/analytics/Tracker'
import { trackEvent } from '@/site/analytics/trackEvent'

const push = vi.hoisted(() => vi.fn())
// Its code block pulls in admin styles that Node cannot load.
vi.mock('@/components/RichText', () => ({ default: () => null }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

const websiteId = '00000000-0000-4000-8000-000000000000'
const visit = (path: string, referrer = '') => {
  window.history.replaceState(null, '', path)
  vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer)
}

beforeEach(() => {
  vi.stubEnv('UMAMI_WEBSITE_ID', websiteId)
  vi.stubEnv('UMAMI_SCRIPT_URL', '')
  vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://booktime.site')
  vi.stubEnv('BOOKING_BASE_DOMAIN', 'booktime.site')
  sessionStorage.clear()
  visit('/')
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  push.mockClear()
  delete (window as { umami?: unknown }).umami
})

describe('tracker configuration', () => {
  it('is off without a valid ID and on staging', () => {
    expect(getTrackerConfig()).toEqual({ websiteId, src: 'https://cloud.umami.is/script.js' })
    const html = renderToStaticMarkup(createElement(Tracker))
    expect(html.indexOf('booktimeBeforeSend = ')).toBeLessThan(html.indexOf('cloud.umami.is'))
    expect(html).toContain(`data-website-id="${websiteId}"`)

    for (const id of ['', 'not-an-id']) {
      vi.stubEnv('UMAMI_WEBSITE_ID', id)
      expect(getTrackerConfig()).toBeNull()
    }
    vi.stubEnv('UMAMI_WEBSITE_ID', websiteId)
    vi.stubEnv('NEXT_PUBLIC_SERVER_URL', 'https://staging.booktime.site')
    expect(isStagingDeployment()).toBe(true)
    expect(renderToStaticMarkup(createElement(Tracker))).toBe('')
  })

  it('names demo tenants exactly', () => {
    for (const slug of ['demo-barbershop', 'demo-nails', 'demo-tire-service']) expect(getDemoSlug({ slug })).toBe(slug)
    for (const slug of ['demo', 'demo-barbershop-2', 'my-salon']) expect(getDemoSlug({ slug })).toBeUndefined()
    expect(getDemoSlug()).toBeUndefined()
  })
})

describe('address cleaning before sending', () => {
  const send = (payload: object) => {
    window.eval(beforeSendScript)
    return (window as unknown as { booktimeBeforeSend: (type: string, payload: object) => unknown }).booktimeBeforeSend('event', payload)
  }

  it('keeps only utm parameters and drops the hash', () => {
    expect(send({
      website: websiteId, title: 'Home',
      url: 'https://booktime.site/booking?utm_source=mail&email=a@b.c&phone=380&utm_content=a@b.c&utm_campaign=winter#lead',
      referrer: '/en?token=secret&utm_term=x#top',
    })).toEqual({
      website: websiteId, title: 'Home',
      url: 'https://booktime.site/booking?utm_source=mail&utm_campaign=winter', referrer: '/en?utm_term=x',
    })
    expect(send({ url: 'https://booktime.site/?q=1', referrer: '' })).toEqual({ url: 'https://booktime.site/', referrer: '' })
    expect(send({ url: 'http://[bad', referrer: '' })).toEqual({ url: '', referrer: '' })
  })

  it('stays silent on team pages', () => {
    for (const path of ['/workspace', '/en/workspace/calendar', '/admin/login']) {
      visit(path)
      expect(send({ url: path })).toBeNull()
    }
  })
})

describe('lead source', () => {
  it('keeps the first known source of the visit', () => {
    captureLeadSource()
    expect(getLeadSource()).toEqual([])
    visit('/?utm_source=mail&utm_campaign=winter&email=a@b.c', 'https://mail.example.com/inbox?id=1')
    captureLeadSource()
    visit('/?utm_source=other')
    captureLeadSource()
    expect(getLeadSource()).toEqual([
      { field: 'utm_source', value: 'mail' }, { field: 'utm_campaign', value: 'winter' },
      { field: 'referrer', value: 'mail.example.com' },
    ])
  })

  it('ignores its own host, limits length and survives blocked storage', () => {
    visit('/', `${window.location.origin}/booking`)
    captureLeadSource()
    expect(getLeadSource()).toEqual([])
    visit(`/?utm_source=${'x'.repeat(500)}`)
    captureLeadSource()
    expect(getLeadSource()[0].value).toHaveLength(100)
    vi.stubGlobal('sessionStorage', { getItem() { throw new Error('blocked') } })
    expect(() => captureLeadSource()).not.toThrow()
    expect(getLeadSource()).toEqual([])
  })

  it('appears in the email as one escaped, short line', () => {
    const email = demoRequestEmail('uk', new Map([
      ['name', 'Олена'], ['utm_source', '<b>mail</b>\nBcc: x'], ['utm_campaign', 'y'.repeat(5000)], ['referrer', 'example.com'],
    ]))
    expect(email.text).toContain(`Джерело: <b>mail</b> Bcc: x · ${'y'.repeat(100)} · example.com`)
    expect(email.html).toContain('&lt;b&gt;mail&lt;/b&gt;')
    expect(email.html).not.toContain('<b>mail</b>')
    expect(demoRequestEmail('uk', new Map([['name', 'Олена']])).text).not.toContain('Джерело')
  })
})

describe('lead form', () => {
  const submit = async (bookingLead: boolean) => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => ({ status: 201, json: async () => ({}) }))
    vi.stubGlobal('fetch', fetchMock)
    const { unmount } = render(createElement(FormBlock, {
      enableIntro: false, bookingLead, language: 'en',
      form: { id: '7', title: 'Lead', fields: [], confirmationType: 'redirect', redirect: { url: '/thanks' }, submitButtonLabel: 'Send' },
    } as unknown as ComponentProps<typeof FormBlock>))
    fireEvent.click(screen.getByRole('button', { name: /Send/ }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/thanks'))
    unmount()
    return JSON.parse(String(fetchMock.mock.calls[0][1].body)).submissionData
  }

  it('adds the source and reports the lead before the redirect, without form values', async () => {
    visit('/?utm_source=mail')
    captureLeadSource()
    const track = vi.fn()
    Object.assign(window, { umami: { track } })
    expect(await submit(true)).toContainEqual({ field: 'utm_source', value: 'mail' })
    expect(track.mock.calls).toEqual([['lead_submitted', { form: '7' }]])
    expect(track.mock.invocationCallOrder[0]).toBeLessThan(push.mock.invocationCallOrder[0])
  })

  it('leaves other forms alone and survives a failing tracker', async () => {
    visit('/?utm_source=mail')
    captureLeadSource()
    const track = vi.fn(() => { throw new Error('broken') })
    Object.assign(window, { umami: { track } })
    expect(await submit(false)).not.toContainEqual({ field: 'utm_source', value: 'mail' })
    expect(track).not.toHaveBeenCalled()
    push.mockClear()
    await submit(true)
    expect(track).toHaveBeenCalledOnce()
    Object.assign(window, { umami: { track: () => Promise.reject(new Error('offline')) } })
    expect(() => trackEvent('lead_submitted')).not.toThrow()
  })
})

import { afterEach, beforeEach, expect, it, vi } from 'vitest'

// No cache at all is the hardest case: every call reaches the loader.
vi.mock('next/cache', () => ({ unstable_cache: (load: unknown) => load }))

const rows = [
  { currencyCodeA: 840, currencyCodeB: 980, date: 1798096206, rateSell: 45.2407 },
  { currencyCodeA: 978, currencyCodeB: 980, date: 1798096206, rateSell: 48.5296 },
]
const ok = () => Promise.resolve(Response.json(rows))
const limited = () => Promise.resolve(new Response('{}', { status: 429 }))
const request = vi.fn<() => Promise<Response>>()

async function load() {
  vi.resetModules()
  return (await import('@/billing/hryvniaRate')).getHryvniaRate
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', request.mockReset())
  vi.spyOn(console, 'error').mockImplementation(() => {})
  Reflect.deleteProperty(globalThis, 'bookTimeHryvniaRate')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('sends one request for parallel callers and both currencies, across module copies', async () => {
  request.mockImplementationOnce(ok).mockImplementation(limited)
  const [first, second] = [await load(), await load()]
  const rates = await Promise.all([first('USD'), first('USD'), second('USD'), second('EUR')])
  expect(rates.map((rate) => rate?.rate)).toEqual([45.2407, 45.2407, 45.2407, 48.5296])
  expect(request).toHaveBeenCalledTimes(1)
})

it('keeps the last known rate when a refresh is rejected', async () => {
  request.mockImplementationOnce(ok).mockImplementation(limited)
  const getRate = await load()
  await getRate('USD')
  vi.advanceTimersByTime(24 * 60 * 60_000)
  expect((await getRate('USD'))?.rate).toBe(45.2407)
  expect(request).toHaveBeenCalledTimes(2)
})

it('waits a minute before retrying a failed first request', async () => {
  request.mockImplementationOnce(limited).mockImplementation(ok)
  const getRate = await load()
  expect(await Promise.all([getRate('USD'), getRate('USD')])).toEqual([null, null])
  expect(await getRate('USD')).toBeNull()
  expect(request).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(60_001)
  expect((await getRate('USD'))?.rate).toBe(45.2407)
})

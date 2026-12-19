'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

export interface BookingResource {
  id: string | number
  name: string
  description?: string | null
  active?: boolean
}

export interface BookingSlot {
  start: string
  end: string
  /** Without a service: where the visit ends when it takes one, two or three slots. */
  ends?: string[]
}

interface UseAvailableSlotsResult {
  resources: BookingResource[]
  loading: boolean
  error: string | null
  slots: BookingSlot[]
  /** Every free slot of the zone, including those too short to start the chosen service. */
  units: BookingSlot[]
  /** Day the slots belong to; differs from the requested one after a nearest-day search. */
  slotsDate: string | null
  loadSlots: (resourceId: string, date: string, nearest?: boolean) => Promise<void>
  reload: () => Promise<void>
}

export const useAvailableSlots = (apiBase: string, service?: { id: number; catalogID?: string; language?: string; resources: BookingResource[] }, preloadResources = false): UseAvailableSlotsResult => {
  const [resources, setResources] = useState<BookingResource[]>([])
  const [slots, setSlots] = useState<BookingSlot[]>([])
  const [units, setUnits] = useState<BookingSlot[]>([])
  const [slotsDate, setSlotsDate] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastQuery, setLastQuery] = useState<{ resourceId: string; date: string; nearest: boolean } | null>(null)

  const serviceId = service?.id
  const catalogID = service?.catalogID
  const language = service?.language
  const currentRequest = useRef(0)

  useEffect(() => {
    if (serviceId && !preloadResources) return
    fetch(`${apiBase}/booking/resources`)
      .then((r) => r.json())
      .then((data) => setResources(data.docs ?? []))
      .catch((e) => setError(String(e)))
  }, [apiBase, serviceId, preloadResources])

  const loadSlots = useCallback(async (resourceId: string, date: string, nearest = false) => {
    const request = ++currentRequest.current
    setSlots([])
    setUnits([])
    setLastQuery({ resourceId, date, nearest })
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ resource: resourceId, date })
      if (nearest) params.set('nearest', '1')
      if (serviceId) {
        params.set('service', String(serviceId))
        params.set('language', language ?? 'uk')
        if (catalogID) params.set('catalog', catalogID)
      }
      const r = await fetch(`${apiBase}/booking/available-slots?${params}`)
      if (!r.ok) throw new Error(`Could not load slots (HTTP ${r.status})`)
      const data: { date?: string; slots?: BookingSlot[]; units?: BookingSlot[] } = await r.json()

      const uniqueSlots = Array.from(
        new Map((data.slots ?? []).map((slot) => [slot.start, slot])).values(),
      )
      if (request === currentRequest.current) {
        setSlots(uniqueSlots)
        setUnits(data.units ?? uniqueSlots)
        setSlotsDate(data.date ?? date)
      }
    } catch (e) {
      if (request === currentRequest.current) setError(String(e))
    } finally {
      if (request === currentRequest.current) setLoading(false)
    }
  }, [apiBase, catalogID, language, serviceId])

  const reload = useCallback(async () => {
    if (lastQuery) await loadSlots(lastQuery.resourceId, lastQuery.date, lastQuery.nearest)
  }, [lastQuery, loadSlots])

  return { resources: service?.resources ?? resources, slots, units, slotsDate, loading, error, loadSlots, reload }
}

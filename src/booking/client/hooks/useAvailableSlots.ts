'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

export interface BookingResource {
  id: string | number
  name: string
  active?: boolean
}

interface Slot {
  start: string
  end: string
}

interface UseAvailableSlotsResult {
  resources: BookingResource[]
  loading: boolean
  error: string | null
  slots: Slot[]
  loadSlots: (resourceId: string, date: string) => Promise<void>
  reload: () => Promise<void>
}

export const useAvailableSlots = (apiBase: string, service?: { id: number; catalogID?: string; language?: string; resources: BookingResource[] }): UseAvailableSlotsResult => {
  const [resources, setResources] = useState<BookingResource[]>([])
  const [slots, setSlots] = useState<Slot[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastQuery, setLastQuery] = useState<{ resourceId: string; date: string } | null>(null)

  const serviceId = service?.id
  const catalogID = service?.catalogID
  const language = service?.language
  const currentRequest = useRef(0)

  useEffect(() => {
    if (serviceId) return
    fetch(`${apiBase}/booking/resources`)
      .then((r) => r.json())
      .then((data) => setResources(data.docs ?? []))
      .catch((e) => setError(String(e)))
  }, [apiBase, serviceId])

  const loadSlots = useCallback(async (resourceId: string, date: string) => {
    const request = ++currentRequest.current
    setSlots([])
    setLastQuery({ resourceId, date })
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ resource: resourceId, date })
      if (serviceId) {
        params.set('service', String(serviceId))
        params.set('language', language ?? 'uk')
        if (catalogID) params.set('catalog', catalogID)
      }
      const r = await fetch(`${apiBase}/booking/available-slots?${params}`)
      if (!r.ok) throw new Error(`Could not load slots (HTTP ${r.status})`)
      const data: { slots?: Slot[] } = await r.json()

      const uniqueSlots = Array.from(
        new Map((data.slots ?? []).map((slot) => [slot.start, slot])).values(),
      )
      if (request === currentRequest.current) setSlots(uniqueSlots)
    } catch (e) {
      if (request === currentRequest.current) setError(String(e))
    } finally {
      if (request === currentRequest.current) setLoading(false)
    }
  }, [apiBase, catalogID, language, serviceId])

  const reload = useCallback(async () => {
    if (lastQuery) await loadSlots(lastQuery.resourceId, lastQuery.date)
  }, [lastQuery, loadSlots])

  return { resources: service?.resources ?? resources, slots, loading, error, loadSlots, reload }
}

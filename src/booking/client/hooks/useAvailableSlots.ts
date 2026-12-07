'use client'
import { useCallback, useEffect, useState } from 'react'

interface Resource {
  id: string | number
  name: string
  active?: boolean
}

interface Slot {
  start: string
  end: string
}

interface UseAvailableSlotsResult {
  resources: Resource[]
  loading: boolean
  error: string | null
  slots: Slot[]
  loadSlots: (resourceId: string, date: string) => Promise<void>
  reload: () => Promise<void>
}

export const useAvailableSlots = (apiBase: string): UseAvailableSlotsResult => {
  const [resources, setResources] = useState<Resource[]>([])
  const [slots, setSlots] = useState<Slot[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastQuery, setLastQuery] = useState<{ resourceId: string; date: string } | null>(null)

  useEffect(() => {
    fetch(`${apiBase}/booking/resources`)
      .then((r) => r.json())
      .then((data) => setResources(data.docs ?? []))
      .catch((e) => setError(String(e)))
  }, [apiBase])

  const loadSlots = useCallback(async (resourceId: string, date: string) => {
    setLastQuery({ resourceId, date })
    setLoading(true)
    setError(null)
    try {
      const r = await fetch(`${apiBase}/booking/available-slots?resource=${resourceId}&date=${date}`)
      if (!r.ok) throw new Error(`Could not load slots (HTTP ${r.status})`)
      const data: { slots?: Slot[] } = await r.json()

      const uniqueSlots = Array.from(
        new Map((data.slots ?? []).map((slot) => [slot.start, slot])).values(),
      )
      setSlots(uniqueSlots)
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(false)
    }
  }, [apiBase])

  const reload = useCallback(async () => {
    if (lastQuery) await loadSlots(lastQuery.resourceId, lastQuery.date)
  }, [lastQuery, loadSlots])

  return { resources, slots, loading, error, loadSlots, reload }
}

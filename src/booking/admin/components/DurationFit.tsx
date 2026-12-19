'use client'
import { useEffect, useState } from 'react'
import { useFormFields, useTranslation } from '@payloadcms/ui'

import { slotFit } from '@/booking/utils/slotFit'

interface Zone {
  id: number
  name: string
  slotDuration: number
  bufferBetweenSlots?: number | null
}

const copy = {
  uk: {
    title: 'Тривалість має бути кратна слоту зони',
    zone: (name: string, slot: number) => `${name}, слот ${slot} хв`,
    fits: (slots: number) => `підходить, слотів поспіль: ${slots}`,
    idle: (options: string) => `не кратна, підійде ${options} хв`,
    buffer: 'Буфер послуги більший за зазор у графіку зони, тому після візиту пропаде ще один слот. Краще задати зазор у графіку.',
  },
  en: {
    title: 'The duration must be a whole number of slots',
    zone: (name: string, slot: number) => `${name}, ${slot} min slot`,
    fits: (slots: number) => `fits, slots in a row: ${slots}`,
    idle: (options: string) => `does not fit, use ${options} min`,
    buffer: 'The service buffer is longer than the gap in the zone schedule, so one more slot is lost after the visit. Set the gap in the schedule instead.',
  },
}

const relationID = (value: unknown) =>
  Number(value && typeof value === 'object' && 'id' in value ? value.id : value) || 0

async function load<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`/api/${path}`, { credentials: 'include', signal })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

/** The service's own zones, or the ones it inherits from its parents. */
async function zoneIDs(own: number[], parent: number, signal: AbortSignal): Promise<number[]> {
  if (own.length || !parent) return own
  const entry = await load<{ resources?: unknown[]; parent?: unknown }>(`services/${parent}?depth=0`, signal)
  return zoneIDs((entry.resources ?? []).map(relationID).filter(Boolean), relationID(entry.parent), signal)
}

export const DurationFit = () => {
  const { i18n } = useTranslation()
  const messages = copy[i18n.language === 'en' ? 'en' : 'uk']
  const duration = useFormFields(([fields]) => Number(fields.durationMinutes?.value) || 0)
  const buffer = useFormFields(([fields]) => Number(fields.bufferMinutes?.value) || 0)
  const parent = useFormFields(([fields]) => relationID(fields.parent?.value))
  const own = useFormFields(([fields]) => {
    const value = fields.resources?.value
    return Array.isArray(value) ? value.map(relationID).filter(Boolean).join(',') : ''
  })
  const [zones, setZones] = useState<Zone[]>([])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void (async () => {
      try {
        const ids = await zoneIDs(own ? own.split(',').map(Number) : [], parent, signal)
        if (!ids.length) return setZones([])
        const { docs } = await load<{ docs: (Omit<Zone, 'id' | 'name'> & { resource: { id: number; name: string } | number })[] }>(
          `schedules?depth=1&limit=100&where[resource][in]=${ids.join(',')}`, signal,
        )
        setZones(docs.flatMap(({ resource, slotDuration, bufferBetweenSlots }) =>
          typeof resource === 'object' ? [{ id: resource.id, name: resource.name, slotDuration, bufferBetweenSlots }] : [])
          .sort((a, b) => a.name.localeCompare(b.name)))
      } catch {
        if (!signal.aborted) setZones([])
      }
    })()
    return () => controller.abort()
  }, [own, parent])

  const rows = zones.flatMap((zone) => {
    const fit = slotFit(duration, zone.slotDuration)
    return fit ? [{ ...zone, fit }] : []
  })
  if (!rows.length) return null

  return (
    <div className="field-description" role="status">
      <strong>{messages.title}</strong>
      <ul style={{ margin: '0.25rem 0 0', paddingInlineStart: '1.1rem' }}>
        {rows.map(({ id, name, slotDuration, fit }) => (
          <li key={id} style={fit.idle ? { color: 'var(--theme-warning-600)' } : undefined}>
            {messages.zone(name, slotDuration)}: {fit.idle ? messages.idle(fit.suggestions.join(' / ')) : messages.fits(fit.slots)}
          </li>
        ))}
      </ul>
      {rows.some(({ bufferBetweenSlots }) => buffer > (bufferBetweenSlots ?? 0)) && (
        <p style={{ margin: '0.25rem 0 0', color: 'var(--theme-warning-600)' }}>{messages.buffer}</p>
      )}
    </div>
  )
}

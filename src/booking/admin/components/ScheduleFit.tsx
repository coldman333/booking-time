'use client'
import { useEffect, useState } from 'react'
import { useFormFields, useTranslation } from '@payloadcms/ui'

import type { Service } from '@/payload-types'
import { getCatalogResources } from '@/booking/utils/catalogResources'
import { slotFit } from '@/booking/utils/slotFit'

const copy = {
  uk: {
    fits: 'Усі послуги цієї зони кратні довжині слоту.',
    misfits: 'Ці послуги не кратні довжині слоту. Змініть їхню тривалість або слот:',
    item: (name: string, minutes: number, options: string) => `${name}, ${minutes} хв (підійде ${options} хв)`,
  },
  en: {
    fits: 'All services of this zone last a whole number of slots.',
    misfits: 'These services do not last a whole number of slots. Change their duration or the slot:',
    item: (name: string, minutes: number, options: string) => `${name}, ${minutes} min (use ${options} min)`,
  },
}

/** Lists the services that stop matching when the slot length of a zone changes. */
export const ScheduleFit = () => {
  const { i18n } = useTranslation()
  const messages = copy[i18n.language === 'en' ? 'en' : 'uk']
  const slotDuration = useFormFields(([fields]) => Number(fields.slotDuration?.value) || 0)
  const resource = useFormFields(([fields]) => {
    const value = fields.resource?.value
    return Number(value && typeof value === 'object' && 'id' in value ? value.id : value) || 0
  })
  const [services, setServices] = useState<Service[]>([])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/services?depth=0&pagination=false&where[active][equals]=true', { credentials: 'include', signal: controller.signal })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
      .then((data: { docs: Service[] }) => setServices(data.docs))
      .catch(() => { if (!controller.signal.aborted) setServices([]) })
    return () => controller.abort()
  }, [])

  const entries = new Map(services.map((service) => [service.id, service]))
  const zoneServices = services.filter((service) =>
    service.bookable && service.durationMinutes && getCatalogResources(service, entries)?.includes(resource))
  if (!resource || !(slotDuration > 0) || !zoneServices.length) return null
  const misfits = zoneServices.flatMap(({ id, name, durationMinutes }) => {
    const fit = slotFit(durationMinutes ?? 0, slotDuration)
    return fit?.idle ? [{ id, text: messages.item(name, durationMinutes ?? 0, fit.suggestions.join(' / ')) }] : []
  })

  return (
    <div className="field-description" role="status">
      {misfits.length ? (
        <div style={{ color: 'var(--theme-warning-600)' }}>
          {messages.misfits}
          <ul style={{ margin: '0.25rem 0 0', paddingInlineStart: '1.1rem' }}>
            {misfits.map(({ id, text }) => <li key={id}>{text}</li>)}
          </ul>
        </div>
      ) : messages.fits}
    </div>
  )
}

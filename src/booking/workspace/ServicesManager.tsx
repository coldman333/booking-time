'use client'

import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'

import { currencyScale } from '@/booking/money'
import { slotFit } from '@/booking/utils/slotFit'
import { Button } from '@/components/ui/button'
import { supportEmail } from '@/site/contacts'
import type { TenantLanguage } from '@/site/sitePaths'

import { CalendarDialog } from './CalendarWorkspace'
import styles from './calendar.module.css'
import manage from './manage.module.css'
import { LoadState, ManageForm, Toggle, toggled, useManageData } from './manageClient'
import { manageMessages } from './manageMessages'
import type { LocalText, ManagedService, ServicesData } from './manageTypes'

type Editing = { kind: 'service'; item?: ManagedService; group?: number } | { kind: 'group'; item?: ManagedService }
type FormProps = {
  language: TenantLanguage; tenant: string; data: ServicesData
  close: () => void; saved: () => void; onBusy: (busy: boolean) => void
}

const localText = (text: LocalText, language: TenantLanguage) => text[language] || text.uk || text.en

export function ServicesManager({ language, tenant }: { language: TenantLanguage; tenant: string }) {
  const copy = manageMessages[language]
  const text = copy.services
  const { data, failed, reload } = useManageData<ServicesData>(tenant, 'section=services')
  const [editing, setEditing] = useState<Editing | null>(null)
  const [busy, setBusy] = useState(false)
  if (!data) return <LoadState failed={failed} reload={reload} copy={copy} />

  const money = new Intl.NumberFormat(copy.locale, { style: 'currency', currency: data.currency, minimumFractionDigits: 0 })
  const scale = currencyScale(data.currency)
  const zones = new Map(data.zones.map((zone) => [zone.id, zone.name]))
  const children = (parent: number) => data.services.filter((service) => service.parent === parent)
  const groups = data.services.filter(({ level }) => level === 'group')
  const close = () => { if (!busy) setEditing(null) }
  const formProps: FormProps = {
    language, tenant, data, close, onBusy: setBusy,
    saved: () => { setEditing(null); reload() },
  }

  function row(service: ManagedService) {
    const names = service.zones.flatMap((id) => zones.get(id) ?? [])
    return (
      <li key={service.id}>
        <button type="button" className={manage.row} data-nested={service.level === 'subservice'} data-off={!service.active} onClick={() => setEditing({ kind: 'service', item: service })}>
          <span className={manage.main}>
            <strong>{localText(service.name, language)}</strong>
            {names.length > 0 && <small>{names.join(', ')}</small>}
          </span>
          <span className={manage.tags}>
            {!service.active ? <span className={styles.status} data-status="none">{copy.hidden}</span> : <>
              {!service.bookable && <span className={styles.status} data-status="none">{text.noBooking}</span>}
              {!service.placed && data?.site !== 'none' && <span className={styles.status} data-status="none">{text.notPlaced}</span>}
            </>}
          </span>
          <span className={manage.facts}>
            <span>{service.price === null ? text.noPrice : money.format(service.price / scale)}</span>
            {service.durationMinutes && <small>{service.durationMinutes} {copy.minutes}</small>}
          </span>
          <Pencil aria-hidden="true" />
        </button>
        {children(service.id).length > 0 && <ul className={manage.rows}>{children(service.id).map(row)}</ul>}
      </li>
    )
  }

  return (
    <>
      <div className={manage.bar}>
        <p>{text.intro}</p>
        <Button variant="outline" onClick={() => setEditing({ kind: 'group' })}><Plus />{text.addGroup}</Button>
        <Button onClick={() => setEditing({ kind: 'service' })}><Plus />{text.add}</Button>
      </div>
      {failed && <LoadState failed reload={reload} copy={copy} />}
      {data.site !== 'ready' && (
        <p className={`${styles.settingsAlert} ${manage.alert}`}>
          {data.site === 'draft' ? text.draft : text.noSite} <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
        </p>
      )}
      {!data.zones.length && <p className={`${styles.settingsAlert} ${manage.alert}`}>{text.noZones}</p>}
      <div className={manage.stack}>
        {!groups.length && <p className={styles.settingsNote}>{text.empty}</p>}
        {groups.map((group) => (
          <section key={group.id} className={manage.card}>
            <div className={manage.cardHead}>
              <h2>
                {localText(group.name, language)}
                {!group.active && <span className={styles.status} data-status="none">{copy.hidden}</span>}
              </h2>
              <Button size="icon" variant="ghost" title={copy.edit} aria-label={`${copy.edit}: ${localText(group.name, language)}`} onClick={() => setEditing({ kind: 'group', item: group })}><Pencil /></Button>
              <Button size="icon" variant="ghost" title={text.addHere} aria-label={`${text.addHere}: ${localText(group.name, language)}`} onClick={() => setEditing({ kind: 'service', group: group.id })}><Plus /></Button>
            </div>
            {children(group.id).length
              ? <ul className={manage.rows}>{children(group.id).map(row)}</ul>
              : <p className={manage.emptyRow}>{text.emptyGroup}</p>}
          </section>
        ))}
      </div>
      {editing && (
        <CalendarDialog
          title={editing.kind === 'group' ? editing.item ? text.groupTitle : text.addGroup : editing.item ? text.editTitle : text.newTitle}
          closeLabel={copy.close}
          close={close}
        >
          {editing.kind === 'group'
            ? <GroupForm {...formProps} item={editing.item} />
            : <ServiceForm {...formProps} item={editing.item} group={editing.group} />}
        </CalendarDialog>
      )}
    </>
  )
}

function GroupForm({ item, data: _data, ...props }: FormProps & { item?: ManagedService }) {
  const copy = manageMessages[props.language]
  const text = copy.services
  const [name, setName] = useState(item?.name.uk ?? '')
  const [nameEn, setNameEn] = useState(item?.name.en ?? '')
  const [active, setActive] = useState(item?.active ?? true)
  return (
    <ManageForm {...props} body={() => ({ action: 'save-group', id: item?.id, name, nameEn, active })}>
      <label>{text.name}<input required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>{copy.english}<input maxLength={200} lang="en" value={nameEn} onChange={(event) => setNameEn(event.target.value)} /><small>{copy.englishHint}</small></label>
      {item && <Toggle label={text.groupActive} hint={text.groupHint} checked={active} change={setActive} />}
    </ManageForm>
  )
}

function ServiceForm({ item, group: initialGroup, data, ...props }: FormProps & { item?: ManagedService; group?: number }) {
  const copy = manageMessages[props.language]
  const text = copy.services
  const scale = currencyScale(data.currency)
  const nested = item?.level === 'subservice'
  const groups = data.services.filter(({ level }) => level === 'group')
  const activeZones = data.zones.filter(({ active }) => active)
  const [name, setName] = useState(item?.name.uk ?? '')
  const [nameEn, setNameEn] = useState(item?.name.en ?? '')
  const [description, setDescription] = useState(item?.description.uk ?? '')
  const [descriptionEn, setDescriptionEn] = useState(item?.description.en ?? '')
  const [group, setGroup] = useState(String(item?.parent ?? initialGroup ?? groups[0]?.id ?? ''))
  const [newGroup, setNewGroup] = useState('')
  const [price, setPrice] = useState(item?.price != null ? String(item.price / scale) : '')
  const [duration, setDuration] = useState(item?.durationMinutes ? String(item.durationMinutes) : '')
  const [chosen, setChosen] = useState(item?.zones ?? activeZones.map(({ id }) => id))
  const [active, setActive] = useState(item?.active ?? true)
  const [bookable, setBookable] = useState(item?.bookable ?? activeZones.length > 0)

  const slots = [...new Set(data.zones.flatMap(({ id, slotDuration }) => slotDuration && chosen.includes(id) ? [slotDuration] : []))]
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a
  const step = slots.reduce((common, slot) => common * slot / gcd(common, slot), 1)
  const minutes = Number(duration)
  const misfit = slots.find((slot) => slotFit(minutes, slot)?.idle)
  const suggestions = step === 1 ? [30, 60, 90, 120] : [1, 2, 3, 4, 6].map((count) => count * step).filter((value) => value <= 1440)

  return (
    <ManageForm {...props} body={() => ({
      action: 'save-service', id: item?.id, name, nameEn, description, descriptionEn, active, bookable,
      // An unreadable price is sent as 0, which the server refuses in words.
      price: price.trim() ? Math.round(Number(price.replace(',', '.').replace(/\s/g, '')) * scale) || 0 : null,
      durationMinutes: duration ? minutes : null,
      ...(!nested && { zones: chosen, ...(group ? { group: Number(group) } : { newGroup }) }),
    })}>
      <label>{text.name}<input required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
      {!nested && <>
        <label>{text.group}<select value={group} onChange={(event) => setGroup(event.target.value)}>
          {groups.map(({ id, name }) => <option key={id} value={id}>{localText(name, props.language)}</option>)}
          <option value="">{text.newGroup}</option>
        </select></label>
        {!group && <label>{text.newGroupName}<input required maxLength={200} value={newGroup} onChange={(event) => setNewGroup(event.target.value)} /></label>}
      </>}
      <div className={manage.pair}>
        <label>{text.price(data.currency)}<input inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /><small>{text.priceHint}</small></label>
        <label>{text.duration}<input type="number" min={1} max={1440} required={bookable} value={duration} onChange={(event) => setDuration(event.target.value)} />
          {bookable && step > 1 && <small data-warning={Boolean(misfit)}>{text.durationHint(step)}</small>}
        </label>
      </div>
      <div className={manage.chips}>
        {suggestions.map((value) => (
          <button key={value} type="button" aria-pressed={minutes === value} onClick={() => setDuration(String(value))}>{value} {copy.minutes}</button>
        ))}
      </div>
      {!nested && data.zones.length > 0 && (
        <fieldset>
          <legend>{text.zones}</legend>
          <div className={manage.checks}>
            {data.zones.filter(({ id, active }) => active || item?.zones.includes(id)).map(({ id, name, active }) => (
              <Toggle key={id} label={active ? name : `${name} (${text.inactive})`} checked={chosen.includes(id)} change={(on) => setChosen(toggled(chosen, id, on))} />
            ))}
          </div>
        </fieldset>
      )}
      <label>{text.description}<textarea maxLength={2000} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <details>
        <summary>{copy.english} ({copy.optional})</summary>
        <div>
          <label>Name<input lang="en" maxLength={200} value={nameEn} onChange={(event) => setNameEn(event.target.value)} /></label>
          <label>Description<textarea lang="en" maxLength={2000} rows={2} value={descriptionEn} onChange={(event) => setDescriptionEn(event.target.value)} /></label>
          <small>{copy.englishHint}</small>
        </div>
      </details>
      <Toggle label={text.active} hint={text.activeHint} checked={active} change={setActive} />
      <Toggle label={text.bookable} hint={text.bookableHint} checked={bookable} change={setBookable} />
    </ManageForm>
  )
}

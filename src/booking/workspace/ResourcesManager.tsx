'use client'

import { Pencil, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'

import { slotFit } from '@/booking/utils/slotFit'
import { Button } from '@/components/ui/button'
import type { TenantLanguage } from '@/site/sitePaths'

import { CalendarDialog } from './CalendarWorkspace'
import styles from './calendar.module.css'
import { dateLabel, moveDay } from './demoCalendar'
import manage from './manage.module.css'
import { LoadState, ManageForm, Toggle, toggled, useManageData } from './manageClient'
import { manageMessages, type ManageMessages } from './manageMessages'
import type { ManagedZone, ResourcesData, WorkingHours } from './manageTypes'

const steps = [15, 20, 30, 45, 60, 90, 120]
const defaultHours: WorkingHours[] = [1, 2, 3, 4, 5].map((day) => ({ day, startTime: '09:00', endTime: '18:00' }))

/** Groups neighbouring days with the same hours: "Пн–Пт 09:00–18:00". */
function hoursSummary(hours: WorkingHours[], weekdays: string[]) {
  const parts: { from: number; to: number; time: string }[] = []
  for (let day = 1; day <= 7; day++) {
    const time = hours.filter((row) => row.day === day).map(({ startTime, endTime }) => `${startTime}–${endTime}`).join(', ')
    if (!time) continue
    const last = parts.at(-1)
    if (last?.to === day - 1 && last.time === time) last.to = day
    else parts.push({ from: day, to: day, time })
  }
  return parts.map(({ from, to, time }) =>
    `${weekdays[from - 1]}${to > from ? `–${weekdays[to - 1]}` : ''} ${time}`).join(' · ')
}

export function ResourcesManager({ language, tenant }: { language: TenantLanguage; tenant: string }) {
  const copy = manageMessages[language]
  const text = copy.resources
  const { data, failed, reload } = useManageData<ResourcesData>(tenant, 'section=resources')
  const [editing, setEditing] = useState<{ item?: ManagedZone } | null>(null)
  const [busy, setBusy] = useState(false)
  if (!data) return <LoadState failed={failed} reload={reload} copy={copy} />

  const close = () => { if (!busy) setEditing(null) }
  return (
    <>
      <div className={manage.bar}>
        <p>{text.intro}<br />{text.used(data.zones.filter(({ active }) => active).length, data.limit)}</p>
        <Button onClick={() => setEditing({})}><Plus />{text.add}</Button>
      </div>
      {failed && <LoadState failed reload={reload} copy={copy} />}
      <div className={manage.stack}>
        {!data.zones.length ? <p className={styles.settingsNote}>{text.empty}</p> : (
          <div className={manage.card}>
            <ul className={manage.rows}>
              {data.zones.map((zone) => (
                <li key={zone.id}>
                  <button type="button" className={manage.row} data-off={!zone.active} onClick={() => setEditing({ item: zone })}>
                    <span className={manage.main}>
                      <strong>{zone.name}</strong>
                      {zone.description && <small>{zone.description}</small>}
                      <small>{zone.schedule?.weeklyHours.length ? hoursSummary(zone.schedule.weeklyHours, text.weekdays) : text.noSchedule}</small>
                    </span>
                    {!zone.active && <span className={styles.status} data-status="none">{text.off}</span>}
                    <span className={manage.facts}>
                      <small>{text.servicesCount(data.services.filter(({ zones }) => zones.includes(zone.id)).length)}</small>
                    </span>
                    <Pencil aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {editing && (
        <CalendarDialog title={editing.item ? text.editTitle : text.newTitle} closeLabel={copy.close} close={close}>
          <ZoneForm
            language={language} tenant={tenant} data={data} item={editing.item} close={close} onBusy={setBusy}
            saved={() => { setEditing(null); reload() }}
          />
        </CalendarDialog>
      )}
    </>
  )
}

function Hours({ hours, change, copy }: { hours: WorkingHours[]; change: (hours: WorkingHours[]) => void; copy: ManageMessages['resources'] }) {
  const replace = (row: WorkingHours, patch: Partial<WorkingHours>) => change(hours.map((other) => other === row ? { ...other, ...patch } : other))
  const monday = hours.filter(({ day }) => day === 1)
  return (
    <fieldset>
      <legend>{copy.hours}</legend>
      {copy.weekdays.map((label, index) => {
        const day = index + 1
        const rows = hours.filter((row) => row.day === day)
        return (
          <div key={label} className={manage.day}>
            <Toggle label={label} checked={rows.length > 0} change={(on) => change(on
              ? [...hours, { ...(hours[0] ?? defaultHours[0]), day }] : hours.filter((row) => row.day !== day))} />
            {!rows.length ? <span>{copy.dayOff}</span> : (
              <div className={manage.intervals}>
                {rows.map((row, position) => (
                  <div key={position} className={manage.interval}>
                    <input type="time" required aria-label={`${label}, ${copy.from}`} value={row.startTime} onChange={(event) => replace(row, { startTime: event.target.value })} />
                    <span aria-hidden="true">–</span>
                    {/* Midnight closes the day: the input shows it as 00:00. */}
                    <input type="time" required aria-label={`${label}, ${copy.to}`} value={row.endTime === '24:00' ? '00:00' : row.endTime} onChange={(event) => replace(row, { endTime: event.target.value === '00:00' ? '24:00' : event.target.value })} />
                    {position === 0 ? (
                      <button type="button" className={manage.iconButton} title={copy.addBreak} aria-label={`${label}, ${copy.addBreak}`} onClick={() => {
                        const last = rows[rows.length - 1]
                        const added = rows.length === 1 && row.startTime < '13:00' && row.endTime > '14:00'
                          ? hours.flatMap((other) => other === row ? [{ ...row, endTime: '13:00' }, { ...row, startTime: '14:00' }] : [other])
                          : [...hours, { day, startTime: last.endTime === '24:00' ? '23:00' : last.endTime, endTime: '24:00' }]
                        change(added)
                      }}><Plus /></button>
                    ) : (
                      <button type="button" className={manage.iconButton} title={copy.remove} aria-label={`${label}, ${copy.remove}`} onClick={() => change(hours.filter((other) => other !== row))}><Trash2 /></button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}
      {monday.length > 0 && (
        <div className={manage.chips}>
          <button type="button" onClick={() => change([...new Set(hours.map(({ day }) => day))].flatMap((day) => monday.map((row) => ({ ...row, day }))))}>{copy.copyDays}</button>
        </div>
      )}
    </fieldset>
  )
}

function DaysOff({ days, change, copy, locale }: {
  days: string[]; change: (days: string[]) => void; copy: ManageMessages['resources']; locale: string
}) {
  const [from, setFrom] = useState('')
  const [until, setUntil] = useState('')
  const [today] = useState(() => new Date().toLocaleDateString('sv-SE'))
  function add() {
    if (!from) return
    const added = [from]
    while (until > added[added.length - 1] && added.length < 92) added.push(moveDay(added[added.length - 1], 1))
    change([...new Set([...days, ...added])].sort())
    setFrom('')
    setUntil('')
  }
  return (
    <fieldset>
      <legend>{copy.daysOff}</legend>
      <div className={manage.chips}>
        {days.filter((day) => day >= today).map((day) => (
          <button key={day} type="button" aria-label={`${copy.remove}: ${day}`} onClick={() => change(days.filter((other) => other !== day))}>
            {dateLabel(day, { day: 'numeric', month: 'short' }, locale)}<X />
          </button>
        ))}
      </div>
      <div className={manage.dayOff}>
        <label>{copy.date}<input type="date" min={today} value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>{copy.until}<input type="date" min={from || today} value={until} onChange={(event) => setUntil(event.target.value)} /></label>
        <Button type="button" variant="outline" disabled={!from} onClick={add}>{copy.addDayOff}</Button>
      </div>
    </fieldset>
  )
}

function ZoneForm({ item, data, ...props }: {
  language: TenantLanguage; tenant: string; data: ResourcesData; item?: ManagedZone
  close: () => void; saved: () => void; onBusy: (busy: boolean) => void
}) {
  const copy = manageMessages[props.language]
  const text = copy.resources
  const pattern = item?.schedule ?? data.zones.find(({ active, schedule }) => active && schedule)?.schedule
  const [name, setName] = useState(item?.name ?? '')
  const [description, setDescription] = useState(item?.description ?? '')
  const [active, setActive] = useState(item?.active ?? true)
  const [hours, setHours] = useState(item ? item.schedule?.weeklyHours ?? [] : pattern?.weeklyHours.length ? pattern.weeklyHours : defaultHours)
  const [slot, setSlot] = useState(pattern?.slotDuration ?? 30)
  const [gap, setGap] = useState(String(pattern?.gap ?? 0))
  const [daysOff, setDaysOff] = useState(item?.schedule?.daysOff ?? [])
  const [chosen, setChosen] = useState(data.services.filter(({ zones }) => item && zones.includes(item.id)).map(({ id }) => id))

  const label = (value: { uk: string; en: string }) => value[props.language] || value.uk || value.en
  const groups = [...new Set(data.services.map(({ group }) => label(group)))]
  const misfits = data.services.filter(({ id, bookable, durationMinutes }) =>
    chosen.includes(id) && bookable && durationMinutes && slotFit(durationMinutes, slot)?.idle)

  return (
    <ManageForm {...props} body={() => ({
      action: 'save-resource', id: item?.id, name, description, active, slotDuration: slot, gap: Number(gap || 0),
      weeklyHours: hours, daysOff, services: chosen,
    })}>
      <label>{text.name}<input required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>{text.description}<input maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} /><small>{text.descriptionHint}</small></label>
      <Toggle label={text.active} hint={text.activeHint} checked={active} change={setActive} />
      <Hours hours={hours} change={setHours} copy={text} />
      <div className={manage.pair}>
        <label>{text.slot}<select value={slot} onChange={(event) => setSlot(Number(event.target.value))}>
          {[...new Set([...steps, slot])].sort((a, b) => a - b).map((value) => <option key={value} value={value}>{value}</option>)}
        </select></label>
        <label>{text.gap}<input type="number" min={0} max={240} value={gap} onChange={(event) => setGap(event.target.value)} /></label>
      </div>
      <small>{text.slotHint}</small>
      {misfits.length > 0 && <p className={styles.settingsAlert}>{text.misfit(misfits.map(({ name }) => label(name)).join(', '))}</p>}
      <DaysOff days={daysOff} change={setDaysOff} copy={text} locale={copy.locale} />
      <fieldset>
        <legend>{text.services}</legend>
        {!data.services.length && <small>{text.noServices}</small>}
        {groups.map((group) => (
          <div key={group}>
            <p className={manage.groupLabel}>{group}</p>
            <div className={manage.checks}>
              {data.services.filter((service) => label(service.group) === group).map((service) => (
                <Toggle key={service.id} label={service.active ? label(service.name) : `${label(service.name)} (${copy.hidden.toLowerCase()})`} checked={chosen.includes(service.id)} change={(on) => setChosen(toggled(chosen, service.id, on))} />
              ))}
            </div>
          </div>
        ))}
      </fieldset>
    </ManageForm>
  )
}

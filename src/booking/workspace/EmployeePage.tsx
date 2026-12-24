'use client'

import { ArrowLeft, Camera, Mail, MapPin, Pencil, Phone, Trash2 } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { currencyScale } from '@/booking/money'
import type { TenantLanguage } from '@/site/sitePaths'

import { CalendarDialog } from './CalendarWorkspace'
import styles from './calendar.module.css'
import manage from './manage.module.css'
import { endpoint, LoadState, ManageForm, saveRecord, Toggle, toggled, useManageData } from './manageClient'
import { manageMessages } from './manageMessages'
import type { EmployeeBooking, EmployeeDetails, ManagedEmployee, StaffData } from './manageTypes'
import { workspaceMessages } from './workspaceMessages'

export type EmployeeDraft = Partial<ManagedEmployee>

const maxPhotoFile = 10 * 1024 * 1024
const photoSize = 512

export function EmployeeAvatar({ tenant, employee, large }: {
  tenant: string; employee: Pick<ManagedEmployee, 'name' | 'photo'>; large?: boolean
}) {
  const initials = employee.name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase()
  return (
    <span className={manage.avatar} data-large={large} aria-hidden="true">
      {/* The photo needs the workspace session, which the image optimizer does not have. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {employee.photo ? <img src={`${endpoint(tenant)}?section=photo&id=${employee.photo}`} alt="" loading="lazy" /> : initials}
    </span>
  )
}

/** Crops the photo to a small square before it is sent, so a picture from a phone uploads at once. */
async function squarePhoto(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return null
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = photoSize
  const context = canvas.getContext('2d')
  if (!context) return null
  context.fillStyle = '#fff'
  context.fillRect(0, 0, photoSize, photoSize)
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, photoSize, photoSize)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', .9).split(',')[1] ?? null
}

export function EmployeePage({ language, tenant, timeZone, id, back }: {
  language: TenantLanguage; tenant: string; timeZone: string; id: string; back: string
}) {
  const copy = manageMessages[language]
  const text = copy.staff
  const [page, setPage] = useState(1)
  const { data, failed, reload } = useManageData<EmployeeDetails>(tenant, `section=employee&id=${id}&page=${page}`)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)

  async function save(body: Record<string, unknown>) {
    setBusy(true)
    const refusal = await saveRecord(language, tenant, { id: Number(id), ...body })
    setBusy(false)
    setError(refusal ?? '')
    if (!refusal) reload()
  }

  async function choosePhoto(chosen?: File) {
    if (!chosen || busy) return
    if (chosen.size > maxPhotoFile) return setError(copy.errors['photo-too-large']())
    setBusy(true)
    const image = await squarePhoto(chosen)
    if (image) return save({ action: 'save-photo', image })
    setBusy(false)
    setError(copy.errors['invalid-photo']())
  }

  const backLink = <a className={manage.back} href={back}><ArrowLeft aria-hidden="true" />{text.back}</a>
  if (!data) return <>{backLink}<LoadState failed={failed} reload={reload} copy={copy} /></>

  const { employee, resources, done, upcoming, unassigned } = data
  const places = resources.filter(({ id }) => employee.resources.includes(id)).map(({ name }) => name).join(', ')
  const list = (bookings: EmployeeBooking[], action?: (booking: EmployeeBooking) => ReactNode) => (
    <BookingRows language={language} timeZone={timeZone} bookings={bookings} action={action} />
  )
  return (
    <>
      {backLink}
      {failed && <LoadState failed reload={reload} copy={copy} />}
      <div className={manage.stack}>
        <section className={`${manage.card} ${manage.profile}`}>
          <EmployeeAvatar tenant={tenant} employee={employee} large />
          <div className={manage.profileMain}>
            <h2>{employee.name}</h2>
            {employee.position && <p>{employee.position}</p>}
            <ul>
              <li><MapPin aria-hidden="true" />{places || text.noZones}</li>
              {employee.phone && <li><Phone aria-hidden="true" /><a href={`tel:${employee.phone.replace(/[^+\d]/g, '')}`}>{employee.phone}</a></li>}
              {employee.email && <li><Mail aria-hidden="true" /><a href={`mailto:${employee.email}`}>{employee.email}</a></li>}
            </ul>
            {(employee.access || !employee.active) && (
              <span className={manage.tags}>
                {employee.access && <span className={styles.status} data-status="active">{text.access[employee.access]}</span>}
                {!employee.active && <span className={styles.status} data-status="none">{text.off}</span>}
              </span>
            )}
          </div>
          <div className={manage.profileActions}>
            <Button size="sm" onClick={() => setEditing(true)}><Pencil />{copy.edit}</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => file.current?.click()}><Camera />{employee.photo ? text.changePhoto : text.addPhoto}</Button>
            {employee.photo && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void save({ action: 'save-photo', image: null })}><Trash2 />{text.removePhoto}</Button>}
            <input
              ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label={text.photo}
              onChange={(event) => { void choosePhoto(event.target.files?.[0]); event.target.value = '' }}
            />
            <small>{text.photoHint}</small>
          </div>
        </section>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {upcoming.length > 0 && (
          <section className={manage.card}>
            <div className={manage.cardHead}><h2>{text.upcoming}</h2></div>
            {list(upcoming)}
          </section>
        )}
        <section className={manage.card}>
          <div className={manage.cardHead}><h2>{text.done}{done.total > 0 && <span>{done.total}</span>}</h2></div>
          {done.bookings.length ? list(done.bookings) : <p className={manage.emptyRow}>{text.noDone}</p>}
        </section>
        {done.pages > 1 && (
          <div className={manage.pager}>
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{copy.customers.previousPage}</Button>
            {copy.customers.page(done.page, done.pages)}
            <Button size="sm" variant="outline" disabled={page >= done.pages} onClick={() => setPage(page + 1)}>{copy.customers.nextPage}</Button>
          </div>
        )}
        {unassigned.length > 0 && (
          <section className={manage.card}>
            <div className={manage.cardHead}><h2>{text.unassigned}</h2></div>
            <p className={manage.emptyRow}>{text.unassignedHint}</p>
            {list(unassigned, (booking) => (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void save({ action: 'assign-booking', booking: booking.id })}>{text.assign}</Button>
            ))}
          </section>
        )}
      </div>
      {editing && (
        <CalendarDialog title={text.editTitle} closeLabel={copy.close} close={() => { if (!busy) setEditing(false) }}>
          <EmployeeForm
            language={language} tenant={tenant} resources={resources} item={employee} close={() => setEditing(false)} onBusy={setBusy}
            saved={() => { setEditing(false); reload() }}
          />
        </CalendarDialog>
      )}
    </>
  )
}

function BookingRows({ language, timeZone, bookings, action }: {
  language: TenantLanguage; timeZone: string; bookings: EmployeeBooking[]; action?: (booking: EmployeeBooking) => ReactNode
}) {
  const copy = manageMessages[language]
  const date = new Intl.DateTimeFormat(copy.locale, { timeZone, dateStyle: 'medium', timeStyle: 'short' })
  const price = ({ price, currency }: EmployeeBooking) => price && currency
    ? new Intl.NumberFormat(copy.locale, { style: 'currency', currency }).format(price / currencyScale(currency)) : null
  return (
    <ul className={manage.rows}>
      {bookings.map((booking) => (
        <li key={booking.id} className={manage.row}>
          <span className={manage.main}>
            <strong>{booking.service ?? copy.customers.noService}</strong>
            <small>{[booking.customer, booking.zone].filter(Boolean).join(' · ')}</small>
          </span>
          <span className={manage.facts}>
            <span>{date.format(new Date(booking.startTime))}</span>
            {price(booking) && <small>{price(booking)}</small>}
          </span>
          {booking.status === 'pending' && <span className={styles.status} data-status="pending">{workspaceMessages[language].status.pending}</span>}
          {action?.(booking)}
        </li>
      ))}
    </ul>
  )
}

export function EmployeeForm({ item, resources, ...props }: {
  language: TenantLanguage; tenant: string; resources: StaffData['resources']; item: EmployeeDraft
  close: () => void; saved: () => void; onBusy: (busy: boolean) => void
}) {
  const text = manageMessages[props.language].staff
  const [name, setName] = useState(item.name ?? '')
  const [position, setPosition] = useState(item.position ?? '')
  const [phone, setPhone] = useState(item.phone ?? '')
  const [email, setEmail] = useState(item.email ?? '')
  const [active, setActive] = useState(item.active ?? true)
  const [chosen, setChosen] = useState(item.resources ?? [])
  const offered = resources.filter(({ id, active }) => active || item.resources?.includes(id))
  return (
    <ManageForm {...props} body={() => ({ action: 'save-employee', id: item.id, name, position, phone, email, active, resources: chosen })}>
      <label>{text.name}<input required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>{text.position}<input maxLength={200} value={position} onChange={(event) => setPosition(event.target.value)} /></label>
      {offered.length > 0 && (
        <fieldset>
          <legend>{text.zones}</legend>
          <div className={manage.checks}>
            {offered.map(({ id, name }) => (
              <Toggle key={id} label={name} checked={chosen.includes(id)} change={(on) => setChosen(toggled(chosen, id, on))} />
            ))}
          </div>
        </fieldset>
      )}
      <label>{text.phone}<input type="tel" maxLength={80} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
      <label>{text.email}<input type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /><small>{text.emailHint}</small></label>
      {item.id && <Toggle label={text.active} hint={text.activeHint} checked={active} change={setActive} />}
    </ManageForm>
  )
}

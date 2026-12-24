'use client'

import {
  CalendarDays, CalendarRange, ChevronDown, ChevronLeft, ChevronRight,
  CircleCheck, Clock3, Coffee, IdCard, Layers, Plus, Tag, Trash2, UserRound, X,
} from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { tenantWorkspacePath, type TenantLanguage } from '@/site/sitePaths'

import { BookingForm } from './DemoBookingForm'
import { MiniCalendar } from './MiniCalendar'
import {
  breakEnd, breakStart, closing, dateLabel, getDailyLoad, getDemoClock, getWeek, initialBookings, isPastSlot,
  moveDay, opening, step, timeLabel, type DemoCalendarData, type DemoClock, type Position,
} from './demoCalendar'
import { LiveBookingForm } from './LiveBookingForm'
import { useLiveCalendar, type CalendarBooking, type CalendarResource, type LiveWorkspace } from './liveCalendar'
import styles from './calendar.module.css'
import manage from './manage.module.css'
import { workspaceLiveMessages, workspaceMessages, type WorkspaceMessages } from './workspaceMessages'
import { WorkspaceSidebar, type WorkspaceLinks } from './WorkspaceSidebar'

const resourceTones = ['mint', 'lilac', 'sky', 'sand']
type Mode = 'day' | 'week'
type Column = { date: string; resource: string }
type FormState = { position: Position; booking?: CalendarBooking }

function bookingService(booking: CalendarBooking, copy: WorkspaceMessages) {
  return { name: booking.serviceName ?? copy.serviceNotChosen, price: booking.priceLabel }
}

export function CalendarDialog({ title, close, children, closeLabel }: { title: string; close: () => void; children: ReactNode; closeLabel: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog ref={ref} aria-label={title} className={styles.dialog} onCancel={(event) => { event.preventDefault(); close() }}>
      <div className={styles.panelHeading}>
        <h2>{title}</h2>
        <Button variant="ghost" size="icon" aria-label={closeLabel} onClick={close}><X /></Button>
      </div>
      {children}
    </dialog>
  )
}

function BookingCard({ booking, active, select, copy, resource, gridStart }: {
  booking: CalendarBooking; active: boolean; select: () => void; copy: WorkspaceMessages
  resource?: CalendarResource; gridStart: number
}) {
  const service = bookingService(booking, copy)
  const StatusIcon = booking.status === 'confirmed' ? CircleCheck : booking.status === 'pending' ? CalendarDays : X

  return (
    <button
      type="button"
      className={styles.booking}
      style={{ '--start': (booking.start - gridStart) / 60, '--length': (booking.end - booking.start) / 60 } as CSSProperties}
      data-tone={resource?.tone}
      data-status={booking.status}
      data-compact={booking.end - booking.start < 45}
      aria-pressed={active}
      aria-label={`${booking.customer}, ${timeLabel(booking.start)}–${timeLabel(booking.end)}, ${copy.status[booking.status]}`}
      onClick={select}
    >
      <span>{timeLabel(booking.start)}–{timeLabel(booking.end)} <StatusIcon aria-hidden="true" /></span>
      <strong>{booking.customer}</strong>
      <span className={styles.bookingService}>
        <span>{service.name}</span>
        {service.price && <span>{service.price}</span>}
      </span>
    </button>
  )
}

function Details({ booking, reschedule, setStatus, copy, resource, live }: {
  booking: CalendarBooking
  resource?: CalendarResource
  live?: Pick<LiveWorkspace, 'contact' | 'detailStatus' | 'retryDetails' | 'busy' | 'writeError' | 'copy' | 'employees' | 'setEmployees'>
  reschedule: () => void
  setStatus: (status: 'confirmed' | 'cancelled') => void
  copy: WorkspaceMessages
}) {
  const service = bookingService(booking, copy)
  const [confirmCancel, setConfirmCancel] = useState(false)

  return (
    <>
      <div className={styles.details}>
        <span className={styles.status} data-status={booking.status}>
          {booking.status === 'confirmed' ? <CircleCheck /> : <Clock3 />}
          {copy.status[booking.status]}
        </span>
        <dl>
          <div><UserRound /><dt>{copy.customer}</dt><dd>{booking.customer}
            {live?.contact?.email && <small>{live.contact.email}</small>}
            {live?.contact?.phone && <small>{live.contact.phone}</small>}
            {live?.detailStatus === 'loading' && <small role="status">{live.copy.loading}</small>}
            {live?.detailStatus === 'error' && <small>{live.copy.detailsFailed} <button type="button" onClick={live.retryDetails}>{live.copy.retry}</button></small>}
          </dd></div>
          <div><Layers /><dt>{copy.service}</dt><dd>{service.name}</dd></div>
          <div><CalendarDays /><dt>{copy.dateTime}</dt><dd>{dateLabel(booking.date, { dateStyle: 'long' }, copy.locale)}, {timeLabel(booking.start)}–{timeLabel(booking.end)}</dd></div>
          <div><UserRound /><dt>{copy.resource}</dt><dd>{resource?.name}</dd></div>
          {live && <Performers booking={booking} live={live} />}
          {service.price && <div><Tag /><dt>{copy.price}</dt><dd>{service.price}</dd></div>}
        </dl>
        {booking.note && <p><span>{copy.note}</span>{booking.note}</p>}
      </div>
      {live?.writeError && <p className={styles.detailError} role="alert">{live.writeError}</p>}
      {(booking.status === 'pending' || booking.status === 'confirmed') && (
        <div className={styles.actions}>
          {confirmCancel ? (
            <>
              <span role="status">{live?.copy.askCancel ?? copy.askCancel}</span>
              <Button variant="outline" onClick={() => setConfirmCancel(false)}>{copy.back}</Button>
              <Button variant="destructive" disabled={live?.busy} onClick={() => setStatus('cancelled')}>{copy.confirmCancel}</Button>
            </>
          ) : (
            <>
              <Button variant="outline" disabled={live?.busy} onClick={reschedule}><CalendarRange />{copy.move}</Button>
              {booking.status === 'pending' && <Button disabled={live?.busy} onClick={() => setStatus('confirmed')}><CircleCheck />{copy.confirm}</Button>}
              <Button variant="outline" className={styles.cancel} disabled={live?.busy} onClick={() => setConfirmCancel(true)}><Trash2 />{copy.cancel}</Button>
            </>
          )}
        </div>
      )}
    </>
  )
}

/** Who does the work: first the people of this resource, then anyone else of the team. */
function Performers({ booking, live }: {
  booking: CalendarBooking; live: Pick<LiveWorkspace, 'employees' | 'setEmployees' | 'busy' | 'copy'>
}) {
  const chosen = booking.employees ?? []
  const open = booking.status === 'pending' || booking.status === 'confirmed'
  const offered = live.employees.filter(({ id, active, resources }) =>
    chosen.includes(id) || (open && active && resources.includes(Number(booking.resource))))
  const others = open ? live.employees.filter((employee) => employee.active && !offered.includes(employee)) : []
  if (!offered.length && !others.length) return null
  return (
    <div>
      <IdCard /><dt>{live.copy.employees}</dt>
      <dd className={manage.performers}>
        {offered.map(({ id, name }) => (
          <button key={id} type="button" aria-pressed={chosen.includes(id)} disabled={!open || live.busy}
            onClick={() => void live.setEmployees(booking.id, chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id])}>
            {name}
          </button>
        ))}
        {others.length > 0 && (
          <select aria-label={live.copy.otherEmployee} value="" disabled={live.busy}
            onChange={(event) => void live.setEmployees(booking.id, [...chosen, Number(event.target.value)])}>
            <option value="" disabled>{live.copy.otherEmployee}</option>
            {others.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        )}
      </dd>
    </div>
  )
}

type Tenant = { slug: string; name: string; timeZone: string }
type CalendarProps = { language: TenantLanguage; initialClock: DemoClock; logo?: ReactNode; teamEntry?: ReactNode }
type LiveCalendarProps = Pick<CalendarProps, 'language' | 'logo'> & {
  tenant: Tenant; organizationSelector?: ReactNode; initialClock: DemoClock; scheduleHref?: string; settingsHref?: string; links?: WorkspaceLinks
}

export function LiveCalendarWorkspace(props: LiveCalendarProps) {
  return <Workspace key={props.tenant.slug} {...props} />
}

export function CalendarWorkspace(props: CalendarProps & { demo: DemoCalendarData }) {
  return <Workspace {...props} />
}

function Workspace({ language, initialClock, logo, tenant, organizationSelector, teamEntry, demo, scheduleHref, settingsHref, links }: CalendarProps & {
  tenant?: Tenant; organizationSelector?: ReactNode; demo?: DemoCalendarData; scheduleHref?: string; settingsHref?: string; links?: WorkspaceLinks
}) {
  const copy = workspaceMessages[language]
  const [clock, setClock] = useState(initialClock)
  const { today, nowMinute } = clock
  const [date, selectDate] = useState(initialClock.today)
  const [mode, setMode] = useState<Mode>('day')
  const [resource, selectResource] = useState('')
  const [demoBookings, setBookings] = useState(() => demo ? initialBookings(initialClock.today, demo) : [])
  const [selection, selectBooking] = useState<{ id: number; date: string } | null>(
    demoBookings.length ? { id: 3, date: initialClock.today } : null,
  )
  const selected = selection?.id ?? null
  const [mobileDetail, setMobileDetail] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [form, setForm] = useState<FormState | null>(null)

  const live = useLiveCalendar({ tenant, language, date, mode, selected, setClock })
  const bookings = live?.bookings ?? demoBookings.map((booking): CalendarBooking => {
    const service = demo?.services.find(({ id }) => id === booking.service)
    return service && demo ? {
      ...booking,
      serviceName: service.name,
      priceLabel: new Intl.NumberFormat(copy.locale, { style: 'currency', currency: demo.currency }).format(service.price / 100),
    } : booking
  })
  const people: CalendarResource[] = live?.resources ?? demo?.resources.map((item, index) => ({
    ...item,
    active: true,
    tone: resourceTones[index % resourceTones.length],
    initials: item.name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase(),
  })) ?? []
  const firstResource = people.find((person) => person.active)?.id ?? people[0]?.id
  const visibleResource = people.some((person) => person.id === resource) ? resource : ''
  const gridStart = live?.gridStart ?? opening
  const gridEnd = live?.gridEnd ?? closing
  const hours = Array.from({ length: (gridEnd - gridStart) / 60 + 1 }, (_, index) => gridStart + 60 * index)
  const times = Array.from({ length: (gridEnd - gridStart) / step }, (_, index) => gridStart + step * index)

  useEffect(() => {
    if (tenant) return
    let timer: number
    const refreshClock = () => {
      window.clearTimeout(timer)
      const now = new Date()
      setClock(getDemoClock(now))
      timer = window.setTimeout(refreshClock, 60_000 - (now.getTime() % 60_000))
    }
    timer = window.setTimeout(refreshClock, 0)
    document.addEventListener('visibilitychange', refreshClock)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refreshClock)
    }
  }, [tenant])

  const active = bookings.find((item) => item.id === selected && item.date === selection?.date) ??
    bookings.find((item) => item.id === selected)
  const weekResource = visibleResource || firstResource
  const loadResource = mode === 'week' ? weekResource ?? '' : visibleResource
  const columns: Column[] = mode === 'day'
    ? people.filter(({ id }) => !visibleResource || visibleResource === id).map(({ id }) => ({ date, resource: id }))
    : weekResource ? getWeek(date).map((day) => ({ date: day, resource: weekResource })) : []

  function changeDate(day: string) {
    selectDate(day)
    selectBooking(null)
  }

  function changeMode(next: Mode) {
    setMode(next)
    if (next === 'week' && !resource && firstResource) selectResource(firstResource)
    selectBooking(null)
  }

  function showDetails(id: number, date: string) {
    selectBooking({ id, date })
    setMobileDetail(window.matchMedia('(max-width: 1040px)').matches)
  }

  function closeDetails() {
    setMobileDetail(false)
    selectBooking(null)
  }

  function openForm(position: Position, booking?: CalendarBooking) {
    setMobileDetail(false)
    setForm({ position, booking })
  }

  const detailContent = active && (
    <Details
      key={`${active.id}-${active.status}`}
      booking={active}
      copy={copy}
      live={live}
      resource={people.find(({ id }) => id === active.resource)}
      reschedule={() => openForm(active, active)}
      setStatus={(status) => {
        if (live) void live.updateStatus(active.id, status)
        else setBookings((list) => list.map((item) => item.id === active.id ? { ...item, status } : item))
      }}
    />
  )
  const visible = bookings.filter((booking) =>
    columns.some((column) => booking.date === column.date && booking.resource === column.resource),
  ).sort((first, second) => first.date.localeCompare(second.date) || first.start - second.start)

  return (
    <div className={styles.workspace} data-sidebar-collapsed={sidebarCollapsed}>
      <WorkspaceSidebar
        copy={copy}
        current="schedule"
        logo={logo}
        scheduleHref={scheduleHref ?? tenantWorkspacePath(language)}
        settingsHref={settingsHref}
        links={links}
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
      >
        <MiniCalendar
          key={date.slice(0, 7)}
          date={date}
          today={today}
          select={changeDate}
          copy={copy}
          dailyLoad={live?.getDailyLoad(loadResource) ?? getDailyLoad(demoBookings, loadResource, people.length)}
          partialLoad={Boolean(live)}
        />
      </WorkspaceSidebar>

      <main className={styles.main}>
        <header className={styles.header}>
          <div className={styles.title}><h1>{copy.schedule}</h1>{organizationSelector ?? <span>{tenant?.name ?? copy.demo}</span>}{teamEntry}</div>
          <div className={styles.toolbar}>
            <div className={styles.dateControls}>
              <Button variant="outline" onClick={() => changeDate(today)}>{copy.today}</Button>
              <Button variant="outline" size="icon" aria-label={mode === 'day' ? copy.previousDay : copy.previousWeek} onClick={() => changeDate(moveDay(date, mode === 'week' ? -7 : -1))}><ChevronLeft /></Button>
              <Button variant="outline" size="icon" aria-label={mode === 'day' ? copy.nextDay : copy.nextWeek} onClick={() => changeDate(moveDay(date, mode === 'week' ? 7 : 1))}><ChevronRight /></Button>
              <label className={styles.dateControl}>
                <CalendarDays aria-hidden="true" /><span>{dateLabel(date, { day: 'numeric', month: 'long', year: 'numeric' }, copy.locale)}</span>
                <input aria-label={copy.scheduleDate} type="date" value={date} onChange={(event) => { if (event.target.value) changeDate(event.target.value) }} />
              </label>
            </div>
            <div className={styles.mode} role="group" aria-label={copy.view}>
              <button aria-pressed={mode === 'day'} onClick={() => changeMode('day')}>{copy.day}</button>
              <button aria-pressed={mode === 'week'} onClick={() => changeMode('week')}>{copy.week}</button>
            </div>
            <label className={styles.resourceFilter}>
              <UserRound aria-hidden="true" />
              <select aria-label={copy.resource} value={visibleResource || (mode === 'week' ? firstResource : '') || ''} onChange={(event) => { selectResource(event.target.value); selectBooking(null) }}>
                {mode === 'day' && <option value="">{copy.allResources}</option>}
                {people.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
              <ChevronDown aria-hidden="true" />
            </label>
            <Button className={styles.add} disabled={!people.some((person) => person.active)} onClick={() => {
              const selectedResource = people.find((person) => person.active && person.id === resource)?.id ?? firstResource
              if (selectedResource) openForm({ date, resource: selectedResource, start: gridStart })
            }}><Plus />{copy.add}</Button>
          </div>
        </header>

        <div className={styles.content}>
          <section className={styles.calendar} aria-label={copy.grid} aria-busy={live?.status === 'loading'}>
            {live?.status !== undefined && live.status !== 'ready' && (
              <div className={styles.notice} role={live.status === 'loading' ? 'status' : 'alert'}>
                {live.status === 'loading' ? live.copy.loading : <>{live.copy.loadFailed} <Button variant="outline" size="sm" onClick={live.retry}>{live.copy.retry}</Button></>}
              </div>
            )}
            {(!live || live.status === 'ready') && !people.length && <p className={styles.notice}>{workspaceLiveMessages[language].noResources}</p>}
            {columns.length > 0 && (!live || live.status === 'ready') && <>
              <div className={styles.grid} data-mode={mode} style={{ '--columns': columns.length, '--hours': (gridEnd - gridStart) / 60 } as CSSProperties}>
                <div className={styles.axisHead} />
                {columns.map((column) => {
                  const person = people.find(({ id }) => id === column.resource)!
                  return (
                    <div className={styles.columnHead} key={`${column.date}-${column.resource}`}>
                      {mode === 'day' ? (
                        <><span className={styles.avatar} data-tone={person.tone}>{person.initials}</span><div><strong>{person.name}</strong></div></>
                      ) : (
                        <div><strong>{dateLabel(column.date, { weekday: 'short', day: 'numeric', month: 'short' }, copy.locale)}</strong></div>
                      )}
                    </div>
                  )
                })}
                <div className={styles.axis}>
                  {hours.map((hour) => <span key={hour} style={{ top: `calc(var(--hour) * ${(hour - gridStart) / 60})` }}>{timeLabel(hour)}</span>)}
                </div>
                {columns.map((column, index) => {
                  const elapsed = column.date < today ? gridEnd : column.date === today ? Math.min(nowMinute, gridEnd) : gridStart
                  const available = live?.windows.filter((item) => item.date === column.date && item.resource === column.resource)
                  return (
                    <div className={styles.column} data-live={Boolean(live)} key={`${column.date}-${column.resource}`}>
                      {times.map((start) => {
                        const position = { ...column, start }
                        return (
                          <button
                            key={start}
                            className={styles.slot}
                            type="button"
                            tabIndex={-1}
                            aria-label={`${copy.add} · ${timeLabel(start)}`}
                            style={{ '--start': (start - gridStart) / 60 } as CSSProperties}
                            disabled={isPastSlot(column.date, start, clock) || (live
                              ? !available?.some((window) => start < window.end && start + step > window.start)
                              : start >= breakStart && start < breakEnd)}
                            onClick={() => {
                              if (live || !isPastSlot(column.date, start, getDemoClock())) openForm(position)
                            }}
                          />
                        )
                      })}
                      {live && available?.map((window) => (
                        <div className={styles.working} key={window.instant} style={{ '--start': (window.start - gridStart) / 60, '--length': (window.end - window.start) / 60 } as CSSProperties} aria-hidden="true" />
                      ))}
                      {!live && <div className={styles.break}>
                        {(index === 0 || mode === 'week') && <><Coffee aria-hidden="true" /><span>13:00–14:00 · {copy.break}</span></>}
                      </div>}
                      {elapsed > gridStart && <div className={styles.past} style={{ '--elapsed': (elapsed - gridStart) / 60 } as CSSProperties} aria-hidden="true" />}
                      {visible.filter((booking) => booking.date === column.date && booking.resource === column.resource).map((booking) => (
                        <BookingCard key={booking.id} booking={booking} copy={copy} gridStart={gridStart} resource={people.find(({ id }) => id === booking.resource)} active={active?.id === booking.id && active.date === booking.date} select={() => showDetails(booking.id, booking.date)} />
                      ))}
                      {column.date === today && nowMinute >= gridStart && nowMinute < gridEnd && (
                        <div className={styles.now} style={{ '--start': (nowMinute - gridStart) / 60 } as CSSProperties}>
                          {(index === 0 || mode === 'week') && <span>{timeLabel(nowMinute)}</span>}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              <div className={styles.mobileList}>
                {visible.length === 0 && <p>{copy.noBookings}</p>}
                {visible.map((booking) => (
                  <div key={`${booking.id}-${booking.date}`} className={styles.listItem}>
                    <span>{mode === 'week' ? dateLabel(booking.date, { weekday: 'short', day: 'numeric', month: 'short' }, copy.locale) : people.find(({ id }) => id === booking.resource)?.name}</span>
                    <BookingCard booking={booking} copy={copy} gridStart={gridStart} resource={people.find(({ id }) => id === booking.resource)} active={active?.id === booking.id && active.date === booking.date} select={() => showDetails(booking.id, booking.date)} />
                  </div>
                ))}
              </div>
            </>}
          </section>
          {active && (
            <aside className={styles.panel} aria-label={copy.bookingDetails}>
              <div className={styles.panelHeading}><h2>{copy.booking}</h2><Button size="icon" variant="ghost" aria-label={copy.closeDetails} onClick={closeDetails}><X /></Button></div>
              {detailContent}
            </aside>
          )}
        </div>
      </main>

      {mobileDetail && active && <CalendarDialog title={copy.booking} closeLabel={copy.close} close={closeDetails}>{detailContent}</CalendarDialog>}
      {form && (
        <CalendarDialog title={form.booking ? copy.moveBooking : copy.add} closeLabel={copy.close} close={() => { if (!live?.busy) setForm(null) }}>
          {live ? <LiveBookingForm
            {...form}
            live={live}
            copy={copy}
            close={() => setForm(null)}
            saved={(id, target) => {
              if (resource && resource !== target.resource) selectResource(target.resource)
              selectDate(target.date)
              showDetails(id, target.date)
              setForm(null)
            }}
          /> : demo && <BookingForm
            position={form.position}
            resources={demo.resources}
            services={demo.services}
            booking={demoBookings.find(({ id }) => id === form.booking?.id)}
            bookings={demoBookings}
            clock={clock}
            copy={copy}
            close={() => setForm(null)}
            save={(data) => {
              const id = form.booking?.id ?? Math.max(0, ...bookings.map((booking) => booking.id)) + 1
              setBookings((current) => [...current.filter((booking) => booking.id !== id), { ...data, id }])
              if (resource && resource !== data.resource) selectResource(data.resource)
              selectDate(data.date)
              selectBooking({ id, date: data.date })
              setForm(null)
            }}
          />}
        </CalendarDialog>
      )}
    </div>
  )
}

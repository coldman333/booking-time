'use client'

import {
  CalendarCheck2, CalendarDays, CalendarRange, ChevronDown, ChevronLeft, ChevronRight,
  CircleCheck, Clock3, Coffee, Layers, List, PanelLeftClose, PanelLeftOpen, Plus, Settings, Tag,
  Trash2, UserRound, Users, X,
} from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { tenantWorkspacePath, type TenantLanguage } from '@/site/sitePaths'

import { BookingForm } from './DemoBookingForm'
import { MiniCalendar } from './MiniCalendar'
import {
  breakEnd, breakStart, closing, dateLabel, getDailyLoad, getDemoClock, getWeek, initialBookings, isPastSlot,
  moveDay, opening, resources, services, step, timeLabel, type DemoBooking, type DemoClock, type Position,
} from './demoCalendar'
import styles from './calendar.module.css'
import { workspaceMessages, type WorkspaceMessages } from './workspaceMessages'

const navigation = [
  { Icon: List },
  { Icon: Users },
  { Icon: Layers },
  { Icon: CalendarDays },
  { Icon: Settings },
]
const hours = Array.from({ length: (closing - opening) / 60 + 1 }, (_, index) => opening + 60 * index)
const times = Array.from({ length: (closing - opening) / step }, (_, index) => opening + step * index)
const priceLabel = (price: number, copy: WorkspaceMessages) =>
  `${new Intl.NumberFormat(copy.locale).format(price)} ${copy.currency}`
type Mode = 'day' | 'week'
type Column = { date: string; resource: string }
type FormState = { position: Position; booking?: DemoBooking }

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

function BookingCard({ booking, active, select, copy }: { booking: DemoBooking; active: boolean; select: () => void; copy: WorkspaceMessages }) {
  const service = services.find(({ id }) => id === booking.service)
  const resource = resources.find(({ id }) => id === booking.resource)
  const StatusIcon = booking.status === 'confirmed' ? CircleCheck : booking.status === 'pending' ? CalendarDays : X

  return (
    <button
      type="button"
      className={styles.booking}
      style={{ '--start': (booking.start - opening) / 60, '--length': (booking.end - booking.start) / 60 } as CSSProperties}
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
        <span>{service ? copy.services[service.id] : copy.noService}</span>
        {service && <span>{priceLabel(service.price, copy)}</span>}
      </span>
    </button>
  )
}

function Details({ booking, reschedule, setStatus, copy }: {
  booking: DemoBooking
  reschedule: () => void
  setStatus: (status: 'confirmed' | 'cancelled') => void
  copy: WorkspaceMessages
}) {
  const service = services.find(({ id }) => id === booking.service)
  const resource = resources.find(({ id }) => id === booking.resource)
  const [confirmCancel, setConfirmCancel] = useState(false)

  return (
    <>
      <div className={styles.details}>
        <span className={styles.status} data-status={booking.status}>
          {booking.status === 'confirmed' ? <CircleCheck /> : <Clock3 />}
          {copy.status[booking.status]}
        </span>
        <dl>
          <div><UserRound /><dt>{copy.customer}</dt><dd>{booking.customer}</dd></div>
          <div><Layers /><dt>{copy.service}</dt><dd>{service ? copy.services[service.id] : copy.noService}</dd></div>
          <div><CalendarDays /><dt>{copy.dateTime}</dt><dd>{dateLabel(booking.date, { dateStyle: 'long' }, copy.locale)}, {timeLabel(booking.start)}–{timeLabel(booking.end)}</dd></div>
          <div><UserRound /><dt>{copy.resource}</dt><dd>{resource?.name}</dd></div>
          {service && <div><Tag /><dt>{copy.price}</dt><dd>{priceLabel(service.price, copy)}</dd></div>}
        </dl>
        {booking.note && <p><span>{copy.note}</span>{booking.note}</p>}
      </div>
      {booking.status !== 'cancelled' && (
        <div className={styles.actions}>
          {confirmCancel ? (
            <>
              <span role="status">{copy.askCancel}</span>
              <Button variant="outline" onClick={() => setConfirmCancel(false)}>{copy.back}</Button>
              <Button variant="destructive" onClick={() => setStatus('cancelled')}>{copy.confirmCancel}</Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={reschedule}><CalendarRange />{copy.move}</Button>
              {booking.status === 'pending' && <Button onClick={() => setStatus('confirmed')}><CircleCheck />{copy.confirm}</Button>}
              <Button variant="outline" className={styles.cancel} onClick={() => setConfirmCancel(true)}><Trash2 />{copy.cancel}</Button>
            </>
          )}
        </div>
      )}
    </>
  )
}

export function CalendarWorkspace({ language, initialClock, logo }: { language: TenantLanguage; initialClock: DemoClock; logo?: ReactNode }) {
  const copy = workspaceMessages[language]
  const [clock, setClock] = useState(initialClock)
  const { today, nowMinute } = clock
  const [date, selectDate] = useState(initialClock.today)
  const [mode, setMode] = useState<Mode>('day')
  const [resource, selectResource] = useState('')
  const [bookings, setBookings] = useState(() => initialBookings(initialClock.today, copy.sampleNote))
  const [selected, selectBooking] = useState<number | null>(3)
  const [mobileDetail, setMobileDetail] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [form, setForm] = useState<FormState | null>(null)

  useEffect(() => {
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
  }, [])

  const active = bookings.find(({ id }) => id === selected)
  const columns: Column[] = mode === 'day'
    ? resources.filter(({ id }) => !resource || resource === id).map(({ id }) => ({ date, resource: id }))
    : getWeek(date).map((day) => ({ date: day, resource: resource || resources[0].id }))

  function changeDate(day: string) {
    selectDate(day)
    selectBooking(null)
  }

  function changeMode(next: Mode) {
    setMode(next)
    if (next === 'week' && !resource) selectResource(resources[0].id)
    selectBooking(null)
  }

  function showDetails(id: number) {
    selectBooking(id)
    setMobileDetail(window.matchMedia('(max-width: 1040px)').matches)
  }

  function closeDetails() {
    setMobileDetail(false)
    selectBooking(null)
  }

  function openForm(position: Position, booking?: DemoBooking) {
    setMobileDetail(false)
    setForm({ position, booking })
  }

  const detailContent = active && (
    <Details
      key={`${active.id}-${active.status}`}
      booking={active}
      copy={copy}
      reschedule={() => openForm(active, active)}
      setStatus={(status) => setBookings((list) => list.map((item) => item.id === active.id ? { ...item, status } : item))}
    />
  )
  const visible = bookings.filter((booking) =>
    columns.some((column) => booking.date === column.date && booking.resource === column.resource),
  ).sort((first, second) => first.date.localeCompare(second.date) || first.start - second.start)

  return (
    <div className={styles.workspace} data-sidebar-collapsed={sidebarCollapsed}>
      <aside className={styles.sidebar} id="workspace-sidebar">
        <div className={styles.sidebarTop}>
          <div className={styles.brand}>
            {logo ?? <><span className={styles.brandIcon}><CalendarCheck2 /></span><span className={styles.brandLabel}>Booking Time</span></>}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={styles.sidebarToggle}
            aria-label={sidebarCollapsed ? copy.expandSidebar : copy.collapseSidebar}
            title={sidebarCollapsed ? copy.expandSidebar : copy.collapseSidebar}
            aria-expanded={!sidebarCollapsed}
            aria-controls="workspace-sidebar"
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          >
            {sidebarCollapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        </div>
        {!sidebarCollapsed && (
          <MiniCalendar
            key={date.slice(0, 7)}
            date={date}
            today={today}
            select={changeDate}
            copy={copy}
            dailyLoad={getDailyLoad(bookings, resource)}
          />
        )}
        <nav className={styles.navigation} aria-label={copy.workspace}>
          <a href={tenantWorkspacePath(language)} aria-current="page" title={sidebarCollapsed ? copy.schedule : undefined}>
            <CalendarDays /><span className={styles.navLabel}>{copy.schedule}</span>
          </a>
          {navigation.map(({ Icon }, index) => {
            const label = copy.navigation[index]
            return (
              <span key={label} aria-disabled="true" title={sidebarCollapsed ? label : undefined}>
                <Icon /><span className={styles.navLabel}>{label}</span>
              </span>
            )
          })}
        </nav>
      </aside>

      <main className={styles.main}>
        <header className={styles.header}>
          <div className={styles.title}><h1>{copy.schedule}</h1><span>{copy.demo}</span></div>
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
              <select aria-label={copy.resource} value={resource} onChange={(event) => { selectResource(event.target.value); selectBooking(null) }}>
                {mode === 'day' && <option value="">{copy.allResources}</option>}
                {resources.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
              <ChevronDown aria-hidden="true" />
            </label>
            <Button className={styles.add} onClick={() => openForm({ date, resource: resource || resources[0].id, start: opening })}><Plus />{copy.add}</Button>
          </div>
        </header>

        <div className={styles.content}>
          <section className={styles.calendar} aria-label={copy.grid}>
            <div className={styles.grid} data-mode={mode} style={{ '--columns': columns.length } as CSSProperties}>
              <div className={styles.axisHead} />
              {columns.map((column) => {
                const person = resources.find(({ id }) => id === column.resource)!
                return (
                  <div className={styles.columnHead} key={`${column.date}-${column.resource}`}>
                    {mode === 'day' ? (
                      <><span className={styles.avatar} data-tone={person.tone}>{person.initials}</span><div><strong>{person.name}</strong><small>{copy.roles[person.id]}</small></div></>
                    ) : (
                      <div><strong>{dateLabel(column.date, { weekday: 'short', day: 'numeric', month: 'short' }, copy.locale)}</strong></div>
                    )}
                  </div>
                )
              })}
              <div className={styles.axis}>
                {hours.map((hour) => <span key={hour} style={{ top: `calc(var(--hour) * ${(hour - opening) / 60})` }}>{timeLabel(hour)}</span>)}
              </div>
              {columns.map((column, index) => {
                const elapsed = column.date < today ? closing : column.date === today ? Math.min(nowMinute, closing) : opening
                return (
                  <div className={styles.column} key={`${column.date}-${column.resource}`}>
                    {times.map((start) => {
                      const position = { ...column, start }
                      return (
                        <button
                          key={start}
                          className={styles.slot}
                          type="button"
                          tabIndex={-1}
                          aria-label={`${copy.add} · ${timeLabel(start)}`}
                          style={{ '--start': (start - opening) / 60 } as CSSProperties}
                          disabled={isPastSlot(column.date, start, clock) || (start >= breakStart && start < breakEnd)}
                          onClick={() => {
                            if (!isPastSlot(column.date, start, getDemoClock())) openForm(position)
                          }}
                        />
                      )
                    })}
                    <div className={styles.break}>
                      {(index === 0 || mode === 'week') && <><Coffee aria-hidden="true" /><span>13:00–14:00 · {copy.break}</span></>}
                    </div>
                    {elapsed > opening && <div className={styles.past} style={{ '--elapsed': (elapsed - opening) / 60 } as CSSProperties} aria-hidden="true" />}
                    {visible.filter((booking) => booking.date === column.date && booking.resource === column.resource).map((booking) => (
                      <BookingCard key={booking.id} booking={booking} copy={copy} active={selected === booking.id} select={() => showDetails(booking.id)} />
                    ))}
                    {column.date === today && nowMinute >= opening && nowMinute < closing && (
                      <div className={styles.now} style={{ '--start': (nowMinute - opening) / 60 } as CSSProperties}>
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
                <div key={booking.id} className={styles.listItem}>
                  <span>{mode === 'week' ? dateLabel(booking.date, { weekday: 'short', day: 'numeric', month: 'short' }, copy.locale) : resources.find(({ id }) => id === booking.resource)?.name}</span>
                  <BookingCard booking={booking} copy={copy} active={selected === booking.id} select={() => showDetails(booking.id)} />
                </div>
              ))}
            </div>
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
        <CalendarDialog title={form.booking ? copy.moveBooking : copy.add} closeLabel={copy.close} close={() => setForm(null)}>
          <BookingForm
            {...form}
            bookings={bookings}
            clock={clock}
            copy={copy}
            close={() => setForm(null)}
            save={(data) => {
              const id = form.booking?.id ?? Math.max(0, ...bookings.map((booking) => booking.id)) + 1
              setBookings((current) => [...current.filter((booking) => booking.id !== id), { ...data, id }])
              if (resource && resource !== data.resource) selectResource(data.resource)
              selectDate(data.date)
              selectBooking(id)
              setForm(null)
            }}
          />
        </CalendarDialog>
      )}
    </div>
  )
}

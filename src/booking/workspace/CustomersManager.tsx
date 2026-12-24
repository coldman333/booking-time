'use client'

import { ChevronRight, Plus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import type { TenantLanguage } from '@/site/sitePaths'

import { CalendarDialog } from './CalendarWorkspace'
import styles from './calendar.module.css'
import manage from './manage.module.css'
import { LoadState, ManageForm, useManageData } from './manageClient'
import { manageMessages } from './manageMessages'
import type { CustomerDetails, CustomersData, ManagedCustomer } from './manageTypes'
import { workspaceMessages } from './workspaceMessages'

type Props = { language: TenantLanguage; tenant: string; manager: boolean; timeZone: string }

export function CustomersManager({ language, tenant, manager, timeZone }: Props) {
  const copy = manageMessages[language]
  const text = copy.customers
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<{ item?: ManagedCustomer } | null>(null)
  const [busy, setBusy] = useState(false)
  const { data, failed, reload } = useManageData<CustomersData>(
    tenant, String(new URLSearchParams({ section: 'customers', page: String(page), q: query })),
  )

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(input.trim())
      setPage(1)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [input])

  const date = new Intl.DateTimeFormat(copy.locale, { timeZone, day: 'numeric', month: 'short', year: 'numeric' })
  const close = () => { if (!busy) setEditing(null) }
  return (
    <>
      <div className={manage.bar}>
        <label className={manage.search}>
          <Search aria-hidden="true" />
          <input type="search" aria-label={text.search} placeholder={text.search} maxLength={120} value={input} onChange={(event) => setInput(event.target.value)} />
        </label>
        <Button onClick={() => setEditing({})}><Plus />{text.add}</Button>
      </div>
      {(failed || !data) && <LoadState failed={failed} reload={reload} copy={copy} />}
      {data && (
        <div className={manage.stack}>
          <p className={styles.settingsNote} role="status">
            {data.total ? text.total(data.total) : query ? text.notFound : text.empty}
          </p>
          {data.customers.length > 0 && (
            <div className={manage.card}>
              <ul className={manage.rows}>
                {data.customers.map((customer) => (
                  <li key={customer.id}>
                    <button type="button" className={manage.row} onClick={() => setEditing({ item: customer })}>
                      <span className={manage.main}>
                        <strong>{customer.name || customer.email}</strong>
                        <small>{[customer.phone, customer.name && customer.email].filter(Boolean).join(' · ')}</small>
                      </span>
                      <span className={manage.facts}>
                        <small>{text.visits}: {customer.visits}</small>
                        {customer.nextVisit ? <small>{text.next}: {date.format(new Date(customer.nextVisit))}</small>
                          : customer.lastVisit && <small>{text.last}: {date.format(new Date(customer.lastVisit))}</small>}
                      </span>
                      <ChevronRight aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {data.pages > 1 && (
            <div className={manage.pager}>
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{text.previousPage}</Button>
              {text.page(data.page, data.pages)}
              <Button size="sm" variant="outline" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>{text.nextPage}</Button>
            </div>
          )}
        </div>
      )}
      {editing && (
        <CalendarDialog title={editing.item ? text.editTitle : text.newTitle} closeLabel={copy.close} close={close}>
          <CustomerForm
            language={language} tenant={tenant} manager={manager} timeZone={timeZone} item={editing.item} close={close} onBusy={setBusy}
            saved={() => { setEditing(null); reload() }}
          />
        </CalendarDialog>
      )}
    </>
  )
}

function CustomerForm({ item, manager, timeZone, ...props }: Props & {
  item?: ManagedCustomer; close: () => void; saved: () => void; onBusy: (busy: boolean) => void
}) {
  const copy = manageMessages[props.language]
  const text = copy.customers
  const [name, setName] = useState(item?.name ?? '')
  const [phone, setPhone] = useState(item?.phone ?? '')
  const [email, setEmail] = useState(item?.email ?? '')
  const [notes, setNotes] = useState(item?.notes ?? '')
  const locked = Boolean(item) && !manager
  return (
    <ManageForm {...props} body={() => ({ action: 'save-customer', id: item?.id, name, phone, email, ...(manager && { notes }) })}>
      <label>{text.name}<input maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>{text.phone}<input type="tel" maxLength={80} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
      <label>{text.email}<input type="email" required maxLength={254} readOnly={locked} value={email} onChange={(event) => setEmail(event.target.value)} />
        <small>{locked ? text.emailLocked : text.emailHint}</small></label>
      {manager && <label>{text.notes}<textarea maxLength={2000} rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} /><small>{text.notesHint}</small></label>}
      {item && <History language={props.language} tenant={props.tenant} id={item.id} timeZone={timeZone} />}
    </ManageForm>
  )
}

function History({ language, tenant, id, timeZone }: { language: TenantLanguage; tenant: string; id: number; timeZone: string }) {
  const copy = manageMessages[language]
  const { data, failed, reload } = useManageData<CustomerDetails>(tenant, `section=customer&id=${id}`)
  const date = new Intl.DateTimeFormat(copy.locale, { timeZone, dateStyle: 'medium', timeStyle: 'short' })
  return (
    <fieldset>
      <legend>{copy.customers.history}</legend>
      {!data ? <LoadState failed={failed} reload={reload} copy={copy} /> : !data.bookings.length ? <small>{copy.customers.noHistory}</small> : (
        <ul className={manage.history}>
          {data.bookings.map(({ id, startTime, status, service, zone }) => (
            <li key={id}>
              <span>{service ?? copy.customers.noService}<small>{[date.format(new Date(startTime)), zone].filter(Boolean).join(' · ')}</small></span>
              <span className={styles.status} data-status={status}>{workspaceMessages[language].status[status]}</span>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  )
}

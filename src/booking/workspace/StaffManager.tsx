'use client'

import { ChevronRight, Plus } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { supportEmail } from '@/site/contacts'
import type { TenantLanguage } from '@/site/sitePaths'

import { CalendarDialog } from './CalendarWorkspace'
import styles from './calendar.module.css'
import manage from './manage.module.css'
import { EmployeeAvatar, EmployeeForm, EmployeePage, type EmployeeDraft } from './EmployeePage'
import { LoadState, useManageData } from './manageClient'
import { manageMessages } from './manageMessages'
import type { StaffData } from './manageTypes'

type Props = { language: TenantLanguage; tenant: string; timeZone: string }

export function StaffManager(props: Props) {
  const query = useSearchParams()
  const employee = query.get('employee')
  // The language and the organization stay in the address.
  const link = (id?: number) => {
    const next = new URLSearchParams(query)
    next.delete('employee')
    if (id) next.set('employee', String(id))
    return `?${next}`
  }
  return employee && /^\d+$/.test(employee)
    ? <EmployeePage {...props} id={employee} back={link()} />
    : <StaffList {...props} link={link} />
}

function StaffList({ language, tenant, link }: Props & { link: (id: number) => string }) {
  const copy = manageMessages[language]
  const text = copy.staff
  const { data, failed, reload } = useManageData<StaffData>(tenant, 'section=staff')
  const [editing, setEditing] = useState<EmployeeDraft | null>(null)
  const [busy, setBusy] = useState(false)
  if (!data) return <LoadState failed={failed} reload={reload} copy={copy} />

  const places = new Map(data.resources.map(({ id, name }) => [id, name]))
  const close = () => { if (!busy) setEditing(null) }
  return (
    <>
      <div className={manage.bar}>
        <p>{text.intro}<br />{text.total(data.employees.filter(({ active }) => active).length)}</p>
        <Button onClick={() => setEditing({})}><Plus />{text.add}</Button>
      </div>
      {failed && <LoadState failed reload={reload} copy={copy} />}
      <div className={manage.stack}>
        {!data.employees.length ? <p className={styles.settingsNote}>{text.empty}</p> : (
          <div className={manage.card}>
            <ul className={manage.rows}>
              {data.employees.map((employee) => (
                <li key={employee.id}>
                  <a href={link(employee.id)} className={manage.row} data-off={!employee.active}>
                    <EmployeeAvatar tenant={tenant} employee={employee} />
                    <span className={manage.main}>
                      <strong>{employee.name}</strong>
                      {(employee.position || employee.phone) && <small>{[employee.position, employee.phone].filter(Boolean).join(' · ')}</small>}
                      <small>{employee.resources.flatMap((id) => places.get(id) ?? []).join(', ') || text.noZones}</small>
                    </span>
                    <span className={manage.tags}>
                      {employee.access && <span className={styles.status} data-status="active">{text.access[employee.access]}</span>}
                      {!employee.active && <span className={styles.status} data-status="none">{text.off}</span>}
                    </span>
                    <ChevronRight aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
        {data.logins.length > 0 && (
          <section className={manage.card}>
            <div className={manage.cardHead}><h2>{text.logins}</h2></div>
            <ul className={manage.rows}>
              {data.logins.map(({ name, email, access }) => (
                <li key={email} className={manage.row}>
                  <span className={manage.main}><strong>{name || email}</strong><small>{[name && email, text.access[access]].filter(Boolean).join(' · ')}</small></span>
                  <Button size="sm" variant="outline" onClick={() => setEditing({ name, email })}><Plus />{text.addCard}</Button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className={styles.settingsNote}>{text.loginHint} <a href={`mailto:${supportEmail}`}>{supportEmail}</a></p>
      </div>
      {editing && (
        <CalendarDialog title={text.newTitle} closeLabel={copy.close} close={close}>
          <EmployeeForm
            language={language} tenant={tenant} resources={data.resources} item={editing} close={close} onBusy={setBusy}
            saved={() => { setEditing(null); reload() }}
          />
        </CalendarDialog>
      )}
    </>
  )
}

import type { Payload } from 'payload'

import { getRelationshipID } from '@/access/tenantAccess'
import { formatMoney } from '@/billing/money'
import { monobankEnabled } from '@/billing/monobank'
import { getBilling, getRecentPayments, syncOpenPayments } from '@/billing/payments'
import type { Tenant } from '@/payload-types'
import { supportEmail } from '@/site/contacts'
import { getBookingBaseDomain } from '@/site/hosts'
import type { TenantLanguage } from '@/site/sitePaths'

import { BillingPayForm, type PayOption } from './BillingPayForm'
import styles from './calendar.module.css'
import { workspaceBillingMessages, workspaceMessages } from './workspaceMessages'

function siteAddress({ customDomain, customDomainStatus, slug }: Tenant) {
  if (customDomain && customDomainStatus === 'verified') return customDomain
  const base = getBookingBaseDomain()
  return base ? `${slug}.${base}` : slug
}

/** The caller must check that the signed-in person manages this tenant. */
export async function BillingSettings({ payload, tenant, email, language }: {
  payload: Payload; tenant: Tenant; email: string; language: TenantLanguage
}) {
  const copy = workspaceBillingMessages[language]
  await syncOpenPayments(payload, tenant.id)
  const [billing, payments] = await Promise.all([
    getBilling(payload, tenant.id, language), getRecentPayments(payload, tenant.id),
  ])
  const assigned = billing.quotes.find(({ price }) => price === getRelationshipID(billing.subscription?.price))
  const dates = new Intl.DateTimeFormat(workspaceMessages[language].locale, {
    dateStyle: 'long', timeZone: tenant.timeZone ?? 'Europe/Kyiv',
  })
  const formatDate = (value: string) => dates.format(new Date(value))
  const rates = new Intl.NumberFormat(language === 'uk' ? 'uk-UA' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 })

  const options = billing.quotes.map(({ interval, amount, currency, hryvniaAmount, rate }): PayOption => {
    const original = formatMoney(amount, currency, language)
    return {
      interval,
      price: hryvniaAmount === null ? original : `${formatMoney(hryvniaAmount, 'UAH', language)}${rate ? '*' : ''}`,
      payable: hryvniaAmount !== null,
      note: rate && (rate.currency === 'USD' ? copy.rateNote : copy.rateNoteOther)(
        original, formatDate(rate.date), `${rates.format(rate.rate)} ₴`,
      ),
    }
  })

  return (
    <section aria-labelledby="billing-heading">
      <h2 id="billing-heading">{copy.billing}</h2>
      <div className={styles.settingsGrid}>
        <div className={styles.settingsCard}>
          <h3>{copy.subscription}</h3>
          <dl>
            <div><dt>{copy.plan}</dt><dd>{billing.plan?.name ?? copy.noPlan}</dd></div>
            <div><dt>{copy.renewal}</dt><dd>{billing.paidThrough ? formatDate(billing.paidThrough) : copy.notPaid}</dd></div>
          </dl>
          <p><span className={styles.status} data-status={billing.status}>{copy.subscriptionStatus[billing.status]}</span></p>
          {billing.status === 'overdue' && <p className={styles.settingsAlert}>{copy.overdue}</p>}
        </div>
        <div className={styles.settingsCard}>
          <h3>{copy.account}</h3>
          <dl>
            <div><dt>{copy.organization}</dt><dd>{tenant.name}</dd></div>
            <div><dt>{copy.address}</dt><dd>{siteAddress(tenant)}</dd></div>
            <div><dt>{copy.adminEmail}</dt><dd>{email}</dd></div>
          </dl>
        </div>
        <div className={styles.settingsCard}>
          <h3>{copy.payment}</h3>
          {options.length
            ? <BillingPayForm language={language} tenant={tenant.slug} options={options} initial={assigned?.interval} online={monobankEnabled()} />
            : <p className={styles.settingsAlert}>{copy.noPlanHelp} <a href={`mailto:${supportEmail}`}>{supportEmail}</a>.</p>}
        </div>
        <div className={styles.settingsCard} data-wide="true">
          <h3>{copy.history}</h3>
          {payments.length ? (
            <ul className={styles.payments} role="list">
              {payments.map(({ id, createdAt, interval, hryvniaAmount, status, needsReview, periodEnd }) => {
                const shown = needsReview && status !== 'reversed' ? 'review' : status
                return (
                  <li key={id}>
                    <span>
                      {formatDate(createdAt)}
                      <small>{copy[interval]}{periodEnd && `, ${copy.paidUntil(formatDate(periodEnd))}`}</small>
                    </span>
                    <strong>{formatMoney(hryvniaAmount, 'UAH', language)}</strong>
                    <span className={styles.status} data-status={shown}>{copy.paymentStatus[shown]}</span>
                  </li>
                )
              })}
            </ul>
          ) : <p className={styles.settingsNote}>{copy.noPayments}</p>}
        </div>
      </div>
    </section>
  )
}

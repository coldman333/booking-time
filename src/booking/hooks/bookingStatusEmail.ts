import type { Booking } from '@/payload-types'
import { booktimeEmailFrame, escapeEmailHTML as escape } from '@/email/booktimeEmail'

const messages = {
  uk: {
    locale: 'uk-UA',
    pending: 'Запис очікує підтвердження',
    confirmed: 'Ваш запис підтверджено',
    rejected: 'Ваш запис відхилено',
    cancelled: 'Ваш запис скасовано',
    expired: 'Час підтвердження запису минув',
    reminder: 'Нагадуємо про ваш запис',
    duration: 'Тривалість', minutes: 'хв', resource: 'Майстер / бокс', service: 'Послуга', price: 'Вартість', address: 'Адреса',
    addToCalendar: 'Додати в Google Calendar',
  },
  en: {
    locale: 'en-GB',
    pending: 'Your booking is awaiting confirmation',
    confirmed: 'Your booking is confirmed',
    rejected: 'Your booking was declined',
    cancelled: 'Your booking is cancelled',
    expired: 'Your booking was not confirmed in time',
    reminder: 'A reminder of your booking',
    duration: 'Duration', minutes: 'min', resource: 'Specialist / bay', service: 'Service', price: 'Price', address: 'Address',
    addToCalendar: 'Add to Google Calendar',
  },
}

const demoColors: Record<string, string> = {
  'demo-barbershop': '#583727',
  'demo-tire-service': '#215b77',
}

export function bookingStatusEmail({
  booking, organization, slug, timeZone, resource, color, logoURL, language = 'uk', reminder = false, address,
}: {
  booking: Booking
  organization: string
  slug: string
  timeZone: string
  resource?: string
  color?: string | null
  logoURL?: string
  language?: 'uk' | 'en'
  reminder?: boolean
  address?: string | null
}) {
  const copy = messages[language]
  const start = new Date(booking.startTime)
  const end = new Date(booking.endTime)
  const time = new Intl.DateTimeFormat(copy.locale, { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const day = new Intl.DateTimeFormat(copy.locale, { timeZone, dateStyle: 'full' })
  const date = day.format(start)
  const endLabel = day.format(end) === date ? time.format(end) : `${day.format(end)}, ${time.format(end)}`
  const timeRange = `${time.format(start)} – ${endLabel}`
  const minutes = Math.round((end.getTime() - start.getTime()) / 60_000)
  const service = booking.serviceSnapshot
  const lines: [string, string][] = [[copy.duration, `${minutes} ${copy.minutes}`]]
  if (resource) lines.unshift([copy.resource, resource])
  if (service?.name) lines.push([copy.service, service.name])
  if (service?.price != null && service.currency && /^[A-Z]{3}$/.test(service.currency)) {
    const money = new Intl.NumberFormat(copy.locale, { style: 'currency', currency: service.currency })
    lines.push([copy.price, money.format(service.price / 10 ** (money.resolvedOptions().maximumFractionDigits ?? 2))])
  }

  if (address?.trim()) lines.push([copy.address, address.trim()])

  const title = copy[reminder ? 'reminder' : booking.status]
  const accent = color && /^#[0-9a-f]{6}$/i.test(color) ? color : demoColors[slug] ?? '#215b77'
  const eventName = service?.name ? `${organization} — ${service.name}` : organization
  const details = lines.map(([label, value]) => `${label}: ${value}`).join('\n')
  const calendar = new URL('https://calendar.google.com/calendar/render')
  const calendarDate = (value: Date) => value.toISOString().replace(/[-:]|\.\d{3}/g, '')
  calendar.search = new URLSearchParams({
    action: 'TEMPLATE',
    text: eventName,
    dates: `${calendarDate(start)}/${calendarDate(end)}`,
    details,
    ctz: timeZone,
  }).toString()
  const confirmed = booking.status === 'confirmed'
  const subject = `${organization} — ${title}`
  const text = [subject, date, `${timeRange} (${timeZone})`, details,
    ...(confirmed ? [`${copy.addToCalendar}: ${calendar.href}`] : [])].join('\n\n')

  const content = `<div style="padding:16px 18px;background:#f1f4f8;border-left:4px solid ${accent};border-radius:4px">
<p style="margin:0 0 5px;font-size:16px">${escape(date)}</p>
<p style="margin:0;font-size:23px;font-weight:bold">${escape(timeRange)}</p>
<p style="margin:6px 0 0;font-size:13px;color:#526174">${escape(timeZone)}</p></div>
<table width="100%" cellspacing="0" cellpadding="0" style="margin-top:14px;font-size:15px">
${lines.map(([label, value]) => `<tr><th scope="row" align="left" style="padding:10px 12px 10px 0;border-bottom:1px solid #e0e7ef;color:#526174">${escape(label)}</th><td style="padding:10px 0;border-bottom:1px solid #e0e7ef">${escape(value)}</td></tr>`).join('')}
</table>
${confirmed ? `<p style="margin:22px 0 0"><a href="${escape(calendar.href)}" style="display:inline-block;background:#182436;color:#fff;padding:13px 18px;border-radius:7px;text-decoration:none;font-weight:bold">${copy.addToCalendar}</a></p>` : ''}`
  const html = booktimeEmailFrame({ language, title, brand: organization, accent, logoURL, content })
  return { subject, text, html }
}

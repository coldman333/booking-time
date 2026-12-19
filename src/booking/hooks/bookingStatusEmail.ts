import type { Booking } from '@/payload-types'

const statusTitles = {
  pending: 'Запис очікує підтвердження',
  confirmed: 'Ваш запис підтверджено',
  rejected: 'Ваш запис відхилено',
  cancelled: 'Ваш запис скасовано',
  expired: 'Час підтвердження запису минув',
} satisfies Record<Booking['status'], string>

const demoColors: Record<string, string> = {
  'demo-barbershop': '#583727',
  'demo-tire-service': '#215b77',
}

const escape = (value: string) => value
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;')

export function bookingStatusEmail({
  booking, organization, slug, timeZone, resource, color, logoURL,
}: {
  booking: Booking
  organization: string
  slug: string
  timeZone: string
  resource?: string
  color?: string | null
  logoURL?: string
}) {
  const start = new Date(booking.startTime)
  const end = new Date(booking.endTime)
  const time = new Intl.DateTimeFormat('uk-UA', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const day = new Intl.DateTimeFormat('uk-UA', { timeZone, dateStyle: 'full' })
  const date = day.format(start)
  const endLabel = day.format(end) === date ? time.format(end) : `${day.format(end)}, ${time.format(end)}`
  const timeRange = `${time.format(start)} – ${endLabel}`
  const minutes = Math.round((end.getTime() - start.getTime()) / 60_000)
  const service = booking.serviceSnapshot
  const lines: [string, string][] = [['Тривалість', `${minutes} хв`]]
  if (resource) lines.unshift(['Майстер / бокс', resource])
  if (service?.name) lines.push(['Послуга', service.name])
  if (service?.price != null && service.currency && /^[A-Z]{3}$/.test(service.currency)) {
    const money = new Intl.NumberFormat('uk-UA', { style: 'currency', currency: service.currency })
    lines.push(['Вартість', money.format(service.price / 10 ** (money.resolvedOptions().maximumFractionDigits ?? 2))])
  }

  const title = statusTitles[booking.status]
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
    ...(confirmed ? [`Додати в Google Calendar: ${calendar.href}`] : [])].join('\n\n')

  const html = `<!doctype html><html lang="uk"><body style="margin:0;background:#f1f4f8;color:#182436;font-family:Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#fff;border:1px solid #dce4ee;border-top:7px solid ${accent};border-radius:12px">
<tr><td style="padding:28px">
${logoURL ? `<img src="${escape(logoURL)}" alt="${escape(organization)}" width="80" style="display:block;max-width:80px;height:auto;margin-bottom:12px">` : ''}
<p style="font-size:16px;font-weight:bold;margin:0 0 20px">${escape(organization)}</p>
<h1 style="margin:0 0 20px;font-size:29px;line-height:1.2">${escape(title)}</h1>
<div style="padding:16px 18px;background:#f1f4f8;border-left:4px solid ${accent};border-radius:4px">
<p style="margin:0 0 5px;font-size:16px">${escape(date)}</p>
<p style="margin:0;font-size:23px;font-weight:bold">${escape(timeRange)}</p>
<p style="margin:6px 0 0;font-size:13px;color:#526174">${escape(timeZone)}</p></div>
<table width="100%" cellspacing="0" cellpadding="0" style="margin-top:14px;font-size:15px">
${lines.map(([label, value]) => `<tr><th scope="row" align="left" style="padding:10px 12px 10px 0;border-bottom:1px solid #e0e7ef;color:#526174">${escape(label)}</th><td style="padding:10px 0;border-bottom:1px solid #e0e7ef">${escape(value)}</td></tr>`).join('')}
</table>
${confirmed ? `<p style="margin:22px 0 0"><a href="${escape(calendar.href)}" style="display:inline-block;background:#182436;color:#fff;padding:13px 18px;border-radius:7px;text-decoration:none;font-weight:bold">Додати в Google Calendar</a></p>` : ''}
</td></tr></table>
<p style="font-size:12px;color:#526174;margin:16px 0 0">BookTime</p>
</td></tr></table></body></html>`
  return { subject, text, html }
}

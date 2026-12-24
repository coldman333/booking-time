import { utmKeys } from '@/site/analytics/leadSource'

import { booktimeEmailFrame, escapeEmailHTML } from './booktimeEmail'

const labels = {
  uk: { title: 'Нова заявка на демо', intro: 'Заявку надіслано з лендінгу BookTime.', name: 'Ім’я', business: 'Бізнес', phone: 'Телефон', telegram: 'Telegram', message: 'Повідомлення', source: 'Джерело' },
  en: { title: 'New demo request', intro: 'The request was submitted on the BookTime website.', name: 'Name', business: 'Business', phone: 'Phone', telegram: 'Telegram', message: 'Message', source: 'Source' },
}

export function demoRequestEmail(language: 'uk' | 'en', fields: Map<string, unknown>) {
  const copy = labels[language]
  const escape = escapeEmailHTML
  const rows = (['name', 'business', 'phone', 'telegram', 'message'] as const).flatMap((key) => {
    const value = fields.get(key)
    return typeof value === 'string' && value.trim() ? [[copy[key], value.trim()]] : []
  })
  // Visitors control these values through the address, so they stay short and on one line.
  const source = [...utmKeys, 'referrer'].flatMap((key) => {
    const value = fields.get(key)
    return typeof value === 'string' && value.trim() ? [value.replace(/\s+/g, ' ').trim().slice(0, 100)] : []
  }).join(' · ').slice(0, 300)
  if (source) rows.push([copy.source, source])
  const content = `<p style="margin:0 0 14px">${escape(copy.intro)}</p>
<table width="100%" cellspacing="0" cellpadding="0" style="font-size:15px">
${rows.map(([label, value]) => `<tr><th scope="row" align="left" style="padding:10px 12px 10px 0;border-bottom:1px solid #e0e7ef;color:#526174">${escape(label)}</th><td style="padding:10px 0;border-bottom:1px solid #e0e7ef;overflow-wrap:anywhere">${escape(value).replace(/\r?\n/g, '<br>')}</td></tr>`).join('')}
</table>`
  return {
    html: booktimeEmailFrame({ language, title: copy.title, content }),
    text: [copy.title, copy.intro, ...rows.map(([label, value]) => `${label}: ${value}`)].join('\n'),
  }
}

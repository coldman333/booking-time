import type { BookingStatus } from '@/booking/types'
import type { BookingEvent } from '@/notifications/queue'
import type { TenantLanguage } from '@/site/sitePaths'

export function chatLanguage(languageCode?: string | null): TenantLanguage {
  return !languageCode || /^(uk|ru)\b/i.test(languageCode) ? 'uk' : 'en'
}

export const chatMessages = {
  uk: {
    greeting: 'Вітаємо у BookTime! Напишіть своє запитання тут, і вам відповість людина.\n\nІноді ми надсилаємо новини BookTime. Відписатися: /stop',
    solo: 'Вітаємо у BookTime! Ви обрали тариф Solo.\n\nНапишіть, будь ласка, назву вашого салону та які послуги ви надаєте. Вам відповість людина в цьому чаті.\n\nІноді ми надсилаємо новини BookTime. Відписатися: /stop',
    help: 'Напишіть повідомлення, і вам відповість людина.\n\n/stop — не отримувати новини BookTime\n/subscribe — знову отримувати новини\n/bookings_off — вимкнути сповіщення про записи\n/bookings_on — увімкнути сповіщення про записи',
    unavailable: 'Зараз не вдалося передати повідомлення. Напишіть нам, будь ласка, на info@booktime.site.',
    stopped: 'Ви більше не отримуватимете новини BookTime. Писати сюди можна, як і раніше, а сповіщення про записи працюють окремо.\n\nПовернути новини: /subscribe',
    subscribed: 'Ви знову отримуватимете новини BookTime. Відписатися: /stop',
    bookingsOff: 'Сповіщення про записи вимкнено. Увімкнути: /bookings_on',
    bookingsOn: 'Сповіщення про записи увімкнено. Вимкнути: /bookings_off',
    invalidLink: 'Це посилання вже використане або застаріле. Якщо ви щойно підключилися, усе працює. Інакше відкрийте нове посилання на сайті.',
    staffLinked: (tenant: string) => `Готово! Сюди надходитимуть нові, змінені та скасовані записи «${tenant}».\n\nВимкнути: /bookings_off`,
    customerLinked: (tenant: string) => `Готово! Повідомимо про зміни вашого запису в «${tenant}» і нагадаємо про візит.\n\nВимкнути: /bookings_off`,
    unsubscribe: 'Відписатися від новин',
  },
  en: {
    greeting: 'Welcome to BookTime! Write your question here and a person will reply.\n\nWe sometimes send BookTime news. To unsubscribe: /stop',
    solo: 'Welcome to BookTime! You chose the Solo plan.\n\nPlease write the name of your salon and the services you offer. A person will reply in this chat.\n\nWe sometimes send BookTime news. To unsubscribe: /stop',
    help: 'Write a message and a person will reply.\n\n/stop — stop BookTime news\n/subscribe — get news again\n/bookings_off — turn off booking notifications\n/bookings_on — turn on booking notifications',
    unavailable: 'Your message could not be passed on. Please write to info@booktime.site.',
    stopped: 'You will no longer get BookTime news. You can still write here, and booking notifications work separately.\n\nGet news again: /subscribe',
    subscribed: 'You will get BookTime news again. To unsubscribe: /stop',
    bookingsOff: 'Booking notifications are off. Turn on: /bookings_on',
    bookingsOn: 'Booking notifications are on. Turn off: /bookings_off',
    invalidLink: 'This link was already used or has expired. If you have just connected, everything works. Otherwise open a new link on the website.',
    staffLinked: (tenant: string) => `Done! New, changed and cancelled bookings of “${tenant}” will arrive here.\n\nTurn off: /bookings_off`,
    customerLinked: (tenant: string) => `Done! We will tell you about changes to your booking at “${tenant}” and remind you of the visit.\n\nTurn off: /bookings_off`,
    unsubscribe: 'Unsubscribe from news',
  },
}

const titles: Record<TenantLanguage, {
  customer: Record<BookingStatus | 'moved' | 'reminder', string>
  staff: Record<BookingStatus | 'moved' | 'created' | 'createdConfirmed', string>
  service: string; resource: string; customerName: string; phone: string
}> = {
  uk: {
    customer: {
      pending: 'Запис очікує підтвердження', confirmed: 'Ваш запис підтверджено', rejected: 'Ваш запис відхилено',
      cancelled: 'Ваш запис скасовано', expired: 'Час підтвердження запису минув',
      moved: 'Ваш запис змінено', reminder: 'Нагадуємо про ваш запис',
    },
    staff: {
      created: 'Новий запис, очікує підтвердження', createdConfirmed: 'Новий запис',
      pending: 'Запис очікує підтвердження', confirmed: 'Запис підтверджено', rejected: 'Запис відхилено',
      cancelled: 'Запис скасовано', expired: 'Запис не підтверджено вчасно', moved: 'Запис змінено',
    },
    service: 'Послуга', resource: 'Майстер / бокс', customerName: 'Клієнт', phone: 'Телефон',
  },
  en: {
    customer: {
      pending: 'Your booking is awaiting confirmation', confirmed: 'Your booking is confirmed', rejected: 'Your booking was declined',
      cancelled: 'Your booking is cancelled', expired: 'Your booking was not confirmed in time',
      moved: 'Your booking has changed', reminder: 'A reminder of your booking',
    },
    staff: {
      created: 'New booking, awaiting confirmation', createdConfirmed: 'New booking',
      pending: 'Booking awaiting confirmation', confirmed: 'Booking confirmed', rejected: 'Booking declined',
      cancelled: 'Booking cancelled', expired: 'Booking was not confirmed in time', moved: 'Booking changed',
    },
    service: 'Service', resource: 'Specialist / bay', customerName: 'Customer', phone: 'Phone',
  },
}

export function bookingText({ audience, language, event, status, organization, timeZone, start, end, service, resource, customer, phone }: {
  audience: 'staff' | 'customer'
  language: TenantLanguage
  event: BookingEvent
  status: BookingStatus
  organization: string
  timeZone: string
  start: Date
  end: Date
  service?: string | null
  resource?: string | null
  customer?: string | null
  phone?: string | null
}) {
  const copy = titles[language]
  const title = audience === 'staff'
    ? event === 'created' ? copy.staff[status === 'pending' ? 'created' : 'createdConfirmed']
      : copy.staff[event === 'moved' ? 'moved' : status]
    : copy.customer[event === 'moved' || event === 'reminder' ? event : status]
  const locale = language === 'uk' ? 'uk-UA' : 'en-GB'
  const day = new Intl.DateTimeFormat(locale, { timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(start)
  const time = new Intl.DateTimeFormat(locale, { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const lines = [
    `${organization} — ${title}`, '',
    `${day}, ${time.format(start)}–${time.format(end)}`,
    service && `${copy.service}: ${service}`,
    resource && `${copy.resource}: ${resource}`,
  ]
  if (audience === 'staff') lines.push(customer && `${copy.customerName}: ${customer}`, phone && `${copy.phone}: ${phone}`)
  return lines.filter((line) => line != null).join('\n')
}

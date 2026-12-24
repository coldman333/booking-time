import type { TenantLanguage } from '@/site/sitePaths'

export const bookingMessages = {
  uk: {
    loadingResources: 'Завантаження ресурсів…',
    loadingSlots: 'Завантаження часу запису…',
    loadingError: 'Не вдалося завантажити вільний час.',
    slotTaken: 'Цей час уже зайнято. Оберіть інший.',
    noSlots: 'На цей день немає вільного часу.',
    received: 'Запит отримано',
    receivedNote: 'Підтвердження надійде на електронну пошту.',
    telegram: 'Отримувати оновлення в Telegram',
    previousResource: 'Попередній ресурс',
    nextResource: 'Наступний ресурс',
    previousDays: 'Попередні 7 днів',
    nextDays: 'Наступні 7 днів',
    pickDate: 'Обрати дату в календарі',
    reserve: 'Забронювати',
    service: 'Послуга',
    minutes: 'хв',
    noService: 'Без послуги, лише час',
    otherGroup: 'Не знаєте, що обрати?',
    slotCount: 'Скільки часу потрібно?',
    slots: ['1 слот', '2 слоти', '3 слоти'],
    tooShort: 'Сірий час вільний, але його замало для цієї послуги.',
    email: 'Електронна пошта',
    name: 'Імʼя (необовʼязково)',
    phone: 'Телефон',
    submitting: 'Надсилання…',
    submit: 'Відправити',
    bookingError: 'Не вдалося надіслати запит. Спробуйте ще раз.',
  },
  en: {
    loadingResources: 'Loading resources…',
    loadingSlots: 'Loading slots…',
    loadingError: 'Could not load available times.',
    slotTaken: 'This time is already taken. Choose another time.',
    noSlots: 'No slots for this day.',
    received: 'Request received',
    receivedNote: 'You will get a confirmation email.',
    telegram: 'Get updates in Telegram',
    previousResource: 'Previous resource',
    nextResource: 'Next resource',
    previousDays: 'Previous 7 days',
    nextDays: 'Next 7 days',
    pickDate: 'Pick a date in the calendar',
    reserve: 'Book',
    service: 'Service',
    minutes: 'min',
    noService: 'No service, just a time',
    otherGroup: 'Not sure what to choose?',
    slotCount: 'How much time do you need?',
    slots: ['1 slot', '2 slots', '3 slots'],
    tooShort: 'Grey times are free but too short for this service.',
    email: 'Email',
    name: 'Name (optional)',
    phone: 'Phone',
    submitting: 'Submitting…',
    submit: 'Submit',
    bookingError: 'Could not submit your request. Please try again.',
  },
}

export function formatBookingDay(iso: string, language?: TenantLanguage, timeZone?: string) {
  return new Date(iso).toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long', timeZone })
}

export function formatBookingTime(iso: string, language?: TenantLanguage, timeZone?: string) {
  return new Date(iso).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', timeZone })
}

export function formatBookingRange(slot: { start: string; end: string }, language?: TenantLanguage, timeZone?: string) {
  return `${formatBookingTime(slot.start, language, timeZone)}–${formatBookingTime(slot.end, language, timeZone)}`
}

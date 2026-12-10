import type { TenantLanguage } from '@/site/sitePaths'

export const bookingMessages = {
  uk: {
    loadingResources: 'Завантаження ресурсів…',
    loadingSlots: 'Завантаження часу запису…',
    loadingError: 'Не вдалося завантажити вільний час.',
    slotTaken: 'Цей час уже зайнято. Оберіть інший.',
    noSlots: 'На цей день немає вільного часу.',
    received: 'Запит отримано. Підтвердження надійде на електронну пошту.',
    reserve: 'Забронювати',
    service: 'Послуга',
    email: 'Електронна пошта',
    name: 'Імʼя',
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
    received: 'Request received. You will get a confirmation email.',
    reserve: 'Book',
    service: 'Service',
    email: 'Email',
    name: 'Name',
    phone: 'Phone',
    submitting: 'Submitting…',
    submit: 'Submit',
    bookingError: 'Could not submit your request. Please try again.',
  },
}

export function formatBookingTime(iso: string, language?: TenantLanguage, timeZone?: string) {
  return new Date(iso).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit', timeZone })
}

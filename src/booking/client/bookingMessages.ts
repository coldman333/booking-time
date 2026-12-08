import type { TenantLanguage } from '@/site/sitePaths'

export const bookingMessages = {
  uk: {
    loadingResources: 'Завантаження ресурсів…',
    loadingSlots: 'Завантаження часу запису…',
    noSlots: 'На цей день немає вільного часу.',
    received: 'Запит отримано. Підтвердження надійде на електронну пошту.',
    reserve: 'Забронювати',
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
    noSlots: 'No slots for this day.',
    received: 'Request received. You will get a confirmation email.',
    reserve: 'Book',
    email: 'Email',
    name: 'Name',
    phone: 'Phone',
    submitting: 'Submitting…',
    submit: 'Submit',
    bookingError: 'Could not submit your request. Please try again.',
  },
}

export function formatBookingTime(iso: string, language?: TenantLanguage) {
  return new Date(iso).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })
}

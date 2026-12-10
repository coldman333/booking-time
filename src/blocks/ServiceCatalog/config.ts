import type { Block } from 'payload'

export const ServiceCatalog: Block = {
  slug: 'serviceCatalog',
  interfaceName: 'ServiceCatalogBlock',
  labels: {
    singular: { en: 'Service catalog', uk: 'Каталог послуг' },
    plural: { en: 'Service catalogs', uk: 'Каталоги послуг' },
  },
  fields: [
    { name: 'title', type: 'text', label: { en: 'Heading', uk: 'Заголовок' } },
    { name: 'intro', type: 'textarea', label: { en: 'Introduction', uk: 'Вступ' } },
    { name: 'showBooking', type: 'checkbox', defaultValue: true, label: { en: 'Show booking', uk: 'Показувати запис' } },
  ],
}

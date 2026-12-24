import * as migration_20261204_180249_initial_booking_schema from './20261204_180249_initial_booking_schema';
import * as migration_20261207_085815_booking_tenants from './20261207_085815_booking_tenants';
import * as migration_20261207_133540_isolate_document_locks from './20261207_133540_isolate_document_locks';
import * as migration_20261207_142156_tenant_custom_domain from './20261207_142156_tenant_custom_domain';
import * as migration_20261208_081152_shared_site_content from './20261208_081152_shared_site_content';
import * as migration_20261208_164201_bilingual_platform_landing from './20261208_164201_bilingual_platform_landing';
import * as migration_20261208_200236_localize_page_fields from './20261208_200236_localize_page_fields';
import * as migration_20261209_151043_content_card_grids from './20261209_151043_content_card_grids';
import * as migration_20261210_104818_service_catalog from './20261210_104818_service_catalog';
import * as migration_20261210_130159_tenant_page_localization from './20261210_130159_tenant_page_localization';
import * as migration_20261216_104203_page_catalog_items from './20261216_104203_page_catalog_items';
import * as migration_20261216_113421_shared_billing_catalog from './20261216_113421_shared_billing_catalog';
import * as migration_20261217_110631_media_r2 from './20261217_110631_media_r2';
import * as migration_20261223_104712_platform_demos_block from './20261223_104712_platform_demos_block';
import * as migration_20261224_085624_billing_payments from './20261224_085624_billing_payments';
import * as migration_20261224_090645_telegram_bot_reminders from './20261224_090645_telegram_bot_reminders';
import * as migration_20261224_135218_employees from './20261224_135218_employees';
import * as migration_20261224_150339_employee_page from './20261224_150339_employee_page';

export const migrations = [
  {
    up: migration_20261204_180249_initial_booking_schema.up,
    down: migration_20261204_180249_initial_booking_schema.down,
    name: '20261204_180249_initial_booking_schema',
  },
  {
    up: migration_20261207_085815_booking_tenants.up,
    down: migration_20261207_085815_booking_tenants.down,
    name: '20261207_085815_booking_tenants',
  },
  {
    up: migration_20261207_133540_isolate_document_locks.up,
    down: migration_20261207_133540_isolate_document_locks.down,
    name: '20261207_133540_isolate_document_locks',
  },
  {
    up: migration_20261207_142156_tenant_custom_domain.up,
    down: migration_20261207_142156_tenant_custom_domain.down,
    name: '20261207_142156_tenant_custom_domain',
  },
  {
    up: migration_20261208_081152_shared_site_content.up,
    down: migration_20261208_081152_shared_site_content.down,
    name: '20261208_081152_shared_site_content',
  },
  {
    up: migration_20261208_164201_bilingual_platform_landing.up,
    down: migration_20261208_164201_bilingual_platform_landing.down,
    name: '20261208_164201_bilingual_platform_landing',
  },
  {
    up: migration_20261208_200236_localize_page_fields.up,
    down: migration_20261208_200236_localize_page_fields.down,
    name: '20261208_200236_localize_page_fields',
  },
  {
    up: migration_20261209_151043_content_card_grids.up,
    down: migration_20261209_151043_content_card_grids.down,
    name: '20261209_151043_content_card_grids',
  },
  {
    up: migration_20261210_104818_service_catalog.up,
    down: migration_20261210_104818_service_catalog.down,
    name: '20261210_104818_service_catalog',
  },
  {
    up: migration_20261210_130159_tenant_page_localization.up,
    down: migration_20261210_130159_tenant_page_localization.down,
    name: '20261210_130159_tenant_page_localization',
  },
  {
    up: migration_20261216_104203_page_catalog_items.up,
    down: migration_20261216_104203_page_catalog_items.down,
    name: '20261216_104203_page_catalog_items',
  },
  {
    up: migration_20261216_113421_shared_billing_catalog.up,
    down: migration_20261216_113421_shared_billing_catalog.down,
    name: '20261216_113421_shared_billing_catalog',
  },
  {
    up: migration_20261217_110631_media_r2.up,
    down: migration_20261217_110631_media_r2.down,
    name: '20261217_110631_media_r2',
  },
  {
    up: migration_20261223_104712_platform_demos_block.up,
    down: migration_20261223_104712_platform_demos_block.down,
    name: '20261223_104712_platform_demos_block',
  },
  {
    up: migration_20261224_085624_billing_payments.up,
    down: migration_20261224_085624_billing_payments.down,
    name: '20261224_085624_billing_payments',
  },
  {
    up: migration_20261224_090645_telegram_bot_reminders.up,
    down: migration_20261224_090645_telegram_bot_reminders.down,
    name: '20261224_090645_telegram_bot_reminders',
  },
  {
    up: migration_20261224_135218_employees.up,
    down: migration_20261224_135218_employees.down,
    name: '20261224_135218_employees',
  },
  {
    up: migration_20261224_150339_employee_page.up,
    down: migration_20261224_150339_employee_page.down,
    name: '20261224_150339_employee_page'
  },
];

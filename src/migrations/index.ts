import * as migration_20261204_180249_initial_booking_schema from './20261204_180249_initial_booking_schema';
import * as migration_20261207_085815_booking_tenants from './20261207_085815_booking_tenants';
import * as migration_20261207_133540_isolate_document_locks from './20261207_133540_isolate_document_locks';
import * as migration_20261207_142156_tenant_custom_domain from './20261207_142156_tenant_custom_domain';
import * as migration_20261208_081152_shared_site_content from './20261208_081152_shared_site_content';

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
    name: '20261208_081152_shared_site_content'
  },
];

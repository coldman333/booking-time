import * as migration_20261204_180249_initial_booking_schema from './20261204_180249_initial_booking_schema';
import * as migration_20261207_085815_booking_tenants from './20261207_085815_booking_tenants';
import * as migration_20261207_133540_isolate_document_locks from './20261207_133540_isolate_document_locks';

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
    name: '20261207_133540_isolate_document_locks'
  },
];

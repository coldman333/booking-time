import * as migration_20261204_180249_initial_booking_schema from './20261204_180249_initial_booking_schema';

export const migrations = [
  {
    up: migration_20261204_180249_initial_booking_schema.up,
    down: migration_20261204_180249_initial_booking_schema.down,
    name: '20261204_180249_initial_booking_schema'
  },
];

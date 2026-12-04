export const testBaseURL = 'http://127.0.0.1:3100'

export function configureTestEnvironment() {
  const connectionString = process.env.BOOKING_TEST_DATABASE_URL

  if (!connectionString) {
    throw new Error('Set BOOKING_TEST_DATABASE_URL to a dedicated PostgreSQL test database.')
  }

  const database = new URL(connectionString)
  if (!['postgres:', 'postgresql:'].includes(database.protocol) || !database.pathname.endsWith('_test')) {
    throw new Error('BOOKING_TEST_DATABASE_URL must point to a PostgreSQL database ending in _test.')
  }

  process.env.DATABASE_URL = connectionString
  process.env.NEXT_PUBLIC_SERVER_URL = testBaseURL
  process.env.PAYLOAD_SECRET = 'booking-time-test-only-secret'
  delete process.env.PAYLOAD_DROP_DATABASE
}

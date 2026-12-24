import type { PostgresAdapter } from '@payloadcms/db-postgres'
import type { Payload } from 'payload'

/** Vitest runs files in parallel on one database. Files that change shared rows take turns with the same lock name. */
export async function lockTestDatabase(payload: Payload, name: string) {
  const client = await (payload.db as unknown as PostgresAdapter).pool.connect() as unknown as {
    query: (text: string, values: string[]) => Promise<unknown>
    release: (destroy?: boolean) => void
  }
  await client.query('SELECT pg_advisory_lock(hashtext($1))', [name])
  return () => client.release(true)
}

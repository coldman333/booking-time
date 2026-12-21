import config from '@payload-config'
import { getPayload } from 'payload'

export async function GET() {
  try {
    const payload = await getPayload({ config })
    await payload.count({ collection: 'tenants' })
    return new Response('OK')
  } catch {
    return new Response('Unavailable', { status: 503 })
  }
}

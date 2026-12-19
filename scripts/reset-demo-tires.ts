// Gets the tire service demo ready for a presentation: open zones, whole-slot services and an
// empty calendar, so it shows only visits booked during the demo. Run with Node's --import=tsx/esm.
//   check   list what apply would change, without writing
//   apply   delete all visits and customers of this demo and fix its hours, in one transaction
import { readFileSync } from 'node:fs'
import { createLocalReq, getPayload } from 'payload'
import config from '../src/payload.config.js'
import { getRelationshipID } from '../src/access/tenantAccess.js'
import { slotFit } from '../src/booking/utils/slotFit.js'

const slug = 'demo-tire-service'
const slotDuration = 30

async function main() {
  const mode = process.argv[2]
  if (mode !== 'check' && mode !== 'apply') throw new Error('Choose check or apply.')
  const local = ['127.0.0.1', 'localhost'].includes(new URL(process.env.DATABASE_URL ?? '').hostname)
  const staging = process.env.RAILWAY_PROJECT_ID === '27809391-9686-44e4-9629-624ca80d171a' &&
    process.env.RAILWAY_SERVICE_NAME === 'bookingtime'
  if (!local && !staging) throw new Error('Run this locally or in the bookingtime staging service.')

  const saved = JSON.parse(readFileSync(new URL('./fixtures/demo-homes-sync.json', import.meta.url), 'utf8')) as
    Record<string, { services: Record<string, { durationMinutes: number | null }> }>
  const payload = await getPayload({ config })
  const req = await createLocalReq({ context: { disableRevalidate: true } }, payload)
  const transaction = await payload.db.beginTransaction()
  if (!transaction) throw new Error('A database transaction is required.')
  req.transactionID = transaction
  const options = { req, depth: 0, overrideAccess: true } as const
  try {
    const { docs: [tenant] } = await payload.find({ ...options, collection: 'tenants', where: { slug: { equals: slug } }, limit: 1 })
    if (!tenant) throw new Error(`${slug} is missing`)
    const where = { tenant: { equals: tenant.id } }
    const all = { ...options, pagination: false as const }
    const { docs: zones } = await payload.find({
      ...all, collection: 'resources', where: { ...where, active: { equals: true } }, sort: ['name', 'id'],
    })
    if (!zones.length) throw new Error(`${slug} has no active zones`)

    const { docs: schedules } = await payload.find({ ...all, collection: 'schedules', where })
    for (const zone of zones) {
      const existing = schedules.find(({ resource }) => getRelationshipID(resource) === zone.id)
      if (existing?.weeklyHours?.length) {
        if (existing.slotDuration !== slotDuration) throw new Error(`"${zone.name}" has ${existing.slotDuration} min slots; expected ${slotDuration}`)
        console.log(`Zone "${zone.name}": keeps its hours`)
        continue
      }
      console.log(`Zone "${zone.name}": opens daily 09:00-18:00, ${slotDuration} min slots`)
      const data = {
        slotDuration, bufferBetweenSlots: 0,
        weeklyHours: (['1', '2', '3', '4', '5', '6', '7'] as const).map((day) => ({ day, startTime: '09:00', endTime: '18:00' })),
      }
      if (existing) await payload.update({ ...options, collection: 'schedules', id: existing.id, data })
      else await payload.create({ ...options, collection: 'schedules', data: { ...data, tenant: tenant.id, resource: zone.id } })
    }

    const { docs: services } = await payload.find({ ...all, collection: 'services', where, locale: 'uk' })
    for (const service of services) {
      const duration = service.durationMinutes
      if (!duration || (!slotFit(duration, slotDuration)?.idle && !service.bufferMinutes)) continue
      const planned = saved[slug].services[`${service.level}: ${service.name}`]?.durationMinutes
      const next = planned && !slotFit(planned, slotDuration)?.idle ? planned : Math.ceil(duration / slotDuration) * slotDuration
      console.log(`Service "${service.name}": ${duration} -> ${next} min`)
      await payload.update({ ...options, collection: 'services', id: service.id, locale: 'uk', data: { durationMinutes: next, bufferMinutes: 0 } })
    }

    const { docs: oldBookings } = await payload.find({ ...all, collection: 'bookings', where })
    const { docs: oldCustomers } = await payload.find({ ...all, collection: 'customers', where })
    const upcoming = oldBookings.filter(({ startTime }) => Date.parse(startTime) > Date.now()).length
    console.log(`Removes ${oldBookings.length} visits (${upcoming} upcoming) and ${oldCustomers.length} customers`)
    for (const collection of ['bookings', 'customers'] as const) {
      const { errors } = await payload.delete({ ...options, collection, where })
      if (errors.length) throw new Error(`Could not clear ${collection}: ${errors[0].message}`)
    }

    if (mode === 'apply') await payload.db.commitTransaction(transaction)
    else await payload.db.rollbackTransaction(transaction)
    console.log(mode === 'apply' ? 'Applied' : 'Nothing was changed')
  } catch (error) {
    await payload.db.rollbackTransaction(transaction)
    throw error
  } finally {
    await payload.destroy()
  }
}

main().then(() => process.exit(0)).catch((error) => {
  console.error(error)
  process.exit(1)
})

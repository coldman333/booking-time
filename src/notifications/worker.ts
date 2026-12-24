import config from '@payload-config'
import { getPayload } from 'payload'

import { expirePendingBookings } from '@/booking/jobs/expirePendingBookings'
import { getTelegramBot } from '@/telegram/config'
import { cleanNotifications, sendNotifications } from './deliver'
import type { NotificationChannel } from './queue'
import { queueReminders } from './reminders'

const pollInterval = 3_000
const minute = 60_000
/** Small, because every expired booking may send an email before the next one. */
const expiryBatch = 10
const state = globalThis as { bookingNotificationWorker?: boolean }

/** A local server uses real email keys, so reminder emails leave only from a production build. */
function activeChannels(): NotificationChannel[] {
  const email = process.env.NODE_ENV === 'production' && process.env.BREVO_API_KEY?.trim() && process.env.EMAIL_FROM_ADDRESS?.trim()
  return [...(getTelegramBot() ? ['telegram' as const] : []), ...(email ? ['email' as const] : [])]
}

/** Runs beside the web server. The queue is in the database, so a restart loses nothing. */
export function startNotificationWorker() {
  const channels = activeChannels()
  // Expiring a booking emails its customer, so like reminder emails it happens only in a production build.
  const expires = process.env.NODE_ENV === 'production'
  if ((!channels.length && !expires) || state.bookingNotificationWorker) return
  state.bookingNotificationWorker = true
  let reminders = 0
  let cleaning = 0
  let expiry = 0
  const tick = async () => {
    let wait = pollInterval
    try {
      const payload = await getPayload({ config })
      const now = Date.now()
      if (channels.length) {
        try {
          if (now - reminders >= minute) {
            await queueReminders(payload, channels)
            reminders = now
          }
          await sendNotifications(payload, channels)
          if (now - cleaning >= 60 * minute) {
            await cleanNotifications(payload)
            cleaning = now
          }
        } catch (err) {
          payload.logger.error({ err }, 'The notification worker failed')
          wait = minute
        }
      }
      if (expires && now - expiry >= 5 * minute) {
        expiry = now
        try {
          // After a full batch the rest follows on the next pass, once waiting messages are out.
          if (await expirePendingBookings(payload, expiryBatch) >= expiryBatch) expiry = 0
        } catch (err) {
          payload.logger.error({ err }, 'Could not expire unconfirmed bookings')
        }
      }
    } catch {
      wait = minute
    }
    setTimeout(tick, wait).unref()
  }
  setTimeout(tick, pollInterval).unref()
}

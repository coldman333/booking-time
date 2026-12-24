import type { Booking } from '@/payload-types'

/** A booking that expired only after its visit time. The team hears about it, the customer does not. */
export const isMissedVisit = ({ status, startTime }: Pick<Booking, 'status' | 'startTime'>) =>
  status === 'expired' && Date.parse(startTime) <= Date.now()

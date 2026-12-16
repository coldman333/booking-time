import { notFound } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'

import { FreeSlotsView as FreeSlots } from './FreeSlots'

export function FreeSlotsView({ initPageResult }: AdminViewServerProps) {
  // Payload leaves custom admin views responsible for checking access.
  if (!initPageResult.permissions.canAccessAdmin) notFound()
  return <FreeSlots />
}

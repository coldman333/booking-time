'use client'
import { Link } from '@payloadcms/ui'
import { Calendar, Settings as Gear } from 'lucide-react'

export const GearNavLink = () => {
  return (
    <div style={{ padding: '8px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <Link href="/admin/collections/booking-settings" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Gear size={16} /> Booking Settings
      </Link>
      <Link href="/admin/free-slots" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Calendar size={16} /> Free Slots
      </Link>
    </div>
  )
}

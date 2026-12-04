'use client'
import type { FC } from 'react'

const COLORS: Record<string, string> = {
  pending: '#facc15',
  confirmed: '#22c55e',
  rejected: '#ef4444',
  cancelled: '#9ca3af',
  expired: '#6b7280',
}

export const StatusCell: FC<{ cellData?: string }> = ({ cellData }) => {
  if (!cellData) return null
  return (
    <span
      style={{
        backgroundColor: COLORS[cellData] ?? '#9ca3af',
        color: '#fff',
        padding: '2px 8px',
        borderRadius: 4,
        fontSize: 12,
        textTransform: 'capitalize',
      }}
    >
      {cellData}
    </span>
  )
}

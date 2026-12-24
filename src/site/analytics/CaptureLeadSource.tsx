'use client'

import { useEffect } from 'react'

import { captureLeadSource } from './leadSource'

export function CaptureLeadSource() {
  useEffect(captureLeadSource, [])
  return null
}

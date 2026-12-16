'use client'

import { useRowLabel, useTranslation } from '@payloadcms/ui'

export function GroupLabel() {
  const { data, rowNumber } = useRowLabel<{ name?: string }>()
  const { i18n } = useTranslation()
  return data.name || `${i18n.language === 'uk' ? 'Група' : 'Group'} ${(rowNumber ?? 0) + 1}`
}

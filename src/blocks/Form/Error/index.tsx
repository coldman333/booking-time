'use client'

import type { TenantLanguage } from '@/site/sitePaths'
import { useFormContext } from 'react-hook-form'

export const Error = ({ name, language }: { name: string; language?: TenantLanguage }) => {
  const {
    formState: { errors },
  } = useFormContext()
  return (
    <div className="mt-2 text-red-500 text-sm">
      {(errors[name]?.message as string) || (language === 'uk' ? 'Заповніть це поле' : 'This field is required')}
    </div>
  )
}

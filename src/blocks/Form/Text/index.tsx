import type { TextField } from '@payloadcms/plugin-form-builder/types'
import type { FieldErrorsImpl, FieldValues, UseFormRegister } from 'react-hook-form'

import { Input } from '@/components/ui/input'
import type { TenantLanguage } from '@/site/sitePaths'
import { Label } from '@/components/ui/label'
import React from 'react'

import { Error } from '../Error'
import { Width } from '../Width'

export const Text: React.FC<
  TextField & {
    errors: Partial<FieldErrorsImpl>
    language?: TenantLanguage
    placeholder?: string
    inputType?: 'text' | 'tel'
    register: UseFormRegister<FieldValues>
  }
> = ({ name, defaultValue, errors, label, language, placeholder, inputType = 'text', register, required, width }) => {
  return (
    <Width width={width}>
      <Label htmlFor={name}>
        {label}

        {required && (
          <span className="required">
            * <span className="sr-only">{language === 'uk' ? '(обов’язкове)' : '(required)'}</span>
          </span>
        )}
      </Label>
      <Input defaultValue={defaultValue} id={name} type={inputType} placeholder={placeholder} {...register(name, { required })} />
      {errors[name] && <Error name={name} language={language} />}
    </Width>
  )
}

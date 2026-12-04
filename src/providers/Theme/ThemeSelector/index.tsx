'use client'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import React, { useState, useSyncExternalStore } from 'react'

import type { Theme } from './types'

import { useTheme } from '..'
import { themeLocalStorageKey } from './types'

const readPreference = () => window.localStorage.getItem(themeLocalStorageKey) ?? 'auto'
const readServerPreference = () => ''
const subscribeToPreference = (onChange: () => void) => {
  window.addEventListener('storage', onChange)
  return () => window.removeEventListener('storage', onChange)
}

export const ThemeSelector: React.FC = () => {
  const { setTheme } = useTheme()
  const storedPreference = useSyncExternalStore(
    subscribeToPreference,
    readPreference,
    readServerPreference,
  )
  const [value, setValue] = useState<Theme | 'auto'>()

  const onThemeChange = (themeToSet: Theme | 'auto') => {
    setTheme(themeToSet === 'auto' ? null : themeToSet)
    setValue(themeToSet)
  }

  return (
    <Select onValueChange={onThemeChange} value={value ?? storedPreference}>
      <SelectTrigger
        aria-label="Select a theme"
        className="w-auto bg-transparent gap-2 pl-0 md:pl-3 border-none"
      >
        <SelectValue placeholder="Theme" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="auto">Auto</SelectItem>
        <SelectItem value="light">Light</SelectItem>
        <SelectItem value="dark">Dark</SelectItem>
      </SelectContent>
    </Select>
  )
}

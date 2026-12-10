import React, { useState } from 'react';
import type { TenantLanguage } from '@/site/sitePaths'

import { civilDate } from '../utils/civilTime'

interface DatePickerSelectorProps {
  date: string;
  language?: TenantLanguage
  timeZone?: string
  onPickDate: (d: string) => void;
}

export const DatePickerSelector: React.FC<DatePickerSelectorProps> = ({ date, language = 'uk', timeZone = 'UTC', onPickDate }) => {
  const [showCalendar, setShowCalendar] = useState(false);

  const formatDate = (isoString: string) => {
    const dateObj = new Date(isoString);
    return dateObj.toLocaleDateString(language, { day: 'numeric', month: 'long', timeZone: 'UTC' })
  };

  const today = civilDate(new Date(), timeZone);

  const handlePrevDay = () => {
    const d = new Date(date);
    d.setUTCDate(d.getUTCDate() - 1);
    if (d.toISOString().slice(0, 10) >= today) {
      onPickDate(d.toISOString().slice(0, 10));
    }
  };

  const handleNextDay = () => {
    const d = new Date(date);
    d.setUTCDate(d.getUTCDate() + 1);
    onPickDate(d.toISOString().slice(0, 10));
  };

  return (
    <div className="flex items-center gap-3 flex-wrap">
      <button
        type="button"
        onClick={handlePrevDay}
        disabled={date === today}
        className="p-2 w-10  text-gray-600 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
      >
        &lt;
      </button>
      <span className="text-lg font-medium text-gray-800">{formatDate(date)}</span>
      <button
        type="button"
        onClick={handleNextDay}
        className="p-2 w-10 hover:bg-gray-50 hover:cursor-pointer text-gray-600 transition-colors"
      >
        &gt;
      </button>
      <div className={''}>
        <button
          type="button"
          onClick={() => setShowCalendar(!showCalendar)}
          className="p-2 10 hover:bg-gray-50 hover:cursor-pointer  text-gray-600 transition-colors"
        >
          📅
        </button>
        {showCalendar && (
          <input
            type="date"
            min={today}
            value={date}
            onChange={(e) => {
              if (e.target.value) onPickDate(e.target.value)
              setShowCalendar(false)
            }}
            className="px-2 py-1 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none"
          />
        )}
      </div>
    </div>
  )
};

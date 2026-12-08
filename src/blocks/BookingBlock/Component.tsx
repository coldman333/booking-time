import clsx from 'clsx'
import React, { Suspense } from 'react'
import { BookingWidget } from '@/booking/client'
import {  BookingBlock as BookingBlockProps } from '@/payload-types'
import RichText from '@/components/RichText'
import type { TenantLanguage } from '@/site/sitePaths'

export const BookingBlock: React.FC<BookingBlockProps & { language?: TenantLanguage }> = (props) => {
  const { title, richText, language } = props

  return (
    <div className={clsx('container py-16 md:py-16')}>
      <div className={'grid grid-cols-1 md:grid-cols-2 gap-12 lg:gap-16 '}>
        <div className="mb-8 md:mb-0 lg:border-r lg:border-border lg:pr-16">
          {!language && (
            <h3 className="mb-4 text-slate-500 font-medium"> -- Для бізнесів, що працюють за записами</h3>
          )}
          <h2 className={'text-[28px] md:text-[36px] font-bold mb-8 text-slate-900 leading-tight'}>{title}</h2>
          <div className="mb-8 text-slate-600">
            {richText && <RichText data={richText} enableGutter={false} />}
          </div>
        </div>
        <div className="w-full max-w-2xl mx-auto lg:mx-0">
          <Suspense fallback={<p>{language === 'uk' ? 'Завантаження…' : 'Loading...'}</p>}>
            <BookingWidget apiBase="/api" language={language} />
          </Suspense>
        </div>
      </div>
    </div>
  )
}

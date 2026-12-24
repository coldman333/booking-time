'use client'
import type { FormFieldBlock, Form as FormType } from '@payloadcms/plugin-form-builder/types'

import { useRouter } from 'next/navigation'
import React, { useCallback, useState } from 'react'
import { useForm, FormProvider } from 'react-hook-form'
import RichText from '@/components/RichText'
import { Button } from '@/components/ui/button'
import type { DefaultTypedEditorState } from '@payloadcms/richtext-lexical'

import { fields } from './fields'
import { getLeadCopy, LeadIntro } from './leadPresentation'
import type { TenantLanguage } from '@/site/sitePaths'
import { getLeadSource } from '@/site/analytics/leadSource'
import { trackEvent } from '@/site/analytics/trackEvent'
import { getClientSideURL } from '@/utilities/getURL'

export type FormBlockType = {
  blockName?: string
  blockType?: 'formBlock'
  enableIntro: boolean
  form: FormType
  introContent?: DefaultTypedEditorState
  language?: TenantLanguage
  bookingLead?: boolean
}

export const FormBlock: React.FC<
  {
    id?: string
  } & FormBlockType
> = (props) => {
  const {
    enableIntro,
    form: formFromProps,
    form: { id: formID, confirmationMessage, confirmationType, redirect, submitButtonLabel } = {},
    introContent,
    language,
    bookingLead,
  } = props
  const lead = bookingLead ? getLeadCopy(language) : undefined

  const formMethods = useForm({
    defaultValues: formFromProps.fields,
  })
  const {
    control,
    formState: { errors },
    handleSubmit,
    register,
  } = formMethods

  const [isLoading, setIsLoading] = useState(false)
  const [hasSubmitted, setHasSubmitted] = useState<boolean>()
  const [error, setError] = useState<{ message: string; status?: string } | undefined>()
  const router = useRouter()

  const onSubmit = useCallback(
    (data: FormFieldBlock[]) => {
      let loadingTimerID: ReturnType<typeof setTimeout>
      const submitForm = async () => {
        setError(undefined)

        const dataToSend = Object.entries(data).map(([name, value]) => ({
          field: name,
          value,
        }))
        if (bookingLead) {
          const known = new Set(dataToSend.map(({ field }) => field))
          dataToSend.push(...getLeadSource().filter(({ field }) => !known.has(field)) as unknown as typeof dataToSend)
        }

        // delay loading indicator by 1s
        loadingTimerID = setTimeout(() => {
          setIsLoading(true)
        }, 1000)

        try {
          const req = await fetch(`${getClientSideURL()}/api/form-submissions`, {
            body: JSON.stringify({
              form: formID,
              submissionData: dataToSend,
            }),
            headers: {
              'Content-Type': 'application/json',
            },
            method: 'POST',
          })

          const res = await req.json()

          clearTimeout(loadingTimerID)

          if (req.status >= 400) {
            setIsLoading(false)

            setError({
              message: res.errors?.[0]?.message || 'Internal Server Error',
              status: res.status,
            })

            return
          }

          setIsLoading(false)
          setHasSubmitted(true)
          if (bookingLead) trackEvent('lead_submitted', { form: String(formID) })

          if (confirmationType === 'redirect' && redirect) {
            const { url } = redirect

            const redirectUrl = url

            if (redirectUrl) router.push(redirectUrl)
          }
        } catch (err) {
          console.warn(err)
          setIsLoading(false)
          setError({
            message: 'Something went wrong.',
          })
        }
      }

      void submitForm()
    },
    [router, formID, redirect, confirmationType, bookingLead],
  )

  return (
    <div className="container lg:max-w-[48rem]" data-form-layout data-booking-lead={lead ? '' : undefined}>
      {enableIntro && introContent && !hasSubmitted && (
        lead ? <LeadIntro content={introContent} copy={lead} />
          : <RichText className="mb-8 lg:mb-12" data={introContent} enableGutter={false} data-form-intro />
      )}
      <div className="p-4 lg:p-6 border border-border rounded-[0.8rem]" data-form-fields>
        <FormProvider {...formMethods}>
          {!isLoading && hasSubmitted && confirmationType === 'message' && (
            <RichText data={confirmationMessage} />
          )}
          {isLoading && !hasSubmitted && <p>{language === 'uk' ? 'Зачекайте, заявка надсилається…' : 'Loading, please wait...'}</p>}
          {error && <div role="alert">{language === 'uk' ? 'Не вдалося надіслати заявку. Спробуйте ще раз.' : error.message}</div>}
          {!hasSubmitted && (
            <form id={formID} onSubmit={handleSubmit(onSubmit)}>
              <div className="mb-4 last:mb-0" data-form-controls>
                {formFromProps &&
                  formFromProps.fields &&
                  formFromProps.fields?.map((field, index) => {
                    const name = 'name' in field ? field.name : undefined
                    const placeholder = name && lead && Object.hasOwn(lead.placeholders, name)
                      ? lead.placeholders[name as keyof typeof lead.placeholders]
                      : undefined
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const Field: React.FC<any> = fields?.[field.blockType as keyof typeof fields]
                    if (Field) {
                      return (
                        <div className="mb-6 last:mb-0" key={index} data-form-control={field.blockType}>
                          <Field
                            form={formFromProps}
                            language={language}
                            {...field}
                            placeholder={placeholder}
                            inputType={lead && name === 'phone' ? 'tel' : undefined}
                            {...formMethods}
                            control={control}
                            errors={errors}
                            register={register}
                          />
                        </div>
                      )
                    }
                    return null
                  })}
              </div>

              <Button form={formID} type="submit" variant="default">
                {submitButtonLabel} {lead && <span aria-hidden="true">→</span>}
              </Button>
              {lead && <p data-lead-note>{lead.note}</p>}
            </form>
          )}
        </FormProvider>
      </div>
    </div>
  )
}

import { superAdminOnly } from '@/access/tenantAccess'
import { formBuilderPlugin } from '@payloadcms/plugin-form-builder'
import { nestedDocsPlugin } from '@payloadcms/plugin-nested-docs'
import { redirectsPlugin } from '@payloadcms/plugin-redirects'
import { seoPlugin } from '@payloadcms/plugin-seo'
import { searchPlugin } from '@payloadcms/plugin-search'
import type { Field, Plugin } from 'payload'
import { revalidateRedirects } from '@/hooks/revalidateRedirects'
import { GenerateTitle, GenerateURL } from '@payloadcms/plugin-seo/types'
import { FixedToolbarFeature, HeadingFeature, lexicalEditor } from '@payloadcms/richtext-lexical'
import { searchFields } from '@/search/fieldOverrides'
import { beforeSyncWithSearch } from '@/search/beforeSync'

import { Page, Post } from '@/payload-types'
import { getServerSideURL } from '@/utilities/getURL'
import { demoRequestEmail } from '@/email/demoRequestEmail'

const generateTitle: GenerateTitle<Post | Page> = ({ doc }) => {
  return doc?.title ? `${doc.title} | Payload Website Template` : 'Payload Website Template'
}

const generateURL: GenerateURL<Post | Page> = ({ doc }) => {
  const url = getServerSideURL()

  return doc?.slug ? `${url}/${doc.slug}` : url
}

const platformContentWrite = { create: superAdminOnly, update: superAdminOnly, delete: superAdminOnly }

// Each demo form already has its own document and submission history.
function keepFormFieldsUnlocalized(fields: Field[]): Field[] {
  return fields.map((field) => {
    if (field.type === 'blocks') {
      return { ...field, blocks: field.blocks.map((block) => ({
        ...block, fields: keepFormFieldsUnlocalized(block.fields),
      })) }
    }
    if ('fields' in field) {
      return { ...field, fields: keepFormFieldsUnlocalized(field.fields) }
    }
    return 'localized' in field ? { ...field, localized: false } : field
  })
}

export const plugins: Plugin[] = [
  redirectsPlugin({
    collections: ['pages', 'posts'],
    overrides: {
      access: platformContentWrite,
      // @ts-expect-error - This is a valid override, mapped fields don't resolve to the same type
      fields: ({ defaultFields }) => {
        return defaultFields.map((field) => {
          if ('name' in field && field.name === 'from') {
            return {
              ...field,
              admin: {
                description: 'You will need to rebuild the website when changing this field.',
              },
            }
          }
          return field
        })
      },
      hooks: {
        afterChange: [revalidateRedirects],
      },
    },
  }),
  nestedDocsPlugin({
    collections: ['categories'],
    generateURL: (docs) => docs.reduce((url, doc) => `${url}/${doc.slug}`, ''),
  }),
  seoPlugin({
    generateTitle,
    generateURL,
  }),
  formBuilderPlugin({
    beforeEmail: async (emails, { data, req }) => {
      if (!data?.form || !Array.isArray(data.submissionData)) return emails
      const form = await req.payload.findByID({
        collection: 'forms', id: data.form, depth: 0, req,
      })
      const language = form.title === 'BookTime demo request (UK)' ? 'uk'
        : form.title === 'BookTime demo request (EN)' ? 'en' : undefined
      if (!language) return emails
      const fields = new Map<string, unknown>(
        data.submissionData.map(({ field, value }: { field: string; value: unknown }) => [field, value]),
      )
      const content = demoRequestEmail(language, fields)
      return emails.map((email) => ({ ...email, ...content }))
    },
    fields: {
      payment: false,
    },
    formSubmissionOverrides: {
      access: { read: superAdminOnly, delete: superAdminOnly },
    },
    formOverrides: {
      access: platformContentWrite,
      fields: ({ defaultFields }) => {
        return keepFormFieldsUnlocalized(defaultFields).map((field) => {
          if ('name' in field && field.name === 'confirmationMessage') {
            return {
              ...field,
              editor: lexicalEditor({
                features: ({ rootFeatures }) => {
                  return [
                    ...rootFeatures,
                    FixedToolbarFeature(),
                    HeadingFeature({ enabledHeadingSizes: ['h1', 'h2', 'h3', 'h4'] }),
                  ]
                },
              }),
            }
          }
          return field
        })
      },
    },
  }),
  searchPlugin({
    collections: ['posts'],
    localize: false,
    beforeSync: beforeSyncWithSearch,
    searchOverrides: {
      access: { update: superAdminOnly, delete: superAdminOnly },
      fields: ({ defaultFields }) => {
        return [...defaultFields, ...searchFields]
      },
    },
  }),
]

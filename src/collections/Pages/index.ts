import { APIError, type CollectionBeforeChangeHook, type CollectionConfig, type PayloadRequest } from 'payload'

import { getActiveTenantIDs, getRelationshipID, isSuperAdmin, tenantAccess, tenantCreate } from '@/access/tenantAccess'
import { generateTenantPreviewPath } from '@/site/tenantPreview'
import { resolvePublicTenant } from '@/site/resolvePublicTenant'
import { defaultTenantLanguage, isReservedSiteSegment, isTenantLanguage, tenantLanguages } from '@/site/sitePaths'
import { getTenantPreviewPageID, keepSiteOwner, readSiteContent, siteTenantField } from '@/access/siteAccess'
import { siteContentReferences } from './hooks/siteContentReferences'
import { validateCatalogBlocks } from './hooks/validateCatalogBlocks'
import { Archive } from '../../blocks/ArchiveBlock/config'
import { CallToAction } from '../../blocks/CallToAction/config'
import { Content } from '../../blocks/Content/config'
import { FormBlock } from '../../blocks/Form/config'
import { MediaBlock } from '../../blocks/MediaBlock/config'
import { FAQ } from '@/blocks/FAQ/config'
import { Demos } from '@/blocks/Demos/config'
import { Pricing, legacyPublicOffer } from '@/blocks/Pricing/config'
import { ServiceCatalog } from '@/blocks/ServiceCatalog/config'
import { BookingBlock } from '@/blocks/BookingBlock/config'
import { hero } from '@/heros/config'
import { slugField } from 'payload'
import { populatePublishedAt } from '../../hooks/populatePublishedAt'
import { generatePreviewPath } from '../../utilities/generatePreviewPath'
import { revalidateDelete, revalidatePage } from './hooks/revalidatePage'

import {
  MetaDescriptionField,
  MetaImageField,
  MetaTitleField,
  OverviewField,
  PreviewField,
} from '@payloadcms/plugin-seo/fields'


function isTenantPageSlug(value: unknown): boolean {
  return typeof value === 'string' && value.length <= 63 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) &&
    !isReservedSiteSegment(value) && !isTenantLanguage(value)
}

const validateSiteFields: CollectionBeforeChangeHook = async ({ data, operation, originalDoc, req }) => {
  const tenant = getRelationshipID(data.tenant ?? originalDoc?.tenant)
  const slug = data.slug ?? originalDoc?.slug ?? 'home'
  if (!tenant) return data
  if (!isTenantPageSlug(slug)) {
    throw new APIError('Choose an available page slug.', 400)
  }
  if (operation === 'update' && slug !== originalDoc?.slug) {
    throw new APIError('The page slug cannot be changed after creation.', 400)
  }
  data.slug = slug

  const localized = req.locale === 'all'
    ? tenantLanguages.map((locale) => ({ hero: data.hero?.[locale], layout: data.layout?.[locale], meta: data.meta?.[locale] }))
    : [data]
  const blocks = localized.flatMap(({ layout }) => Array.isArray(layout) ? layout : [])
  if (blocks.some(({ blockType }) => blockType === 'archive' || blockType === 'formBlock')) {
    throw new APIError('Use organization site blocks on this page.', 400)
  }
  await validateCatalogBlocks(req, tenant, blocks)

  const media = [
    data.brand?.logo,
    ...localized.flatMap(({ hero, layout, meta }) => [hero?.media, meta?.image, ...siteContentReferences([hero, layout])]),
    ...blocks.filter((block) => block?.blockType === 'mediaBlock').map((block) => block.media),
  ]
  const ids = [...new Set(media.filter((value) => value != null).map((value) => {
    const id = getRelationshipID(typeof value === 'string' && /^[0-9]+$/.test(value) ? Number(value) : value)
    if (!id) throw new APIError('Choose valid organization media.', 400)
    return id
  }))]
  if (ids.length) {
    const { totalDocs } = await req.payload.count({
      collection: 'media',
      where: { id: { in: ids }, tenant: { equals: tenant } },
      overrideAccess: true,
      req,
    })
    if (totalDocs !== ids.length) {
      throw new APIError('Page media must belong to the same organization.', 400)
    }
  }

  return data
}

async function previewPage(doc: Record<string, unknown>, req: PayloadRequest, locale: string | undefined): Promise<string | null> {
  const pageId = getRelationshipID(doc.id)
  const tenantId = getRelationshipID(doc.tenant)
  const language = locale ?? req.locale ?? defaultTenantLanguage
  if (!pageId || !tenantId || !isTenantLanguage(language) ||
    typeof doc.slug !== 'string' || !isTenantPageSlug(doc.slug)) return null

  const page = await req.payload.findByID({
    collection: 'pages',
    id: pageId,
    locale: language,
    fallbackLocale: false,
    draft: true,
    overrideAccess: false,
    disableErrors: true,
    depth: 0,
    select: { tenant: true, slug: true },
    req,
  })
  if (!page || getRelationshipID(page.tenant) !== tenantId ||
    page.slug !== doc.slug) return null

  const organization = await req.payload.findByID({
    collection: 'tenants',
    id: tenantId,
    overrideAccess: false,
    disableErrors: true,
    depth: 0,
    req,
  })
  return organization?.status === 'active' ? generateTenantPreviewPath({
    organization,
    pageId,
    language,
    slug: doc.slug,
    secret: req.payload.secret,
  }) : null
}

const pageBlocks = [CallToAction, Content, MediaBlock, Archive, FormBlock, BookingBlock, Demos, FAQ, Pricing, ServiceCatalog]
const platformBlocks: string[] = [Demos.slug, Pricing.slug]

const managePages = tenantAccess('tenant-admin')

export const Pages: CollectionConfig<'pages'> = {
  slug: 'pages',
  lockDocuments: false,
  indexes: [{ fields: ['tenant', 'slug'], unique: true }],
  access: {
    create: tenantCreate('tenant-admin'),
    delete: managePages,
    read: readSiteContent(true),
    readVersions: async ({ req }) => {
      if (isSuperAdmin(req.user)) return true
      const ids = await getActiveTenantIDs(req, 'tenant-admin')
      return ids.length ? { 'version.tenant': { in: ids } } : false
    },
    update: managePages,
  },
  // This config controls what's populated by default when a page is referenced
  // https://payloadcms.com/docs/queries/select#defaultpopulate-collection-config-property
  // Type safe if the collection slug generic is passed to `CollectionConfig` - `CollectionConfig<'pages'>
  defaultPopulate: {
    title: true,
    slug: true,
  },
  admin: {
    defaultColumns: ['title', 'slug', 'updatedAt'],
    livePreview: {
      url: ({ data, locale, req }) => data?.tenant ? previewPage(data, req, locale?.code) :
        generatePreviewPath({
          slug: data?.slug,
          collection: 'pages',
          req,
        }),
    },
    preview: (data, { locale, req }) => data?.tenant ? previewPage(data, req, locale) :
      generatePreviewPath({
        slug: data?.slug as string,
        collection: 'pages',
        req,
      }),
    useAsTitle: 'title',
  },
  fields: [
    siteTenantField,
    {
      name: 'title',
      type: 'text',
      localized: true,
      required: true,
    },
    {
      type: 'tabs',
      tabs: [
        {
          fields: [{ ...hero, localized: true }],
          label: 'Hero',
        },
        {
          fields: [
            {
              name: 'layout',
              type: 'blocks',
              localized: true,
              blocks: pageBlocks,
              filterOptions: ({ data }) => pageBlocks
                .filter(({ slug }) => !platformBlocks.includes(slug) || !getRelationshipID(data.tenant))
                .map(({ slug }) => slug),
              required: true,
              admin: {
                initCollapsed: true,
              },
            },
          ],
          label: 'Content',
        },
        {
          name: 'brand',
          label: 'Brand',
          fields: [
            { name: 'name', type: 'text' },
            { name: 'logo', type: 'upload', relationTo: 'media' },
            {
              name: 'primaryColor',
              type: 'text',
              validate: (value: unknown) =>
                !value || (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)) || 'Use a hex color such as #345678.',
            },
          ],
        },
        {
          name: 'contact',
          label: 'Contact',
          fields: [
            { name: 'email', type: 'email' },
            { name: 'phone', type: 'text' },
            { name: 'address', type: 'textarea' },
          ],
        },
        {
          name: 'meta',
          localized: true,
          label: 'SEO',
          fields: [
            OverviewField({
              titlePath: 'meta.title',
              descriptionPath: 'meta.description',
              imagePath: 'meta.image',
            }),
            MetaTitleField({
              hasGenerateFn: true,
            }),
            MetaImageField({
              relationTo: 'media',
            }),

            MetaDescriptionField({}),
            PreviewField({
              // if the `generateUrl` function is configured
              hasGenerateFn: true,

              // field paths to match the target field for data
              titlePath: 'meta.title',
              descriptionPath: 'meta.description',
            }),
          ],
        },
      ],
    },
    {
      name: 'publishedAt',
      type: 'date',
      admin: {
        position: 'sidebar',
      },
    },
    legacyPublicOffer,
    slugField({ disableUnique: true }),
  ],
  hooks: {
    afterRead: [({ doc }) => {
      // Payload can rebuild empty nested groups while resolving defaults.
      delete doc.publicOffer
      return doc
    }],
    afterChange: [revalidatePage],
    beforeOperation: [async ({ args, operation, req }) => {
      if (operation !== 'read' || args.overrideAccess || !args.draft || getTenantPreviewPageID(req) !== undefined) return
      const canReadEditorDraft = req.user && !(await resolvePublicTenant(req)) &&
        (isSuperAdmin(req.user) || (await getActiveTenantIDs(req, 'tenant-admin')).length > 0)
      if (!canReadEditorDraft) args.draft = false
    }],
    beforeChange: [keepSiteOwner, validateSiteFields, populatePublishedAt],
    afterDelete: [revalidateDelete],
  },
  versions: {
    drafts: {
      localizeStatus: true,
      autosave: {
        interval: 100, // We set this interval for optimal live preview
      },
      schedulePublish: true,
    },
    maxPerDoc: 50,
  },
}

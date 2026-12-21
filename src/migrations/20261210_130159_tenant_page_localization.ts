import { type MigrateUpArgs, sql } from '@payloadcms/db-postgres'
import { isDeepStrictEqual } from 'node:util'

const locales = ['uk', 'en'] as const
type Locale = (typeof locales)[number]
type Status = 'draft' | 'published'

type LegacyPage = {
  id: number
  tenant_id: number
  slug: string
  language: Locale
  _status: Status | null
}

const localizedFields = ['title', 'hero', 'layout', 'meta'] as const
const sharedFields = ['brand', 'contact', 'publicOffer'] as const
type LocalizedPage = { id: number } &
  Partial<Record<(typeof localizedFields)[number], Partial<Record<Locale, unknown>>>> &
  Partial<Record<(typeof sharedFields)[number], unknown>> & {
    createdAt: string
    updatedAt: string
    publishedAt?: string
  }

async function repointPageReferences(db: MigrateUpArgs['db'], replacements: { old: number; current: number }[]) {
  if (!replacements.length) return

  await db.execute(sql`
    CREATE TEMP TABLE migrated_page_ids (old_id integer PRIMARY KEY, new_id integer NOT NULL) ON COMMIT DROP;
  `)
  for (const { old, current } of replacements) {
    await db.execute(sql`INSERT INTO migrated_page_ids VALUES (${old}, ${current})`)
  }
  for (const table of ['pages_rels', '_pages_v_rels', 'redirects_rels', 'header_rels', 'footer_rels']) {
    await db.execute(sql`
      UPDATE ${sql.identifier(table)} AS rel SET pages_id = mapping.new_id
      FROM migrated_page_ids AS mapping WHERE rel.pages_id = mapping.old_id
    `)
  }

  // Lexical internal links are embedded in JSON instead of stored as foreign keys.
  await db.execute(sql`
    CREATE FUNCTION pg_temp.repoint_lexical_page_links(document jsonb) RETURNS jsonb
    LANGUAGE plpgsql AS $$
    DECLARE mapped_id integer;
    BEGIN
      IF jsonb_typeof(document) = 'object' THEN
        IF document->>'relationTo' = 'pages' THEN
          SELECT new_id INTO mapped_id FROM migrated_page_ids WHERE old_id::text = document->>'value';
          IF FOUND THEN
            RETURN jsonb_set(document, '{value}', CASE jsonb_typeof(document->'value')
              WHEN 'string' THEN to_jsonb(mapped_id::text) ELSE to_jsonb(mapped_id) END);
          END IF;
        END IF;
        RETURN COALESCE((
          SELECT jsonb_object_agg(key, pg_temp.repoint_lexical_page_links(value))
          FROM jsonb_each(document)
        ), '{}'::jsonb);
      ELSIF jsonb_typeof(document) = 'array' THEN
        RETURN COALESCE((
          SELECT jsonb_agg(pg_temp.repoint_lexical_page_links(value) ORDER BY position)
          FROM jsonb_array_elements(document) WITH ORDINALITY AS item(value, position)
        ), '[]'::jsonb);
      END IF;
      RETURN document;
    END;
    $$;

    DO $$
    DECLARE field record;
    BEGIN
      FOR field IN
        SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND data_type = 'jsonb'
          AND column_name IN (
            'rich_text', 'hero_rich_text', 'version_hero_rich_text', 'intro_content',
            'content', 'version_content', 'caption', 'message', 'confirmation_message'
          )
      LOOP
        EXECUTE format(
          'UPDATE public.%I SET %I = pg_temp.repoint_lexical_page_links(%I)
           WHERE jsonb_path_exists(%I, %L)',
          field.table_name, field.column_name, field.column_name, field.column_name,
          '$.** ? (@.relationTo == "pages")'
        );
      END LOOP;
    END;
    $$;
    DROP FUNCTION pg_temp.repoint_lexical_page_links(jsonb);
  `)
}

async function mergeTenantPages({ db, payload, req }: MigrateUpArgs) {
  const { rows } = await db.execute<LegacyPage>(sql`
    SELECT id, tenant_id, slug, COALESCE(language, 'uk') AS language, _status
    FROM pages
    WHERE tenant_id IS NOT NULL
    ORDER BY tenant_id, slug, language NULLS FIRST, id
  `)
  const groups = new Map<string, LegacyPage[]>()
  for (const row of rows) {
    const key = `${row.tenant_id}/${row.slug}`
    const group = groups.get(key) ?? []
    group.push(row)
    groups.set(key, group)
  }

  const byPage = [...groups.values()].map((group) => {
    const primary = group.find(({ language }) => language === 'uk') ?? group[0]
    const duplicates = group.filter(({ id }) => id !== primary.id)
    if (new Set(group.map(({ language }) => language)).size !== group.length) {
      throw new Error(`Multiple legacy pages for the same language at page ${primary.id}.`)
    }
    return { group, primary, duplicates }
  })

  await repointPageReferences(db, byPage.flatMap(({ primary, duplicates }) =>
    duplicates.map(({ id }) => ({ old: id, current: primary.id })),
  ))

  for (const { group, primary, duplicates } of byPage) {
    const sources = new Map<Locale, { legacy: LegacyPage; doc: LocalizedPage }>()
    for (const legacy of group) {
      const where = { id: { equals: legacy.id } }
      const published = await payload.db.findOne<LocalizedPage>({ collection: 'pages', locale: 'all', where, req })
      const draft = legacy._status === 'published' ? undefined : (await payload.db.queryDrafts<LocalizedPage>({
        collection: 'pages',
        locale: 'all',
        where: { parent: { equals: legacy.id } },
        limit: 1,
        req,
      })).docs[0]
      const doc = draft ?? published
      if (!doc) throw new Error(`Missing content for legacy page ${legacy.id}.`)
      sources.set(legacy.language, { legacy, doc })
    }
    const primaryDoc = sources.get(primary.language)!.doc
    for (const { legacy, doc } of sources.values()) {
      const conflicts = sharedFields.filter((field) => !isDeepStrictEqual(primaryDoc[field], doc[field]))
      if (conflicts.length) {
        throw new Error(`Pages ${primary.id} and ${legacy.id} differ in shared fields: ${conflicts.join(', ')}.`)
      }
    }

    const content: Partial<Record<(typeof localizedFields)[number], Partial<Record<Locale, unknown>>>> = {}
    const status: Partial<Record<Locale, Status>> = {}
    for (const locale of locales) {
      const source = sources.get(locale)
      // Preserve genuine content already stored in the other locale as a draft if it has no legacy URL.
      if (!source && (primary.language === 'en' || !localizedFields.some((field) => primaryDoc[field]?.[locale] != null))) continue
      const doc = source?.doc ?? primaryDoc
      status[locale] = source?.legacy._status === 'published' ? 'published' : 'draft'
      for (const field of localizedFields) {
        const value = doc[field]?.[locale] ?? (source && locale === 'en' ? doc[field]?.uk : undefined)
        if (value !== undefined) (content[field] ??= {})[locale] = value
      }
      if (status[locale] === 'published' && !content.title?.[locale]) {
        throw new Error(`Published locale ${locale} has no title at page ${primary.id}.`)
      }
    }

    for (const { id } of group) {
      await db.execute(sql`DELETE FROM _pages_v WHERE parent_id = ${id}`)
    }
    for (const { id } of duplicates) {
      await db.execute(sql`DELETE FROM pages WHERE id = ${id}`)
      payload.logger.info(`Merged tenant page ${id} into ${primary.id}.`)
    }

    // Replace the localized rows so a moved English page cannot leave content in the Ukrainian locale.
    await db.execute(sql`DELETE FROM pages_locales WHERE _parent_id = ${primary.id}`)
    const data = {
      ...Object.fromEntries(sharedFields.map((field) => [field, primaryDoc[field]])),
      ...content,
      _status: status,
      publishedAt: primaryDoc.publishedAt,
      updatedAt: [...sources.values()].map(({ doc }) => doc.updatedAt).sort().at(-1),
    }
    const merged = await payload.db.updateOne({
      collection: 'pages', id: primary.id, data, locale: 'all', req,
    })
    await payload.db.createVersion({
      collectionSlug: 'pages',
      parent: primary.id,
      versionData: merged,
      autosave: false,
      createdAt: merged.createdAt,
      updatedAt: merged.updatedAt,
      req,
      returning: false,
    })
  }
}

export async function up(args: MigrateUpArgs): Promise<void> {
  const { db } = args
  await db.execute(sql`LOCK TABLE pages, _pages_v IN ACCESS EXCLUSIVE MODE;`)
  const { rows } = await db.execute(sql`
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pages' AND column_name = 'language'
  `)
  if (!rows.length) return

  await db.execute(sql`
  DROP INDEX "pages__status_idx";
  DROP INDEX "tenant_language_slug_idx";
  DROP INDEX "_pages_v_version_version__status_idx";
  DROP INDEX "version_tenant_version_language_version_slug_idx";
  ALTER TABLE "pages_locales" ADD COLUMN "_status" "enum_pages_status" DEFAULT 'draft';
  ALTER TABLE "_pages_v_locales" ADD COLUMN "version__status" "enum__pages_v_version_status" DEFAULT 'draft';
  UPDATE pages_locales AS locale SET _status = COALESCE(page._status, 'draft')
  FROM pages AS page
  WHERE page.id = locale._parent_id AND page.tenant_id IS NULL AND locale.title IS NOT NULL;
  UPDATE _pages_v_locales AS locale SET version__status = COALESCE(page.version__status, 'draft')
  FROM _pages_v AS page
  WHERE page.id = locale._parent_id AND page.version_tenant_id IS NULL AND locale.version_title IS NOT NULL;
  `)

  await mergeTenantPages(args)

  await db.execute(sql`
  CREATE UNIQUE INDEX "tenant_slug_idx" ON "pages" USING btree ("tenant_id","slug");
  CREATE INDEX "pages__status_idx" ON "pages_locales" USING btree ("_status","_locale");
  CREATE INDEX "version_tenant_version_slug_idx" ON "_pages_v" USING btree ("version_tenant_id","version_slug");
  CREATE INDEX "_pages_v_version_version__status_idx" ON "_pages_v_locales" USING btree ("version__status","_locale");
  ALTER TABLE "pages" DROP COLUMN "language";
  ALTER TABLE "pages" DROP COLUMN "_status";
  ALTER TABLE "_pages_v" DROP COLUMN "version_language";
  ALTER TABLE "_pages_v" DROP COLUMN "version__status";
  DROP TYPE "public"."enum_pages_language";
  DROP TYPE "public"."enum__pages_v_version_language";`)
}

export async function down(): Promise<void> {
  throw new Error('Restore the pre-localization PostgreSQL backup together with the corresponding application revision.')
}

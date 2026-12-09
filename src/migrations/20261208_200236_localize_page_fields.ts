import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."_locales" AS ENUM('uk', 'en');
  CREATE TYPE "public"."enum__pages_v_published_locale" AS ENUM('uk', 'en');
  CREATE TYPE "public"."enum__posts_v_published_locale" AS ENUM('uk', 'en');
  CREATE TABLE "pages_locales" (
  	"title" varchar,
  	"hero_type" "enum_pages_hero_type" DEFAULT 'lowImpact',
  	"hero_rich_text" jsonb,
  	"hero_media_id" integer,
  	"meta_title" varchar,
  	"meta_image_id" integer,
  	"meta_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );

  CREATE TABLE "_pages_v_locales" (
  	"version_title" varchar,
  	"version_hero_type" "enum__pages_v_version_hero_type" DEFAULT 'lowImpact',
  	"version_hero_rich_text" jsonb,
  	"version_hero_media_id" integer,
  	"version_meta_title" varchar,
  	"version_meta_image_id" integer,
  	"version_meta_description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );


  ALTER TABLE "pages_english_hero_links" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_version_english_hero_links" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages" DROP CONSTRAINT "pages_hero_media_id_media_id_fk";

  ALTER TABLE "pages" DROP CONSTRAINT "pages_meta_image_id_media_id_fk";

  ALTER TABLE "pages" DROP CONSTRAINT "pages_english_hero_media_id_media_id_fk";

  ALTER TABLE "pages" DROP CONSTRAINT "pages_english_meta_image_id_media_id_fk";

  ALTER TABLE "_pages_v" DROP CONSTRAINT "_pages_v_version_hero_media_id_media_id_fk";

  ALTER TABLE "_pages_v" DROP CONSTRAINT "_pages_v_version_meta_image_id_media_id_fk";

  ALTER TABLE "_pages_v" DROP CONSTRAINT "_pages_v_version_english_hero_media_id_media_id_fk";

  ALTER TABLE "_pages_v" DROP CONSTRAINT "_pages_v_version_english_meta_image_id_media_id_fk";

  DROP INDEX "pages_hero_hero_media_idx";
  DROP INDEX "pages_meta_meta_image_idx";
  DROP INDEX "pages_english_hero_english_hero_media_idx";
  DROP INDEX "pages_english_meta_english_meta_image_idx";
  DROP INDEX "_pages_v_version_hero_version_hero_media_idx";
  DROP INDEX "_pages_v_version_meta_version_meta_image_idx";
  DROP INDEX "_pages_v_version_english_hero_version_english_hero_media_idx";
  DROP INDEX "_pages_v_version_english_meta_version_english_meta_image_idx";
  DROP INDEX "pages_rels_pages_id_idx";
  DROP INDEX "pages_rels_posts_id_idx";
  DROP INDEX "pages_rels_categories_id_idx";
  DROP INDEX "_pages_v_rels_pages_id_idx";
  DROP INDEX "_pages_v_rels_posts_id_idx";
  DROP INDEX "_pages_v_rels_categories_id_idx";
  ALTER TABLE "pages_hero_links" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_cta_links" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_cta" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_content_columns" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_content" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_media_block" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_archive" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_form_block" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_booking" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_faq_items" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_faq" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_pricing_cards_features" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_pricing_cards" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_blocks_pricing" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "pages_rels" ADD COLUMN "locale" "_locales";
  ALTER TABLE "_pages_v_version_hero_links" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_cta_links" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_cta" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_content_columns" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_content" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_media_block" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_archive" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_form_block" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_booking" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_faq_items" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_faq" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_pricing_cards_features" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_pricing_cards" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v_blocks_pricing" ADD COLUMN "_locale" "_locales" DEFAULT 'uk' NOT NULL;
  ALTER TABLE "_pages_v" ADD COLUMN "snapshot" boolean;
  ALTER TABLE "_pages_v" ADD COLUMN "published_locale" "enum__pages_v_published_locale";
  ALTER TABLE "_pages_v_rels" ADD COLUMN "locale" "_locales";
  ALTER TABLE "_posts_v" ADD COLUMN "snapshot" boolean;
  ALTER TABLE "_posts_v" ADD COLUMN "published_locale" "enum__posts_v_published_locale";
  ALTER TABLE "pages_locales" ADD CONSTRAINT "pages_locales_hero_media_id_media_id_fk" FOREIGN KEY ("hero_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages_locales" ADD CONSTRAINT "pages_locales_meta_image_id_media_id_fk" FOREIGN KEY ("meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages_locales" ADD CONSTRAINT "pages_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_locales" ADD CONSTRAINT "_pages_v_locales_version_hero_media_id_media_id_fk" FOREIGN KEY ("version_hero_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v_locales" ADD CONSTRAINT "_pages_v_locales_version_meta_image_id_media_id_fk" FOREIGN KEY ("version_meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v_locales" ADD CONSTRAINT "_pages_v_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pages_hero_hero_media_idx" ON "pages_locales" USING btree ("hero_media_id");
  CREATE INDEX "pages_meta_meta_image_idx" ON "pages_locales" USING btree ("meta_image_id");
  CREATE UNIQUE INDEX "pages_locales_locale_parent_id_unique" ON "pages_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "pages_locales_parent_id_idx" ON "pages_locales" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_version_hero_version_hero_media_idx" ON "_pages_v_locales" USING btree ("version_hero_media_id");
  CREATE INDEX "_pages_v_version_meta_version_meta_image_idx" ON "_pages_v_locales" USING btree ("version_meta_image_id");
  CREATE UNIQUE INDEX "_pages_v_locales_locale_parent_id_unique" ON "_pages_v_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "_pages_v_locales_parent_id_idx" ON "_pages_v_locales" USING btree ("_parent_id");
  CREATE INDEX "pages_hero_links_locale_idx" ON "pages_hero_links" USING btree ("_locale");
  CREATE INDEX "pages_blocks_cta_links_locale_idx" ON "pages_blocks_cta_links" USING btree ("_locale");
  CREATE INDEX "pages_blocks_cta_locale_idx" ON "pages_blocks_cta" USING btree ("_locale");
  CREATE INDEX "pages_blocks_content_columns_locale_idx" ON "pages_blocks_content_columns" USING btree ("_locale");
  CREATE INDEX "pages_blocks_content_locale_idx" ON "pages_blocks_content" USING btree ("_locale");
  CREATE INDEX "pages_blocks_media_block_locale_idx" ON "pages_blocks_media_block" USING btree ("_locale");
  CREATE INDEX "pages_blocks_archive_locale_idx" ON "pages_blocks_archive" USING btree ("_locale");
  CREATE INDEX "pages_blocks_form_block_locale_idx" ON "pages_blocks_form_block" USING btree ("_locale");
  CREATE INDEX "pages_blocks_booking_locale_idx" ON "pages_blocks_booking" USING btree ("_locale");
  CREATE INDEX "pages_blocks_faq_items_locale_idx" ON "pages_blocks_faq_items" USING btree ("_locale");
  CREATE INDEX "pages_blocks_faq_locale_idx" ON "pages_blocks_faq" USING btree ("_locale");
  CREATE INDEX "pages_blocks_pricing_cards_features_locale_idx" ON "pages_blocks_pricing_cards_features" USING btree ("_locale");
  CREATE INDEX "pages_blocks_pricing_cards_locale_idx" ON "pages_blocks_pricing_cards" USING btree ("_locale");
  CREATE INDEX "pages_blocks_pricing_locale_idx" ON "pages_blocks_pricing" USING btree ("_locale");
  CREATE INDEX "pages_rels_locale_idx" ON "pages_rels" USING btree ("locale");
  CREATE INDEX "_pages_v_version_hero_links_locale_idx" ON "_pages_v_version_hero_links" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_cta_links_locale_idx" ON "_pages_v_blocks_cta_links" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_cta_locale_idx" ON "_pages_v_blocks_cta" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_content_columns_locale_idx" ON "_pages_v_blocks_content_columns" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_content_locale_idx" ON "_pages_v_blocks_content" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_media_block_locale_idx" ON "_pages_v_blocks_media_block" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_archive_locale_idx" ON "_pages_v_blocks_archive" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_form_block_locale_idx" ON "_pages_v_blocks_form_block" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_booking_locale_idx" ON "_pages_v_blocks_booking" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_faq_items_locale_idx" ON "_pages_v_blocks_faq_items" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_faq_locale_idx" ON "_pages_v_blocks_faq" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_pricing_cards_features_locale_idx" ON "_pages_v_blocks_pricing_cards_features" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_pricing_cards_locale_idx" ON "_pages_v_blocks_pricing_cards" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_pricing_locale_idx" ON "_pages_v_blocks_pricing" USING btree ("_locale");
  CREATE INDEX "_pages_v_snapshot_idx" ON "_pages_v" USING btree ("snapshot");
  CREATE INDEX "_pages_v_published_locale_idx" ON "_pages_v" USING btree ("published_locale");
  CREATE INDEX "_pages_v_rels_locale_idx" ON "_pages_v_rels" USING btree ("locale");
  CREATE INDEX "_posts_v_snapshot_idx" ON "_posts_v" USING btree ("snapshot");
  CREATE INDEX "_posts_v_published_locale_idx" ON "_posts_v" USING btree ("published_locale");
  CREATE INDEX "pages_rels_pages_id_idx" ON "pages_rels" USING btree ("pages_id","locale");
  CREATE INDEX "pages_rels_posts_id_idx" ON "pages_rels" USING btree ("posts_id","locale");
  CREATE INDEX "pages_rels_categories_id_idx" ON "pages_rels" USING btree ("categories_id","locale");
  CREATE INDEX "_pages_v_rels_pages_id_idx" ON "_pages_v_rels" USING btree ("pages_id","locale");
  CREATE INDEX "_pages_v_rels_posts_id_idx" ON "_pages_v_rels" USING btree ("posts_id","locale");
  CREATE INDEX "_pages_v_rels_categories_id_idx" ON "_pages_v_rels" USING btree ("categories_id","locale");
  -- Move field values, block paths and links before dropping the old storage.
  INSERT INTO "pages_locales" ("_parent_id", "_locale", "title", "hero_type", "hero_rich_text", "hero_media_id", "meta_title", "meta_image_id", "meta_description")
  SELECT "id", 'uk', "title", "hero_type", "hero_rich_text", "hero_media_id", "meta_title", "meta_image_id", "meta_description" FROM "pages";
  INSERT INTO "pages_locales" ("_parent_id", "_locale", "title", "hero_type", "hero_rich_text", "hero_media_id", "meta_title", "meta_image_id", "meta_description")
  SELECT "id", 'en', "english_title", "english_hero_type"::text::"enum_pages_hero_type", "english_hero_rich_text", "english_hero_media_id", "english_meta_title", "english_meta_image_id", "english_meta_description" FROM "pages"
  WHERE "english_title" IS NOT NULL OR "english_hero_rich_text" IS NOT NULL OR "english_hero_media_id" IS NOT NULL OR "english_meta_title" IS NOT NULL OR "english_meta_image_id" IS NOT NULL OR "english_meta_description" IS NOT NULL OR "english_hero_type"::text IS DISTINCT FROM 'lowImpact' AND "english_hero_type" IS NOT NULL OR EXISTS (SELECT 1 FROM "pages_blocks_cta" b
    WHERE b."_parent_id" = "pages"."id" AND b."_path" = 'english.layout') OR EXISTS (SELECT 1 FROM "pages_blocks_content" b
    WHERE b."_parent_id" = "pages"."id" AND b."_path" = 'english.layout') OR EXISTS (SELECT 1 FROM "pages_blocks_media_block" b
    WHERE b."_parent_id" = "pages"."id" AND b."_path" = 'english.layout') OR EXISTS (SELECT 1 FROM "pages_blocks_archive" b
    WHERE b."_parent_id" = "pages"."id" AND b."_path" = 'english.layout') OR EXISTS (SELECT 1 FROM "pages_blocks_form_block" b
    WHERE b."_parent_id" = "pages"."id" AND b."_path" = 'english.layout') OR EXISTS (SELECT 1 FROM "pages_blocks_booking" b
    WHERE b."_parent_id" = "pages"."id" AND b."_path" = 'english.layout') OR EXISTS (SELECT 1 FROM "pages_blocks_faq" b
    WHERE b."_parent_id" = "pages"."id" AND b."_path" = 'english.layout') OR EXISTS (SELECT 1 FROM "pages_blocks_pricing" b
    WHERE b."_parent_id" = "pages"."id" AND b."_path" = 'english.layout') OR EXISTS (SELECT 1 FROM "pages_english_hero_links" l WHERE l."_parent_id" = "pages"."id");
  INSERT INTO "pages_hero_links" ("_order", "_parent_id", "link_type", "link_new_tab", "link_url", "link_label", "link_appearance", "id", "_locale")
  SELECT l."_order", l."_parent_id", l."link_type"::text::"enum_pages_hero_links_link_type", l."link_new_tab", l."link_url", l."link_label", l."link_appearance"::text::"enum_pages_hero_links_link_appearance", CASE WHEN EXISTS (SELECT 1 FROM "pages_hero_links" uk WHERE uk."id" = l."id") THEN substr(md5('english-hero:' || l."id"), 1, 24) ELSE l."id" END, 'en' FROM "pages_english_hero_links" l;
  UPDATE "pages_blocks_cta" SET "_locale" = 'en', "_path" = 'layout'
  WHERE "_path" = 'english.layout';
  UPDATE "pages_blocks_cta_links" AS child SET "_locale" = 'en'
  FROM "pages_blocks_cta" AS parent WHERE child."_parent_id" = parent."id" AND parent."_locale" = 'en';
  UPDATE "pages_blocks_content" SET "_locale" = 'en', "_path" = 'layout'
  WHERE "_path" = 'english.layout';
  UPDATE "pages_blocks_content_columns" AS child SET "_locale" = 'en'
  FROM "pages_blocks_content" AS parent WHERE child."_parent_id" = parent."id" AND parent."_locale" = 'en';
  UPDATE "pages_blocks_media_block" SET "_locale" = 'en', "_path" = 'layout'
  WHERE "_path" = 'english.layout';
  UPDATE "pages_blocks_archive" SET "_locale" = 'en', "_path" = 'layout'
  WHERE "_path" = 'english.layout';
  UPDATE "pages_blocks_form_block" SET "_locale" = 'en', "_path" = 'layout'
  WHERE "_path" = 'english.layout';
  UPDATE "pages_blocks_booking" SET "_locale" = 'en', "_path" = 'layout'
  WHERE "_path" = 'english.layout';
  UPDATE "pages_blocks_faq" SET "_locale" = 'en', "_path" = 'layout'
  WHERE "_path" = 'english.layout';
  UPDATE "pages_blocks_faq_items" AS child SET "_locale" = 'en'
  FROM "pages_blocks_faq" AS parent WHERE child."_parent_id" = parent."id" AND parent."_locale" = 'en';
  UPDATE "pages_blocks_pricing" SET "_locale" = 'en', "_path" = 'layout'
  WHERE "_path" = 'english.layout';
  UPDATE "pages_blocks_pricing_cards" AS child SET "_locale" = 'en'
  FROM "pages_blocks_pricing" AS parent WHERE child."_parent_id" = parent."id" AND parent."_locale" = 'en';
  UPDATE "pages_blocks_pricing_cards_features" AS child SET "_locale" = 'en'
  FROM "pages_blocks_pricing_cards" AS parent WHERE child."_parent_id" = parent."id" AND parent."_locale" = 'en';
  UPDATE "pages_rels" SET "locale" = 'uk'
  WHERE "path" LIKE 'hero.%' OR "path" LIKE 'layout.%' OR "path" LIKE 'meta.%';
  UPDATE "pages_rels" SET "locale" = 'en', "path" = replace("path", 'english.', '')
  WHERE "path" LIKE 'english.%';
  INSERT INTO "_pages_v_locales" ("_parent_id", "_locale", "version_title", "version_hero_type", "version_hero_rich_text", "version_hero_media_id", "version_meta_title", "version_meta_image_id", "version_meta_description")
  SELECT "id", 'uk', "version_title", "version_hero_type", "version_hero_rich_text", "version_hero_media_id", "version_meta_title", "version_meta_image_id", "version_meta_description" FROM "_pages_v";
  INSERT INTO "_pages_v_locales" ("_parent_id", "_locale", "version_title", "version_hero_type", "version_hero_rich_text", "version_hero_media_id", "version_meta_title", "version_meta_image_id", "version_meta_description")
  SELECT "id", 'en', "version_english_title", "version_english_hero_type"::text::"enum__pages_v_version_hero_type", "version_english_hero_rich_text", "version_english_hero_media_id", "version_english_meta_title", "version_english_meta_image_id", "version_english_meta_description" FROM "_pages_v"
  WHERE "version_english_title" IS NOT NULL OR "version_english_hero_rich_text" IS NOT NULL OR "version_english_hero_media_id" IS NOT NULL OR "version_english_meta_title" IS NOT NULL OR "version_english_meta_image_id" IS NOT NULL OR "version_english_meta_description" IS NOT NULL OR "version_english_hero_type"::text IS DISTINCT FROM 'lowImpact' AND "version_english_hero_type" IS NOT NULL OR EXISTS (SELECT 1 FROM "_pages_v_blocks_cta" b
    WHERE b."_parent_id" = "_pages_v"."id" AND b."_path" = 'version.english.layout') OR EXISTS (SELECT 1 FROM "_pages_v_blocks_content" b
    WHERE b."_parent_id" = "_pages_v"."id" AND b."_path" = 'version.english.layout') OR EXISTS (SELECT 1 FROM "_pages_v_blocks_media_block" b
    WHERE b."_parent_id" = "_pages_v"."id" AND b."_path" = 'version.english.layout') OR EXISTS (SELECT 1 FROM "_pages_v_blocks_archive" b
    WHERE b."_parent_id" = "_pages_v"."id" AND b."_path" = 'version.english.layout') OR EXISTS (SELECT 1 FROM "_pages_v_blocks_form_block" b
    WHERE b."_parent_id" = "_pages_v"."id" AND b."_path" = 'version.english.layout') OR EXISTS (SELECT 1 FROM "_pages_v_blocks_booking" b
    WHERE b."_parent_id" = "_pages_v"."id" AND b."_path" = 'version.english.layout') OR EXISTS (SELECT 1 FROM "_pages_v_blocks_faq" b
    WHERE b."_parent_id" = "_pages_v"."id" AND b."_path" = 'version.english.layout') OR EXISTS (SELECT 1 FROM "_pages_v_blocks_pricing" b
    WHERE b."_parent_id" = "_pages_v"."id" AND b."_path" = 'version.english.layout') OR EXISTS (SELECT 1 FROM "_pages_v_version_english_hero_links" l WHERE l."_parent_id" = "_pages_v"."id");
  INSERT INTO "_pages_v_version_hero_links" ("_order", "_parent_id", "link_type", "link_new_tab", "link_url", "link_label", "link_appearance", "_uuid", "_locale")
  SELECT l."_order", l."_parent_id", l."link_type"::text::"enum__pages_v_version_hero_links_link_type", l."link_new_tab", l."link_url", l."link_label", l."link_appearance"::text::"enum__pages_v_version_hero_links_link_appearance", l."_uuid", 'en' FROM "_pages_v_version_english_hero_links" l;
  UPDATE "_pages_v_blocks_cta" SET "_locale" = 'en', "_path" = 'version.layout'
  WHERE "_path" = 'version.english.layout';
  UPDATE "_pages_v_blocks_cta_links" AS child SET "_locale" = 'en'
  FROM "_pages_v_blocks_cta" AS parent WHERE child."_parent_id" = parent."id" AND parent."_locale" = 'en';
  UPDATE "_pages_v_blocks_content" SET "_locale" = 'en', "_path" = 'version.layout'
  WHERE "_path" = 'version.english.layout';
  UPDATE "_pages_v_blocks_content_columns" AS child SET "_locale" = 'en'
  FROM "_pages_v_blocks_content" AS parent WHERE child."_parent_id" = parent."id" AND parent."_locale" = 'en';
  UPDATE "_pages_v_blocks_media_block" SET "_locale" = 'en', "_path" = 'version.layout'
  WHERE "_path" = 'version.english.layout';
  UPDATE "_pages_v_blocks_archive" SET "_locale" = 'en', "_path" = 'version.layout'
  WHERE "_path" = 'version.english.layout';
  UPDATE "_pages_v_blocks_form_block" SET "_locale" = 'en', "_path" = 'version.layout'
  WHERE "_path" = 'version.english.layout';
  UPDATE "_pages_v_blocks_booking" SET "_locale" = 'en', "_path" = 'version.layout'
  WHERE "_path" = 'version.english.layout';
  UPDATE "_pages_v_blocks_faq" SET "_locale" = 'en', "_path" = 'version.layout'
  WHERE "_path" = 'version.english.layout';
  UPDATE "_pages_v_blocks_faq_items" AS child SET "_locale" = 'en'
  FROM "_pages_v_blocks_faq" AS parent WHERE child."_parent_id" = parent."id" AND parent."_locale" = 'en';
  UPDATE "_pages_v_blocks_pricing" SET "_locale" = 'en', "_path" = 'version.layout'
  WHERE "_path" = 'version.english.layout';
  UPDATE "_pages_v_blocks_pricing_cards" AS child SET "_locale" = 'en'
  FROM "_pages_v_blocks_pricing" AS parent WHERE child."_parent_id" = parent."id" AND parent."_locale" = 'en';
  UPDATE "_pages_v_blocks_pricing_cards_features" AS child SET "_locale" = 'en'
  FROM "_pages_v_blocks_pricing_cards" AS parent WHERE child."_parent_id" = parent."id" AND parent."_locale" = 'en';
  UPDATE "_pages_v_rels" SET "locale" = 'uk'
  WHERE "path" LIKE 'version.hero.%' OR "path" LIKE 'version.layout.%' OR "path" LIKE 'version.meta.%';
  UPDATE "_pages_v_rels" SET "locale" = 'en', "path" = replace("path", 'english.', '')
  WHERE "path" LIKE 'version.english.%';
  ALTER TABLE "pages_hero_links" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_cta_links" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_cta" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_content_columns" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_content" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_media_block" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_archive" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_form_block" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_booking" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_faq_items" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_faq" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_pricing_cards_features" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_pricing_cards" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "pages_blocks_pricing" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_version_hero_links" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_cta_links" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_cta" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_content_columns" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_content" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_media_block" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_archive" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_form_block" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_booking" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_faq_items" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_faq" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_pricing_cards_features" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_pricing_cards" ALTER COLUMN "_locale" DROP DEFAULT;
  ALTER TABLE "_pages_v_blocks_pricing" ALTER COLUMN "_locale" DROP DEFAULT;
  DROP TABLE "pages_english_hero_links" CASCADE;
  DROP TABLE "_pages_v_version_english_hero_links" CASCADE;
  ALTER TABLE "pages" DROP COLUMN "title";
  ALTER TABLE "pages" DROP COLUMN "hero_type";
  ALTER TABLE "pages" DROP COLUMN "hero_rich_text";
  ALTER TABLE "pages" DROP COLUMN "hero_media_id";
  ALTER TABLE "pages" DROP COLUMN "meta_title";
  ALTER TABLE "pages" DROP COLUMN "meta_image_id";
  ALTER TABLE "pages" DROP COLUMN "meta_description";
  ALTER TABLE "pages" DROP COLUMN "english_title";
  ALTER TABLE "pages" DROP COLUMN "english_hero_type";
  ALTER TABLE "pages" DROP COLUMN "english_hero_rich_text";
  ALTER TABLE "pages" DROP COLUMN "english_hero_media_id";
  ALTER TABLE "pages" DROP COLUMN "english_meta_title";
  ALTER TABLE "pages" DROP COLUMN "english_meta_description";
  ALTER TABLE "pages" DROP COLUMN "english_meta_image_id";
  ALTER TABLE "_pages_v" DROP COLUMN "version_title";
  ALTER TABLE "_pages_v" DROP COLUMN "version_hero_type";
  ALTER TABLE "_pages_v" DROP COLUMN "version_hero_rich_text";
  ALTER TABLE "_pages_v" DROP COLUMN "version_hero_media_id";
  ALTER TABLE "_pages_v" DROP COLUMN "version_meta_title";
  ALTER TABLE "_pages_v" DROP COLUMN "version_meta_image_id";
  ALTER TABLE "_pages_v" DROP COLUMN "version_meta_description";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_title";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_hero_type";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_hero_rich_text";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_hero_media_id";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_meta_title";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_meta_description";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_meta_image_id";
  DROP TYPE "public"."enum_pages_english_hero_links_link_type";
  DROP TYPE "public"."enum_pages_english_hero_links_link_appearance";
  DROP TYPE "public"."enum_pages_english_hero_type";
  DROP TYPE "public"."enum__pages_v_version_english_hero_links_link_type";
  DROP TYPE "public"."enum__pages_v_version_english_hero_links_link_appearance";
  DROP TYPE "public"."enum__pages_v_version_english_hero_type";`)
}
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_pages_english_hero_links_link_type" AS ENUM('reference', 'custom');
  CREATE TYPE "public"."enum_pages_english_hero_links_link_appearance" AS ENUM('default', 'outline');
  CREATE TYPE "public"."enum_pages_english_hero_type" AS ENUM('none', 'highImpact', 'mediumImpact', 'lowImpact');
  CREATE TYPE "public"."enum__pages_v_version_english_hero_links_link_type" AS ENUM('reference', 'custom');
  CREATE TYPE "public"."enum__pages_v_version_english_hero_links_link_appearance" AS ENUM('default', 'outline');
  CREATE TYPE "public"."enum__pages_v_version_english_hero_type" AS ENUM('none', 'highImpact', 'mediumImpact', 'lowImpact');
  CREATE TABLE "pages_english_hero_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"link_type" "enum_pages_english_hero_links_link_type" DEFAULT 'reference',
  	"link_new_tab" boolean,
  	"link_url" varchar,
  	"link_label" varchar,
  	"link_appearance" "enum_pages_english_hero_links_link_appearance" DEFAULT 'default'
  );

  CREATE TABLE "_pages_v_version_english_hero_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"link_type" "enum__pages_v_version_english_hero_links_link_type" DEFAULT 'reference',
  	"link_new_tab" boolean,
  	"link_url" varchar,
  	"link_label" varchar,
  	"link_appearance" "enum__pages_v_version_english_hero_links_link_appearance" DEFAULT 'default',
  	"_uuid" varchar
  );

  ALTER TABLE "pages_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_locales" DISABLE ROW LEVEL SECURITY;
  DROP INDEX "pages_hero_links_locale_idx";
  DROP INDEX "pages_blocks_cta_links_locale_idx";
  DROP INDEX "pages_blocks_cta_locale_idx";
  DROP INDEX "pages_blocks_content_columns_locale_idx";
  DROP INDEX "pages_blocks_content_locale_idx";
  DROP INDEX "pages_blocks_media_block_locale_idx";
  DROP INDEX "pages_blocks_archive_locale_idx";
  DROP INDEX "pages_blocks_form_block_locale_idx";
  DROP INDEX "pages_blocks_booking_locale_idx";
  DROP INDEX "pages_blocks_faq_items_locale_idx";
  DROP INDEX "pages_blocks_faq_locale_idx";
  DROP INDEX "pages_blocks_pricing_cards_features_locale_idx";
  DROP INDEX "pages_blocks_pricing_cards_locale_idx";
  DROP INDEX "pages_blocks_pricing_locale_idx";
  DROP INDEX "pages_rels_locale_idx";
  DROP INDEX "_pages_v_version_hero_links_locale_idx";
  DROP INDEX "_pages_v_blocks_cta_links_locale_idx";
  DROP INDEX "_pages_v_blocks_cta_locale_idx";
  DROP INDEX "_pages_v_blocks_content_columns_locale_idx";
  DROP INDEX "_pages_v_blocks_content_locale_idx";
  DROP INDEX "_pages_v_blocks_media_block_locale_idx";
  DROP INDEX "_pages_v_blocks_archive_locale_idx";
  DROP INDEX "_pages_v_blocks_form_block_locale_idx";
  DROP INDEX "_pages_v_blocks_booking_locale_idx";
  DROP INDEX "_pages_v_blocks_faq_items_locale_idx";
  DROP INDEX "_pages_v_blocks_faq_locale_idx";
  DROP INDEX "_pages_v_blocks_pricing_cards_features_locale_idx";
  DROP INDEX "_pages_v_blocks_pricing_cards_locale_idx";
  DROP INDEX "_pages_v_blocks_pricing_locale_idx";
  DROP INDEX "_pages_v_snapshot_idx";
  DROP INDEX "_pages_v_published_locale_idx";
  DROP INDEX "_pages_v_rels_locale_idx";
  DROP INDEX "_posts_v_snapshot_idx";
  DROP INDEX "_posts_v_published_locale_idx";
  DROP INDEX "pages_rels_pages_id_idx";
  DROP INDEX "pages_rels_posts_id_idx";
  DROP INDEX "pages_rels_categories_id_idx";
  DROP INDEX "_pages_v_rels_pages_id_idx";
  DROP INDEX "_pages_v_rels_posts_id_idx";
  DROP INDEX "_pages_v_rels_categories_id_idx";
  ALTER TABLE "pages" ADD COLUMN "title" varchar;
  ALTER TABLE "pages" ADD COLUMN "hero_type" "enum_pages_hero_type" DEFAULT 'lowImpact';
  ALTER TABLE "pages" ADD COLUMN "hero_rich_text" jsonb;
  ALTER TABLE "pages" ADD COLUMN "hero_media_id" integer;
  ALTER TABLE "pages" ADD COLUMN "meta_title" varchar;
  ALTER TABLE "pages" ADD COLUMN "meta_image_id" integer;
  ALTER TABLE "pages" ADD COLUMN "meta_description" varchar;
  ALTER TABLE "pages" ADD COLUMN "english_title" varchar;
  ALTER TABLE "pages" ADD COLUMN "english_hero_type" "enum_pages_english_hero_type" DEFAULT 'lowImpact';
  ALTER TABLE "pages" ADD COLUMN "english_hero_rich_text" jsonb;
  ALTER TABLE "pages" ADD COLUMN "english_hero_media_id" integer;
  ALTER TABLE "pages" ADD COLUMN "english_meta_title" varchar;
  ALTER TABLE "pages" ADD COLUMN "english_meta_description" varchar;
  ALTER TABLE "pages" ADD COLUMN "english_meta_image_id" integer;
  ALTER TABLE "_pages_v" ADD COLUMN "version_title" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_hero_type" "enum__pages_v_version_hero_type" DEFAULT 'lowImpact';
  ALTER TABLE "_pages_v" ADD COLUMN "version_hero_rich_text" jsonb;
  ALTER TABLE "_pages_v" ADD COLUMN "version_hero_media_id" integer;
  ALTER TABLE "_pages_v" ADD COLUMN "version_meta_title" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_meta_image_id" integer;
  ALTER TABLE "_pages_v" ADD COLUMN "version_meta_description" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_title" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_hero_type" "enum__pages_v_version_english_hero_type" DEFAULT 'lowImpact';
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_hero_rich_text" jsonb;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_hero_media_id" integer;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_meta_title" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_meta_description" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_meta_image_id" integer;
  ALTER TABLE "pages_english_hero_links" ADD CONSTRAINT "pages_english_hero_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_version_english_hero_links" ADD CONSTRAINT "_pages_v_version_english_hero_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pages_english_hero_links_order_idx" ON "pages_english_hero_links" USING btree ("_order");
  CREATE INDEX "pages_english_hero_links_parent_id_idx" ON "pages_english_hero_links" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_version_english_hero_links_order_idx" ON "_pages_v_version_english_hero_links" USING btree ("_order");
  CREATE INDEX "_pages_v_version_english_hero_links_parent_id_idx" ON "_pages_v_version_english_hero_links" USING btree ("_parent_id");
  ALTER TABLE "pages" ADD CONSTRAINT "pages_hero_media_id_media_id_fk" FOREIGN KEY ("hero_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages" ADD CONSTRAINT "pages_meta_image_id_media_id_fk" FOREIGN KEY ("meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages" ADD CONSTRAINT "pages_english_hero_media_id_media_id_fk" FOREIGN KEY ("english_hero_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages" ADD CONSTRAINT "pages_english_meta_image_id_media_id_fk" FOREIGN KEY ("english_meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_hero_media_id_media_id_fk" FOREIGN KEY ("version_hero_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_meta_image_id_media_id_fk" FOREIGN KEY ("version_meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_english_hero_media_id_media_id_fk" FOREIGN KEY ("version_english_hero_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_english_meta_image_id_media_id_fk" FOREIGN KEY ("version_english_meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "pages_english_hero_english_hero_media_idx" ON "pages" USING btree ("english_hero_media_id");
  CREATE INDEX "pages_english_meta_english_meta_image_idx" ON "pages" USING btree ("english_meta_image_id");
  CREATE INDEX "_pages_v_version_english_hero_version_english_hero_media_idx" ON "_pages_v" USING btree ("version_english_hero_media_id");
  CREATE INDEX "_pages_v_version_english_meta_version_english_meta_image_idx" ON "_pages_v" USING btree ("version_english_meta_image_id");
  CREATE INDEX "pages_rels_pages_id_idx" ON "pages_rels" USING btree ("pages_id");
  CREATE INDEX "pages_rels_posts_id_idx" ON "pages_rels" USING btree ("posts_id");
  CREATE INDEX "pages_rels_categories_id_idx" ON "pages_rels" USING btree ("categories_id");
  CREATE INDEX "_pages_v_rels_pages_id_idx" ON "_pages_v_rels" USING btree ("pages_id");
  CREATE INDEX "_pages_v_rels_posts_id_idx" ON "_pages_v_rels" USING btree ("posts_id");
  CREATE INDEX "_pages_v_rels_categories_id_idx" ON "_pages_v_rels" USING btree ("categories_id");
  -- Restore both languages before removing Payload locale columns.
  UPDATE "pages" AS page SET "title" = value."title", "hero_type" = value."hero_type", "hero_rich_text" = value."hero_rich_text", "hero_media_id" = value."hero_media_id", "meta_title" = value."meta_title", "meta_image_id" = value."meta_image_id", "meta_description" = value."meta_description"
  FROM "pages_locales" AS value
  WHERE page."id" = value."_parent_id" AND value."_locale" = 'uk';
  UPDATE "pages" AS page SET "english_title" = value."title", "english_hero_type" = value."hero_type"::text::"enum_pages_english_hero_type", "english_hero_rich_text" = value."hero_rich_text", "english_hero_media_id" = value."hero_media_id", "english_meta_title" = value."meta_title", "english_meta_image_id" = value."meta_image_id", "english_meta_description" = value."meta_description"
  FROM "pages_locales" AS value
  WHERE page."id" = value."_parent_id" AND value."_locale" = 'en';
  INSERT INTO "pages_english_hero_links" ("_order", "_parent_id", "link_type", "link_new_tab", "link_url", "link_label", "link_appearance", "id")
  SELECT l."_order", l."_parent_id", l."link_type"::text::"enum_pages_english_hero_links_link_type", l."link_new_tab", l."link_url", l."link_label", l."link_appearance"::text::"enum_pages_english_hero_links_link_appearance", l."id" FROM "pages_hero_links" l WHERE l."_locale" = 'en';
  DELETE FROM "pages_hero_links" WHERE "_locale" = 'en';
  UPDATE "pages_blocks_cta" SET "_path" = 'english.layout' WHERE "_locale" = 'en';
  UPDATE "pages_blocks_content" SET "_path" = 'english.layout' WHERE "_locale" = 'en';
  UPDATE "pages_blocks_media_block" SET "_path" = 'english.layout' WHERE "_locale" = 'en';
  UPDATE "pages_blocks_archive" SET "_path" = 'english.layout' WHERE "_locale" = 'en';
  UPDATE "pages_blocks_form_block" SET "_path" = 'english.layout' WHERE "_locale" = 'en';
  UPDATE "pages_blocks_booking" SET "_path" = 'english.layout' WHERE "_locale" = 'en';
  UPDATE "pages_blocks_faq" SET "_path" = 'english.layout' WHERE "_locale" = 'en';
  UPDATE "pages_blocks_pricing" SET "_path" = 'english.layout' WHERE "_locale" = 'en';
  UPDATE "pages_rels"
  SET "path" = 'english.' || substr("path", 1)
  WHERE "locale" = 'en' AND ("path" LIKE 'hero.%' OR "path" LIKE 'layout.%' OR "path" LIKE 'meta.%');
  UPDATE "_pages_v" AS page SET "version_title" = value."version_title", "version_hero_type" = value."version_hero_type", "version_hero_rich_text" = value."version_hero_rich_text", "version_hero_media_id" = value."version_hero_media_id", "version_meta_title" = value."version_meta_title", "version_meta_image_id" = value."version_meta_image_id", "version_meta_description" = value."version_meta_description"
  FROM "_pages_v_locales" AS value
  WHERE page."id" = value."_parent_id" AND value."_locale" = 'uk';
  UPDATE "_pages_v" AS page SET "version_english_title" = value."version_title", "version_english_hero_type" = value."version_hero_type"::text::"enum__pages_v_version_english_hero_type", "version_english_hero_rich_text" = value."version_hero_rich_text", "version_english_hero_media_id" = value."version_hero_media_id", "version_english_meta_title" = value."version_meta_title", "version_english_meta_image_id" = value."version_meta_image_id", "version_english_meta_description" = value."version_meta_description"
  FROM "_pages_v_locales" AS value
  WHERE page."id" = value."_parent_id" AND value."_locale" = 'en';
  INSERT INTO "_pages_v_version_english_hero_links" ("_order", "_parent_id", "link_type", "link_new_tab", "link_url", "link_label", "link_appearance", "_uuid")
  SELECT l."_order", l."_parent_id", l."link_type"::text::"enum__pages_v_version_english_hero_links_link_type", l."link_new_tab", l."link_url", l."link_label", l."link_appearance"::text::"enum__pages_v_version_english_hero_links_link_appearance", l."_uuid" FROM "_pages_v_version_hero_links" l WHERE l."_locale" = 'en';
  DELETE FROM "_pages_v_version_hero_links" WHERE "_locale" = 'en';
  UPDATE "_pages_v_blocks_cta" SET "_path" = 'version.english.layout' WHERE "_locale" = 'en';
  UPDATE "_pages_v_blocks_content" SET "_path" = 'version.english.layout' WHERE "_locale" = 'en';
  UPDATE "_pages_v_blocks_media_block" SET "_path" = 'version.english.layout' WHERE "_locale" = 'en';
  UPDATE "_pages_v_blocks_archive" SET "_path" = 'version.english.layout' WHERE "_locale" = 'en';
  UPDATE "_pages_v_blocks_form_block" SET "_path" = 'version.english.layout' WHERE "_locale" = 'en';
  UPDATE "_pages_v_blocks_booking" SET "_path" = 'version.english.layout' WHERE "_locale" = 'en';
  UPDATE "_pages_v_blocks_faq" SET "_path" = 'version.english.layout' WHERE "_locale" = 'en';
  UPDATE "_pages_v_blocks_pricing" SET "_path" = 'version.english.layout' WHERE "_locale" = 'en';
  UPDATE "_pages_v_rels"
  SET "path" = 'version.english.' || substr("path", 9)
  WHERE "locale" = 'en' AND ("path" LIKE 'version.hero.%' OR "path" LIKE 'version.layout.%' OR "path" LIKE 'version.meta.%');
  DROP TABLE "pages_locales" CASCADE;
  DROP TABLE "_pages_v_locales" CASCADE;
  CREATE INDEX "pages_hero_hero_media_idx" ON "pages" USING btree ("hero_media_id");
  CREATE INDEX "pages_meta_meta_image_idx" ON "pages" USING btree ("meta_image_id");
  CREATE INDEX "_pages_v_version_hero_version_hero_media_idx" ON "_pages_v" USING btree ("version_hero_media_id");
  CREATE INDEX "_pages_v_version_meta_version_meta_image_idx" ON "_pages_v" USING btree ("version_meta_image_id");
  ALTER TABLE "pages_hero_links" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_cta_links" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_cta" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_content_columns" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_content" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_media_block" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_archive" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_form_block" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_booking" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_faq_items" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_faq" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_pricing_cards_features" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_pricing_cards" DROP COLUMN "_locale";
  ALTER TABLE "pages_blocks_pricing" DROP COLUMN "_locale";
  ALTER TABLE "pages_rels" DROP COLUMN "locale";
  ALTER TABLE "_pages_v_version_hero_links" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_cta_links" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_cta" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_content_columns" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_content" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_media_block" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_archive" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_form_block" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_booking" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_faq_items" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_faq" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_pricing_cards_features" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_pricing_cards" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v_blocks_pricing" DROP COLUMN "_locale";
  ALTER TABLE "_pages_v" DROP COLUMN "snapshot";
  ALTER TABLE "_pages_v" DROP COLUMN "published_locale";
  ALTER TABLE "_pages_v_rels" DROP COLUMN "locale";
  ALTER TABLE "_posts_v" DROP COLUMN "snapshot";
  ALTER TABLE "_posts_v" DROP COLUMN "published_locale";
  DROP TYPE "public"."_locales";
  DROP TYPE "public"."enum__pages_v_published_locale";
  DROP TYPE "public"."enum__posts_v_published_locale";`)
}

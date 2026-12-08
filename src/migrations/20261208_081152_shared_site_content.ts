import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_pages_language" AS ENUM('uk', 'en');
  CREATE TYPE "public"."enum__pages_v_version_language" AS ENUM('uk', 'en');
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_pages_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_media_fk";

  DROP INDEX "payload_locked_documents_rels_pages_id_idx";
  DROP INDEX "payload_locked_documents_rels_media_id_idx";
  DROP INDEX "pages_slug_idx";
  ALTER TABLE "pages" ADD COLUMN "tenant_id" integer;
  ALTER TABLE "pages" ADD COLUMN "language" "enum_pages_language" DEFAULT 'uk';
  ALTER TABLE "pages" ADD COLUMN "brand_name" varchar;
  ALTER TABLE "pages" ADD COLUMN "brand_logo_id" integer;
  ALTER TABLE "pages" ADD COLUMN "brand_primary_color" varchar;
  ALTER TABLE "pages" ADD COLUMN "contact_email" varchar;
  ALTER TABLE "pages" ADD COLUMN "contact_phone" varchar;
  ALTER TABLE "pages" ADD COLUMN "contact_address" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_tenant_id" integer;
  ALTER TABLE "_pages_v" ADD COLUMN "version_language" "enum__pages_v_version_language" DEFAULT 'uk';
  ALTER TABLE "_pages_v" ADD COLUMN "version_brand_name" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_brand_logo_id" integer;
  ALTER TABLE "_pages_v" ADD COLUMN "version_brand_primary_color" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_contact_email" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_contact_phone" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_contact_address" varchar;
  ALTER TABLE "media" ADD COLUMN "tenant_id" integer;
  ALTER TABLE "pages" ADD CONSTRAINT "pages_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages" ADD CONSTRAINT "pages_brand_logo_id_media_id_fk" FOREIGN KEY ("brand_logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_tenant_id_tenants_id_fk" FOREIGN KEY ("version_tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_brand_logo_id_media_id_fk" FOREIGN KEY ("version_brand_logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "media" ADD CONSTRAINT "media_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "pages_tenant_idx" ON "pages" USING btree ("tenant_id");
  CREATE INDEX "pages_brand_brand_logo_idx" ON "pages" USING btree ("brand_logo_id");
  CREATE UNIQUE INDEX "tenant_language_slug_idx" ON "pages" USING btree ("tenant_id","language","slug");
  CREATE INDEX "_pages_v_version_version_tenant_idx" ON "_pages_v" USING btree ("version_tenant_id");
  CREATE INDEX "_pages_v_version_brand_version_brand_logo_idx" ON "_pages_v" USING btree ("version_brand_logo_id");
  CREATE INDEX "version_tenant_version_language_version_slug_idx" ON "_pages_v" USING btree ("version_tenant_id","version_language","version_slug");
  CREATE INDEX "media_tenant_idx" ON "media" USING btree ("tenant_id");
  CREATE INDEX "pages_slug_idx" ON "pages" USING btree ("slug");
  CREATE UNIQUE INDEX "pages_platform_slug_idx" ON "pages" USING btree ("slug") WHERE "tenant_id" IS NULL;
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "pages_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "media_id";`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pages WHERE tenant_id IS NOT NULL)
      OR EXISTS (SELECT 1 FROM media WHERE tenant_id IS NOT NULL)
      OR EXISTS (SELECT 1 FROM _pages_v WHERE version_tenant_id IS NOT NULL) THEN
      RAISE EXCEPTION 'Export organization content before rolling back this migration.';
    END IF;
  END $$;
  DROP INDEX "pages_platform_slug_idx";
   ALTER TABLE "pages" DROP CONSTRAINT "pages_tenant_id_tenants_id_fk";

  ALTER TABLE "pages" DROP CONSTRAINT "pages_brand_logo_id_media_id_fk";

  ALTER TABLE "_pages_v" DROP CONSTRAINT "_pages_v_version_tenant_id_tenants_id_fk";

  ALTER TABLE "_pages_v" DROP CONSTRAINT "_pages_v_version_brand_logo_id_media_id_fk";

  ALTER TABLE "media" DROP CONSTRAINT "media_tenant_id_tenants_id_fk";

  DROP INDEX "pages_tenant_idx";
  DROP INDEX "pages_brand_brand_logo_idx";
  DROP INDEX "tenant_language_slug_idx";
  DROP INDEX "_pages_v_version_version_tenant_idx";
  DROP INDEX "_pages_v_version_brand_version_brand_logo_idx";
  DROP INDEX "version_tenant_version_language_version_slug_idx";
  DROP INDEX "media_tenant_idx";
  DROP INDEX "pages_slug_idx";
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "pages_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "media_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_pages_fk" FOREIGN KEY ("pages_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_pages_id_idx" ON "payload_locked_documents_rels" USING btree ("pages_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload_locked_documents_rels" USING btree ("media_id");
  CREATE UNIQUE INDEX "pages_slug_idx" ON "pages" USING btree ("slug");
  ALTER TABLE "pages" DROP COLUMN "tenant_id";
  ALTER TABLE "pages" DROP COLUMN "language";
  ALTER TABLE "pages" DROP COLUMN "brand_name";
  ALTER TABLE "pages" DROP COLUMN "brand_logo_id";
  ALTER TABLE "pages" DROP COLUMN "brand_primary_color";
  ALTER TABLE "pages" DROP COLUMN "contact_email";
  ALTER TABLE "pages" DROP COLUMN "contact_phone";
  ALTER TABLE "pages" DROP COLUMN "contact_address";
  ALTER TABLE "_pages_v" DROP COLUMN "version_tenant_id";
  ALTER TABLE "_pages_v" DROP COLUMN "version_language";
  ALTER TABLE "_pages_v" DROP COLUMN "version_brand_name";
  ALTER TABLE "_pages_v" DROP COLUMN "version_brand_logo_id";
  ALTER TABLE "_pages_v" DROP COLUMN "version_brand_primary_color";
  ALTER TABLE "_pages_v" DROP COLUMN "version_contact_email";
  ALTER TABLE "_pages_v" DROP COLUMN "version_contact_phone";
  ALTER TABLE "_pages_v" DROP COLUMN "version_contact_address";
  ALTER TABLE "media" DROP COLUMN "tenant_id";
  DROP TYPE "public"."enum_pages_language";
  DROP TYPE "public"."enum__pages_v_version_language";`)
}

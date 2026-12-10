import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_services_level" AS ENUM('group', 'service', 'subservice');
  CREATE TABLE "pages_blocks_service_catalog" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"intro" varchar,
  	"show_booking" boolean DEFAULT true,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_service_catalog" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"intro" varchar,
  	"show_booking" boolean DEFAULT true,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "services" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"tenant_id" integer NOT NULL,
  	"level" "enum_services_level" NOT NULL,
  	"parent_id" integer,
  	"price" numeric,
  	"duration_minutes" numeric,
  	"buffer_minutes" numeric DEFAULT 0,
  	"sort_order" numeric DEFAULT 0,
  	"active" boolean DEFAULT false,
  	"bookable" boolean DEFAULT false,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "services_locales" (
  	"name" varchar NOT NULL,
  	"description" varchar,
  	"id" serial PRIMARY KEY NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"_parent_id" integer NOT NULL
  );
  
  CREATE TABLE "services_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"resources_id" integer
  );
  
  DROP INDEX "resource_startTime_idx";
  ALTER TABLE "tenants" ADD COLUMN "time_zone" varchar DEFAULT 'Europe/Kyiv';
  ALTER TABLE "tenants" ADD COLUMN "currency" varchar DEFAULT 'UAH';
  ALTER TABLE "bookings" ADD COLUMN "service_snapshot_service_id" numeric;
  ALTER TABLE "bookings" ADD COLUMN "service_snapshot_name" varchar;
  ALTER TABLE "bookings" ADD COLUMN "service_snapshot_price" numeric;
  ALTER TABLE "bookings" ADD COLUMN "service_snapshot_currency" varchar;
  ALTER TABLE "bookings" ADD COLUMN "service_snapshot_duration_minutes" numeric;
  ALTER TABLE "bookings" ADD COLUMN "service_snapshot_buffer_minutes" numeric;
  ALTER TABLE "bookings" ADD COLUMN "occupied_until" timestamp(3) with time zone;
  CREATE EXTENSION IF NOT EXISTS btree_gist;
  ALTER TABLE "bookings" ADD CONSTRAINT "bookings_valid_interval"
    CHECK ("end_time" > "start_time" AND ("occupied_until" IS NULL OR "occupied_until" >= "end_time"));
  ALTER TABLE "bookings" ADD CONSTRAINT "bookings_active_resource_interval"
    EXCLUDE USING gist (
      "tenant_id" WITH =,
      "resource_id" WITH =,
      tstzrange("start_time", coalesce("occupied_until", "end_time"), '[)') WITH &&
    ) WHERE ("status" IN ('pending', 'confirmed'));
  ALTER TABLE "pages_blocks_service_catalog" ADD CONSTRAINT "pages_blocks_service_catalog_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_service_catalog" ADD CONSTRAINT "_pages_v_blocks_service_catalog_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "services" ADD CONSTRAINT "services_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "services" ADD CONSTRAINT "services_parent_id_services_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "services_locales" ADD CONSTRAINT "services_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "services_rels" ADD CONSTRAINT "services_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."services"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "services_rels" ADD CONSTRAINT "services_rels_resources_fk" FOREIGN KEY ("resources_id") REFERENCES "public"."resources"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pages_blocks_service_catalog_order_idx" ON "pages_blocks_service_catalog" USING btree ("_order");
  CREATE INDEX "pages_blocks_service_catalog_parent_id_idx" ON "pages_blocks_service_catalog" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_service_catalog_path_idx" ON "pages_blocks_service_catalog" USING btree ("_path");
  CREATE INDEX "pages_blocks_service_catalog_locale_idx" ON "pages_blocks_service_catalog" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_service_catalog_order_idx" ON "_pages_v_blocks_service_catalog" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_service_catalog_parent_id_idx" ON "_pages_v_blocks_service_catalog" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_service_catalog_path_idx" ON "_pages_v_blocks_service_catalog" USING btree ("_path");
  CREATE INDEX "_pages_v_blocks_service_catalog_locale_idx" ON "_pages_v_blocks_service_catalog" USING btree ("_locale");
  CREATE INDEX "services_tenant_idx" ON "services" USING btree ("tenant_id");
  CREATE INDEX "services_parent_idx" ON "services" USING btree ("parent_id");
  CREATE INDEX "services_updated_at_idx" ON "services" USING btree ("updated_at");
  CREATE INDEX "services_created_at_idx" ON "services" USING btree ("created_at");
  CREATE INDEX "tenant_sortOrder_idx" ON "services" USING btree ("tenant_id","sort_order");
  CREATE UNIQUE INDEX "services_locales_locale_parent_id_unique" ON "services_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "services_locales_parent_id_idx" ON "services_locales" USING btree ("_parent_id");
  CREATE INDEX "services_rels_order_idx" ON "services_rels" USING btree ("order");
  CREATE INDEX "services_rels_parent_idx" ON "services_rels" USING btree ("parent_id");
  CREATE INDEX "services_rels_path_idx" ON "services_rels" USING btree ("path");
  CREATE INDEX "services_rels_resources_id_idx" ON "services_rels" USING btree ("resources_id");
  CREATE INDEX "resource_startTime_idx" ON "bookings" USING btree ("resource_id","start_time");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "pages_blocks_service_catalog" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_blocks_service_catalog" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "services" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "services_locales" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "services_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "pages_blocks_service_catalog" CASCADE;
  DROP TABLE "_pages_v_blocks_service_catalog" CASCADE;
  DROP TABLE "services" CASCADE;
  DROP TABLE "services_locales" CASCADE;
  DROP TABLE "services_rels" CASCADE;
  DROP INDEX "resource_startTime_idx";
  CREATE UNIQUE INDEX "resource_startTime_idx" ON "bookings" USING btree ("resource_id","start_time");
  ALTER TABLE "tenants" DROP COLUMN "time_zone";
  ALTER TABLE "tenants" DROP COLUMN "currency";
  ALTER TABLE "bookings" DROP COLUMN "service_snapshot_service_id";
  ALTER TABLE "bookings" DROP COLUMN "service_snapshot_name";
  ALTER TABLE "bookings" DROP COLUMN "service_snapshot_price";
  ALTER TABLE "bookings" DROP COLUMN "service_snapshot_currency";
  ALTER TABLE "bookings" DROP COLUMN "service_snapshot_duration_minutes";
  ALTER TABLE "bookings" DROP COLUMN "service_snapshot_buffer_minutes";
  ALTER TABLE "bookings" DROP CONSTRAINT "bookings_active_resource_interval";
  ALTER TABLE "bookings" DROP CONSTRAINT "bookings_valid_interval";
  ALTER TABLE "bookings" DROP COLUMN "occupied_until";
  DROP TYPE "public"."enum_services_level";`)
}

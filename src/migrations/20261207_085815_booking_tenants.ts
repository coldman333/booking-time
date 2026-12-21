import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_users_tenants_roles" AS ENUM('tenant-admin', 'staff');
  CREATE TYPE "public"."enum_tenants_status" AS ENUM('draft', 'active', 'suspended');
  CREATE TABLE "users_tenants_roles" (
    "order" integer NOT NULL,
    "parent_id" varchar NOT NULL,
    "value" "enum_users_tenants_roles",
    "id" serial PRIMARY KEY NOT NULL
  );

  CREATE TABLE "users_tenants" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "tenant_id" integer NOT NULL
  );

  CREATE TABLE "tenants" (
    "id" serial PRIMARY KEY NOT NULL,
    "name" varchar NOT NULL,
    "slug" varchar NOT NULL,
    "status" "enum_tenants_status" DEFAULT 'draft' NOT NULL,
    "tier" varchar DEFAULT 'free',
    "max_resources" numeric DEFAULT 1 NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "users_roles" ALTER COLUMN "value" SET DATA TYPE text;
  DROP TYPE "public"."enum_users_roles";
  CREATE TYPE "public"."enum_users_roles" AS ENUM('super-admin');
  ALTER TABLE "users_roles" ALTER COLUMN "value" SET DATA TYPE "public"."enum_users_roles" USING "value"::"public"."enum_users_roles";
  DROP INDEX "customers_email_idx";
  ALTER TABLE "booking_settings" ALTER COLUMN "updated_at" SET DEFAULT now();
  ALTER TABLE "booking_settings" ALTER COLUMN "updated_at" SET NOT NULL;
  ALTER TABLE "booking_settings" ALTER COLUMN "created_at" SET DEFAULT now();
  ALTER TABLE "booking_settings" ALTER COLUMN "created_at" SET NOT NULL;
  ALTER TABLE "resources" ADD COLUMN "tenant_id" integer NOT NULL;
  ALTER TABLE "schedules" ADD COLUMN "tenant_id" integer NOT NULL;
  ALTER TABLE "bookings" ADD COLUMN "tenant_id" integer NOT NULL;
  ALTER TABLE "customers" ADD COLUMN "tenant_id" integer NOT NULL;
  ALTER TABLE "access_codes" ADD COLUMN "tenant_id" integer NOT NULL;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "tenants_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "booking_settings_id" integer;
  ALTER TABLE "booking_settings" ADD COLUMN "tenant_id" integer NOT NULL;
  ALTER TABLE "booking_settings" ADD COLUMN "notifications_enabled" boolean DEFAULT true;
  ALTER TABLE "users_tenants_roles" ADD CONSTRAINT "users_tenants_roles_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."users_tenants"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "users_tenants" ADD CONSTRAINT "users_tenants_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "users_tenants" ADD CONSTRAINT "users_tenants_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "users_tenants_roles_order_idx" ON "users_tenants_roles" USING btree ("order");
  CREATE INDEX "users_tenants_roles_parent_idx" ON "users_tenants_roles" USING btree ("parent_id");
  CREATE INDEX "users_tenants_order_idx" ON "users_tenants" USING btree ("_order");
  CREATE INDEX "users_tenants_parent_id_idx" ON "users_tenants" USING btree ("_parent_id");
  CREATE INDEX "users_tenants_tenant_idx" ON "users_tenants" USING btree ("tenant_id");
  CREATE UNIQUE INDEX "tenants_slug_idx" ON "tenants" USING btree ("slug");
  CREATE INDEX "tenants_updated_at_idx" ON "tenants" USING btree ("updated_at");
  CREATE INDEX "tenants_created_at_idx" ON "tenants" USING btree ("created_at");
  ALTER TABLE "resources" ADD CONSTRAINT "resources_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "schedules" ADD CONSTRAINT "schedules_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bookings" ADD CONSTRAINT "bookings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "customers" ADD CONSTRAINT "customers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "access_codes" ADD CONSTRAINT "access_codes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_tenants_fk" FOREIGN KEY ("tenants_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_booking_settings_fk" FOREIGN KEY ("booking_settings_id") REFERENCES "public"."booking_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "booking_settings" ADD CONSTRAINT "booking_settings_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "resources_tenant_idx" ON "resources" USING btree ("tenant_id");
  CREATE INDEX "schedules_tenant_idx" ON "schedules" USING btree ("tenant_id");
  CREATE INDEX "bookings_tenant_idx" ON "bookings" USING btree ("tenant_id");
  CREATE INDEX "customers_tenant_idx" ON "customers" USING btree ("tenant_id");
  CREATE UNIQUE INDEX "tenant_email_idx" ON "customers" USING btree ("tenant_id","email");
  CREATE INDEX "access_codes_tenant_idx" ON "access_codes" USING btree ("tenant_id");
  CREATE INDEX "payload_locked_documents_rels_tenants_id_idx" ON "payload_locked_documents_rels" USING btree ("tenants_id");
  CREATE INDEX "payload_locked_documents_rels_booking_settings_id_idx" ON "payload_locked_documents_rels" USING btree ("booking_settings_id");
  CREATE UNIQUE INDEX "booking_settings_tenant_idx" ON "booking_settings" USING btree ("tenant_id");
  CREATE INDEX "booking_settings_updated_at_idx" ON "booking_settings" USING btree ("updated_at");
  CREATE INDEX "booking_settings_created_at_idx" ON "booking_settings" USING btree ("created_at");
  CREATE INDEX "customers_email_idx" ON "customers" USING btree ("email");
  ALTER TABLE "booking_settings" DROP COLUMN "tier";
  ALTER TABLE "booking_settings" DROP COLUMN "max_resources";
  DROP TYPE "public"."enum_booking_settings_tier";`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_booking_settings_tier" AS ENUM('free', 'pro', 'enterprise');
  ALTER TYPE "public"."enum_users_roles" ADD VALUE 'admin' BEFORE 'super-admin';
  ALTER TABLE "resources" DROP CONSTRAINT "resources_tenant_id_tenants_id_fk";

  ALTER TABLE "schedules" DROP CONSTRAINT "schedules_tenant_id_tenants_id_fk";

  ALTER TABLE "bookings" DROP CONSTRAINT "bookings_tenant_id_tenants_id_fk";

  ALTER TABLE "customers" DROP CONSTRAINT "customers_tenant_id_tenants_id_fk";

  ALTER TABLE "access_codes" DROP CONSTRAINT "access_codes_tenant_id_tenants_id_fk";

  ALTER TABLE "booking_settings" DROP CONSTRAINT "booking_settings_tenant_id_tenants_id_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_tenants_fk";

  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_booking_settings_fk";

  DROP INDEX "resources_tenant_idx";
  DROP INDEX "schedules_tenant_idx";
  DROP INDEX "bookings_tenant_idx";
  DROP INDEX "customers_tenant_idx";
  DROP INDEX "tenant_email_idx";
  DROP INDEX "access_codes_tenant_idx";
  DROP INDEX "booking_settings_tenant_idx";
  DROP INDEX "booking_settings_updated_at_idx";
  DROP INDEX "booking_settings_created_at_idx";
  DROP INDEX "payload_locked_documents_rels_tenants_id_idx";
  DROP INDEX "payload_locked_documents_rels_booking_settings_id_idx";
  DROP INDEX "customers_email_idx";
  ALTER TABLE "booking_settings" ALTER COLUMN "updated_at" DROP DEFAULT;
  ALTER TABLE "booking_settings" ALTER COLUMN "updated_at" DROP NOT NULL;
  ALTER TABLE "booking_settings" ALTER COLUMN "created_at" DROP DEFAULT;
  ALTER TABLE "booking_settings" ALTER COLUMN "created_at" DROP NOT NULL;
  ALTER TABLE "booking_settings" ADD COLUMN "tier" "enum_booking_settings_tier" DEFAULT 'free' NOT NULL;
  ALTER TABLE "booking_settings" ADD COLUMN "max_resources" numeric DEFAULT 1 NOT NULL;
  CREATE UNIQUE INDEX "customers_email_idx" ON "customers" USING btree ("email");
  ALTER TABLE "resources" DROP COLUMN "tenant_id";
  ALTER TABLE "schedules" DROP COLUMN "tenant_id";
  ALTER TABLE "bookings" DROP COLUMN "tenant_id";
  ALTER TABLE "customers" DROP COLUMN "tenant_id";
  ALTER TABLE "access_codes" DROP COLUMN "tenant_id";
  ALTER TABLE "booking_settings" DROP COLUMN "tenant_id";
  ALTER TABLE "booking_settings" DROP COLUMN "notifications_enabled";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "tenants_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "booking_settings_id";
  DROP TABLE "users_tenants_roles";
  DROP TABLE "users_tenants";
  DROP TABLE "tenants";
  DROP TYPE "public"."enum_users_tenants_roles";
  DROP TYPE "public"."enum_tenants_status";`)
}

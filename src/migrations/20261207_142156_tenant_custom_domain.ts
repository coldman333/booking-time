import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TYPE "public"."enum_tenants_custom_domain_status" AS ENUM('pending', 'verified');
  ALTER TABLE "tenants" ADD COLUMN "custom_domain" varchar;
  ALTER TABLE "tenants" ADD COLUMN "custom_domain_status" "enum_tenants_custom_domain_status" DEFAULT 'pending';
  CREATE UNIQUE INDEX "tenants_custom_domain_idx" ON "tenants" USING btree ("custom_domain");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP INDEX "tenants_custom_domain_idx";
  ALTER TABLE "tenants" DROP COLUMN "custom_domain";
  ALTER TABLE "tenants" DROP COLUMN "custom_domain_status";
  DROP TYPE "public"."enum_tenants_custom_domain_status";`)
}

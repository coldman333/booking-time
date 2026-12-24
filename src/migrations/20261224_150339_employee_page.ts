import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "employee_photos" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"tenant_id" integer NOT NULL,
  	"prefix" varchar DEFAULT 'employee-photos',
  	"_objectkey" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric
  );
  
  CREATE TABLE "bookings_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"employees_id" integer
  );
  
  ALTER TABLE "employees" ADD COLUMN "photo_id" integer;
  ALTER TABLE "employee_photos" ADD CONSTRAINT "employee_photos_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "bookings_rels" ADD CONSTRAINT "bookings_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "bookings_rels" ADD CONSTRAINT "bookings_rels_employees_fk" FOREIGN KEY ("employees_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "employee_photos_tenant_idx" ON "employee_photos" USING btree ("tenant_id");
  CREATE INDEX "employee_photos_updated_at_idx" ON "employee_photos" USING btree ("updated_at");
  CREATE INDEX "employee_photos_created_at_idx" ON "employee_photos" USING btree ("created_at");
  CREATE UNIQUE INDEX "employee_photos_filename_idx" ON "employee_photos" USING btree ("filename");
  CREATE INDEX "bookings_rels_order_idx" ON "bookings_rels" USING btree ("order");
  CREATE INDEX "bookings_rels_parent_idx" ON "bookings_rels" USING btree ("parent_id");
  CREATE INDEX "bookings_rels_path_idx" ON "bookings_rels" USING btree ("path");
  CREATE INDEX "bookings_rels_employees_id_idx" ON "bookings_rels" USING btree ("employees_id");
  ALTER TABLE "employees" ADD CONSTRAINT "employees_photo_id_employee_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."employee_photos"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "employees_photo_idx" ON "employees" USING btree ("photo_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "employee_photos" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "bookings_rels" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "employee_photos" CASCADE;
  DROP TABLE "bookings_rels" CASCADE;
  ALTER TABLE "employees" DROP CONSTRAINT "employees_photo_id_employee_photos_id_fk";
  
  DROP INDEX "employees_photo_idx";
  ALTER TABLE "employees" DROP COLUMN "photo_id";`)
}

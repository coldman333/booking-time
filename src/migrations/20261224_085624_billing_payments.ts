import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_billing_payments_interval" AS ENUM('month', 'year');
  CREATE TYPE "public"."enum_billing_payments_status" AS ENUM('preparing', 'created', 'processing', 'hold', 'success', 'failure', 'reversed', 'expired');
  CREATE TABLE "billing_payments" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"tenant_id" integer NOT NULL,
  	"subscription_id" integer NOT NULL,
  	"price_id" integer NOT NULL,
  	"interval" "enum_billing_payments_interval" NOT NULL,
  	"amount" numeric NOT NULL,
  	"currency" varchar NOT NULL,
  	"rate" numeric,
  	"rate_date" timestamp(3) with time zone,
  	"hryvnia_amount" numeric NOT NULL,
  	"reference" varchar NOT NULL,
  	"invoice_id" varchar,
  	"page_url" varchar,
  	"valid_until" timestamp(3) with time zone,
  	"status" "enum_billing_payments_status" DEFAULT 'preparing' NOT NULL,
  	"provider_modified_at" timestamp(3) with time zone,
  	"applied_at" timestamp(3) with time zone,
  	"period_start" timestamp(3) with time zone,
  	"period_end" timestamp(3) with time zone,
  	"needs_review" boolean DEFAULT false,
  	"review_reason" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_subscription_id_tenant_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."tenant_subscriptions"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_price_id_billing_prices_id_fk" FOREIGN KEY ("price_id") REFERENCES "public"."billing_prices"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "billing_payments_tenant_idx" ON "billing_payments" USING btree ("tenant_id");
  CREATE INDEX "billing_payments_subscription_idx" ON "billing_payments" USING btree ("subscription_id");
  CREATE INDEX "billing_payments_price_idx" ON "billing_payments" USING btree ("price_id");
  CREATE UNIQUE INDEX "billing_payments_reference_idx" ON "billing_payments" USING btree ("reference");
  CREATE UNIQUE INDEX "billing_payments_invoice_id_idx" ON "billing_payments" USING btree ("invoice_id");
  CREATE INDEX "billing_payments_status_idx" ON "billing_payments" USING btree ("status");
  CREATE INDEX "billing_payments_needs_review_idx" ON "billing_payments" USING btree ("needs_review");
  CREATE INDEX "billing_payments_updated_at_idx" ON "billing_payments" USING btree ("updated_at");
  CREATE INDEX "billing_payments_created_at_idx" ON "billing_payments" USING btree ("created_at");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "billing_payments" CASCADE;
  DROP TYPE "public"."enum_billing_payments_interval";
  DROP TYPE "public"."enum_billing_payments_status";`)
}

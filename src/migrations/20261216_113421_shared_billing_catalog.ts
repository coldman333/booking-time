import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_billing_prices_interval" AS ENUM('month', 'year');
  CREATE TYPE "public"."enum_billing_prices_status" AS ENUM('draft', 'published', 'retired');
  CREATE TYPE "public"."enum_tenant_subscriptions_status" AS ENUM('pending', 'active', 'ended');
  CREATE TABLE "billing_plans" (
    "id" serial PRIMARY KEY NOT NULL,
    "code" varchar NOT NULL,
    "max_resources" numeric,
    "active" boolean DEFAULT false,
    "monthly_price_id" integer,
    "annual_price_id" integer,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "billing_plans_locales" (
    "name" varchar NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "_locale" "_locales" NOT NULL,
    "_parent_id" integer NOT NULL
  );

  CREATE TABLE "billing_prices" (
    "id" serial PRIMARY KEY NOT NULL,
    "name" varchar NOT NULL,
    "plan_id" integer NOT NULL,
    "amount" numeric NOT NULL,
    "currency" varchar DEFAULT 'USD' NOT NULL,
    "interval" "enum_billing_prices_interval" DEFAULT 'month' NOT NULL,
    "status" "enum_billing_prices_status" DEFAULT 'draft' NOT NULL,
    "intro_periods" numeric,
    "renewal_price_id" integer,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "tenant_subscriptions" (
    "id" serial PRIMARY KEY NOT NULL,
    "tenant_id" integer NOT NULL,
    "price_id" integer NOT NULL,
    "status" "enum_tenant_subscriptions_status" DEFAULT 'pending' NOT NULL,
    "starts_at" timestamp(3) with time zone,
    "paid_through" timestamp(3) with time zone,
    "payment_confirmed_at" timestamp(3) with time zone,
    "payment_reference" varchar,
    "discount_percent" numeric,
    "discount_periods" numeric,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "pages_blocks_pricing_cards" ADD COLUMN "billing_plan_id" integer;
  ALTER TABLE "pages_blocks_pricing" ADD COLUMN "show_annual" boolean DEFAULT true;
  ALTER TABLE "pages_blocks_pricing" ADD COLUMN "show_savings" boolean DEFAULT true;
  ALTER TABLE "_pages_v_blocks_pricing_cards" ADD COLUMN "billing_plan_id" integer;
  ALTER TABLE "_pages_v_blocks_pricing" ADD COLUMN "show_annual" boolean DEFAULT true;
  ALTER TABLE "_pages_v_blocks_pricing" ADD COLUMN "show_savings" boolean DEFAULT true;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "billing_plans_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "billing_prices_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "tenant_subscriptions_id" integer;
  ALTER TABLE "billing_plans" ADD CONSTRAINT "billing_plans_monthly_price_id_billing_prices_id_fk" FOREIGN KEY ("monthly_price_id") REFERENCES "public"."billing_prices"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "billing_plans" ADD CONSTRAINT "billing_plans_annual_price_id_billing_prices_id_fk" FOREIGN KEY ("annual_price_id") REFERENCES "public"."billing_prices"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "billing_plans_locales" ADD CONSTRAINT "billing_plans_locales_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."billing_plans"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "billing_prices" ADD CONSTRAINT "billing_prices_plan_id_billing_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."billing_plans"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "billing_prices" ADD CONSTRAINT "billing_prices_renewal_price_id_billing_prices_id_fk" FOREIGN KEY ("renewal_price_id") REFERENCES "public"."billing_prices"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "tenant_subscriptions" ADD CONSTRAINT "tenant_subscriptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "tenant_subscriptions" ADD CONSTRAINT "tenant_subscriptions_price_id_billing_prices_id_fk" FOREIGN KEY ("price_id") REFERENCES "public"."billing_prices"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "billing_plans_code_idx" ON "billing_plans" USING btree ("code");
  CREATE INDEX "billing_plans_active_idx" ON "billing_plans" USING btree ("active");
  CREATE INDEX "billing_plans_monthly_price_idx" ON "billing_plans" USING btree ("monthly_price_id");
  CREATE INDEX "billing_plans_annual_price_idx" ON "billing_plans" USING btree ("annual_price_id");
  CREATE INDEX "billing_plans_updated_at_idx" ON "billing_plans" USING btree ("updated_at");
  CREATE INDEX "billing_plans_created_at_idx" ON "billing_plans" USING btree ("created_at");
  CREATE UNIQUE INDEX "billing_plans_locales_locale_parent_id_unique" ON "billing_plans_locales" USING btree ("_locale","_parent_id");
  CREATE INDEX "billing_plans_locales_parent_id_idx" ON "billing_plans_locales" USING btree ("_parent_id");
  CREATE INDEX "billing_prices_plan_idx" ON "billing_prices" USING btree ("plan_id");
  CREATE INDEX "billing_prices_status_idx" ON "billing_prices" USING btree ("status");
  CREATE INDEX "billing_prices_renewal_price_idx" ON "billing_prices" USING btree ("renewal_price_id");
  CREATE INDEX "billing_prices_updated_at_idx" ON "billing_prices" USING btree ("updated_at");
  CREATE INDEX "billing_prices_created_at_idx" ON "billing_prices" USING btree ("created_at");
  CREATE INDEX "tenant_subscriptions_tenant_idx" ON "tenant_subscriptions" USING btree ("tenant_id");
  CREATE INDEX "tenant_subscriptions_price_idx" ON "tenant_subscriptions" USING btree ("price_id");
  CREATE INDEX "tenant_subscriptions_updated_at_idx" ON "tenant_subscriptions" USING btree ("updated_at");
  CREATE INDEX "tenant_subscriptions_created_at_idx" ON "tenant_subscriptions" USING btree ("created_at");
  ALTER TABLE "pages_blocks_pricing_cards" ADD CONSTRAINT "pages_blocks_pricing_cards_billing_plan_id_billing_plans_id_fk" FOREIGN KEY ("billing_plan_id") REFERENCES "public"."billing_plans"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_pricing_cards" ADD CONSTRAINT "_pages_v_blocks_pricing_cards_billing_plan_id_billi_6c549a90_fk" FOREIGN KEY ("billing_plan_id") REFERENCES "public"."billing_plans"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_billing_plans_fk" FOREIGN KEY ("billing_plans_id") REFERENCES "public"."billing_plans"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_billing_prices_fk" FOREIGN KEY ("billing_prices_id") REFERENCES "public"."billing_prices"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_tenant_subscriptions_fk" FOREIGN KEY ("tenant_subscriptions_id") REFERENCES "public"."tenant_subscriptions"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pages_blocks_pricing_cards_billing_plan_idx" ON "pages_blocks_pricing_cards" USING btree ("billing_plan_id");
  CREATE INDEX "_pages_v_blocks_pricing_cards_billing_plan_idx" ON "_pages_v_blocks_pricing_cards" USING btree ("billing_plan_id");
  CREATE INDEX "payload_locked_documents_rels_billing_plans_id_idx" ON "payload_locked_documents_rels" USING btree ("billing_plans_id");
  CREATE INDEX "payload_locked_documents_rels_billing_prices_id_idx" ON "payload_locked_documents_rels" USING btree ("billing_prices_id");
  CREATE INDEX "payload_locked_documents_rels_tenant_subscriptions_id_idx" ON "payload_locked_documents_rels" USING btree ("tenant_subscriptions_id");`)

  await db.execute(sql`
    CREATE UNIQUE INDEX tenant_subscriptions_one_active_per_tenant
      ON tenant_subscriptions (tenant_id) WHERE status = 'active';

    -- The Booking landing is the canonical legacy offer when several pages contain Pricing.
    CREATE TEMP TABLE legacy_billing_catalog ON COMMIT DROP AS
    SELECT DISTINCT ON (offer.code) offer.code, offer.amount, offer.renewal, offer.max_resources,
      coalesce(page.public_offer_currency::text, 'USD') AS currency
    FROM pages page
    CROSS JOIN LATERAL (VALUES
      ('standard', page.public_offer_standard_monthly_price, page.public_offer_standard_renewal_monthly_price, page.public_offer_standard_max_zones),
      ('premium', page.public_offer_premium_monthly_price, page.public_offer_premium_renewal_monthly_price, page.public_offer_premium_max_zones)
    ) AS offer(code, amount, renewal, max_resources)
    WHERE page.tenant_id IS NULL AND offer.amount IS NOT NULL
      AND EXISTS (SELECT 1 FROM pages_blocks_pricing block WHERE block._parent_id = page.id)
    ORDER BY offer.code, (page.slug = 'booking') DESC, page.id;

    INSERT INTO billing_plans (code, max_resources, active)
    SELECT candidate.code, legacy.max_resources, legacy.code IS NOT NULL
    FROM (VALUES ('standard'), ('premium')) candidate(code)
    LEFT JOIN legacy_billing_catalog legacy USING (code)
    WHERE legacy.code IS NOT NULL
      OR EXISTS (SELECT 1 FROM pages_blocks_pricing_cards card WHERE card.plan::text = candidate.code)
      OR EXISTS (SELECT 1 FROM _pages_v_blocks_pricing_cards card WHERE card.plan::text = candidate.code);

    INSERT INTO billing_plans_locales (_parent_id, _locale, name)
    SELECT plan.id, locale::"_locales", initcap(plan.code)
    FROM billing_plans plan CROSS JOIN (VALUES ('uk'), ('en')) locales(locale);

    INSERT INTO billing_prices (name, plan_id, amount, currency, interval, status)
    SELECT initcap(plan.code) || ' · monthly renewal', plan.id, legacy.renewal * 100, legacy.currency, 'month', 'published'
    FROM legacy_billing_catalog legacy JOIN billing_plans plan USING (code)
    WHERE legacy.renewal IS NOT NULL;

    WITH starting_prices AS (
      INSERT INTO billing_prices (name, plan_id, amount, currency, interval, status, intro_periods, renewal_price_id)
      SELECT initcap(plan.code) || ' · monthly', plan.id, legacy.amount * 100, legacy.currency, 'month', 'published',
        CASE WHEN renewal.id IS NOT NULL THEN 12 END, renewal.id
      FROM legacy_billing_catalog legacy JOIN billing_plans plan USING (code)
      LEFT JOIN billing_prices renewal ON renewal.plan_id = plan.id
      RETURNING id, plan_id
    )
    UPDATE billing_plans plan SET monthly_price_id = starting_prices.id
    FROM starting_prices WHERE plan.id = starting_prices.plan_id;

    UPDATE pages_blocks_pricing_cards card SET billing_plan_id = plan.id
    FROM billing_plans plan WHERE card.plan::text = plan.code;
    UPDATE _pages_v_blocks_pricing_cards card SET billing_plan_id = plan.id
    FROM billing_plans plan WHERE card.plan::text = plan.code;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "pages_blocks_pricing_cards" DROP COLUMN "billing_plan_id";
  ALTER TABLE "pages_blocks_pricing" DROP COLUMN "show_annual";
  ALTER TABLE "pages_blocks_pricing" DROP COLUMN "show_savings";
  ALTER TABLE "_pages_v_blocks_pricing_cards" DROP COLUMN "billing_plan_id";
  ALTER TABLE "_pages_v_blocks_pricing" DROP COLUMN "show_annual";
  ALTER TABLE "_pages_v_blocks_pricing" DROP COLUMN "show_savings";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "billing_plans_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "billing_prices_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "tenant_subscriptions_id";
  DROP TABLE "billing_plans", "billing_plans_locales", "billing_prices", "tenant_subscriptions";
  DROP TYPE "public"."enum_billing_prices_interval";
  DROP TYPE "public"."enum_billing_prices_status";
  DROP TYPE "public"."enum_tenant_subscriptions_status";`)
}

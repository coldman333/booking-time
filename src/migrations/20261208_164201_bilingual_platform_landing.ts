import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_pages_blocks_pricing_cards_plan" AS ENUM('standard', 'premium');
  CREATE TYPE "public"."enum_pages_english_hero_links_link_type" AS ENUM('reference', 'custom');
  CREATE TYPE "public"."enum_pages_english_hero_links_link_appearance" AS ENUM('default', 'outline');
  CREATE TYPE "public"."enum_pages_public_offer_currency" AS ENUM('USD', 'EUR', 'UAH');
  CREATE TYPE "public"."enum_pages_english_hero_type" AS ENUM('none', 'highImpact', 'mediumImpact', 'lowImpact');
  CREATE TYPE "public"."enum__pages_v_blocks_pricing_cards_plan" AS ENUM('standard', 'premium');
  CREATE TYPE "public"."enum__pages_v_version_english_hero_links_link_type" AS ENUM('reference', 'custom');
  CREATE TYPE "public"."enum__pages_v_version_english_hero_links_link_appearance" AS ENUM('default', 'outline');
  CREATE TYPE "public"."enum__pages_v_version_public_offer_currency" AS ENUM('USD', 'EUR', 'UAH');
  CREATE TYPE "public"."enum__pages_v_version_english_hero_type" AS ENUM('none', 'highImpact', 'mediumImpact', 'lowImpact');
  CREATE TABLE "pages_blocks_faq_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question" varchar,
  	"answer" varchar
  );
  
  CREATE TABLE "pages_blocks_faq" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "pages_blocks_pricing_cards_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar
  );
  
  CREATE TABLE "pages_blocks_pricing_cards" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"plan" "enum_pages_blocks_pricing_cards_plan",
  	"title" varchar,
  	"description" varchar,
  	"button_label" varchar
  );
  
  CREATE TABLE "pages_blocks_pricing" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"description" varchar,
  	"block_name" varchar
  );
  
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
  
  CREATE TABLE "_pages_v_blocks_faq_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"question" varchar,
  	"answer" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_faq" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_pricing_cards_features" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"text" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_pricing_cards" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"plan" "enum__pages_v_blocks_pricing_cards_plan",
  	"title" varchar,
  	"description" varchar,
  	"button_label" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_pricing" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"heading" varchar,
  	"description" varchar,
  	"_uuid" varchar,
  	"block_name" varchar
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
  
  ALTER TABLE "pages" ADD COLUMN "public_offer_currency" "enum_pages_public_offer_currency" DEFAULT 'USD';
  ALTER TABLE "pages" ADD COLUMN "public_offer_standard_monthly_price" numeric;
  ALTER TABLE "pages" ADD COLUMN "public_offer_standard_renewal_monthly_price" numeric;
  ALTER TABLE "pages" ADD COLUMN "public_offer_standard_max_zones" numeric;
  ALTER TABLE "pages" ADD COLUMN "public_offer_premium_monthly_price" numeric;
  ALTER TABLE "pages" ADD COLUMN "public_offer_premium_renewal_monthly_price" numeric;
  ALTER TABLE "pages" ADD COLUMN "public_offer_premium_max_zones" numeric;
  ALTER TABLE "pages" ADD COLUMN "english_title" varchar;
  ALTER TABLE "pages" ADD COLUMN "english_hero_type" "enum_pages_english_hero_type" DEFAULT 'lowImpact';
  ALTER TABLE "pages" ADD COLUMN "english_hero_rich_text" jsonb;
  ALTER TABLE "pages" ADD COLUMN "english_hero_media_id" integer;
  ALTER TABLE "pages" ADD COLUMN "english_meta_title" varchar;
  ALTER TABLE "pages" ADD COLUMN "english_meta_description" varchar;
  ALTER TABLE "pages" ADD COLUMN "english_meta_image_id" integer;
  ALTER TABLE "_pages_v" ADD COLUMN "version_public_offer_currency" "enum__pages_v_version_public_offer_currency" DEFAULT 'USD';
  ALTER TABLE "_pages_v" ADD COLUMN "version_public_offer_standard_monthly_price" numeric;
  ALTER TABLE "_pages_v" ADD COLUMN "version_public_offer_standard_renewal_monthly_price" numeric;
  ALTER TABLE "_pages_v" ADD COLUMN "version_public_offer_standard_max_zones" numeric;
  ALTER TABLE "_pages_v" ADD COLUMN "version_public_offer_premium_monthly_price" numeric;
  ALTER TABLE "_pages_v" ADD COLUMN "version_public_offer_premium_renewal_monthly_price" numeric;
  ALTER TABLE "_pages_v" ADD COLUMN "version_public_offer_premium_max_zones" numeric;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_title" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_hero_type" "enum__pages_v_version_english_hero_type" DEFAULT 'lowImpact';
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_hero_rich_text" jsonb;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_hero_media_id" integer;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_meta_title" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_meta_description" varchar;
  ALTER TABLE "_pages_v" ADD COLUMN "version_english_meta_image_id" integer;
  ALTER TABLE "pages_blocks_faq_items" ADD CONSTRAINT "pages_blocks_faq_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages_blocks_faq"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_blocks_faq" ADD CONSTRAINT "pages_blocks_faq_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_blocks_pricing_cards_features" ADD CONSTRAINT "pages_blocks_pricing_cards_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages_blocks_pricing_cards"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_blocks_pricing_cards" ADD CONSTRAINT "pages_blocks_pricing_cards_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages_blocks_pricing"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_blocks_pricing" ADD CONSTRAINT "pages_blocks_pricing_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_english_hero_links" ADD CONSTRAINT "pages_english_hero_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_faq_items" ADD CONSTRAINT "_pages_v_blocks_faq_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v_blocks_faq"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_faq" ADD CONSTRAINT "_pages_v_blocks_faq_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_pricing_cards_features" ADD CONSTRAINT "_pages_v_blocks_pricing_cards_features_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v_blocks_pricing_cards"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_pricing_cards" ADD CONSTRAINT "_pages_v_blocks_pricing_cards_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v_blocks_pricing"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_pricing" ADD CONSTRAINT "_pages_v_blocks_pricing_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_version_english_hero_links" ADD CONSTRAINT "_pages_v_version_english_hero_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pages_blocks_faq_items_order_idx" ON "pages_blocks_faq_items" USING btree ("_order");
  CREATE INDEX "pages_blocks_faq_items_parent_id_idx" ON "pages_blocks_faq_items" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_faq_order_idx" ON "pages_blocks_faq" USING btree ("_order");
  CREATE INDEX "pages_blocks_faq_parent_id_idx" ON "pages_blocks_faq" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_faq_path_idx" ON "pages_blocks_faq" USING btree ("_path");
  CREATE INDEX "pages_blocks_pricing_cards_features_order_idx" ON "pages_blocks_pricing_cards_features" USING btree ("_order");
  CREATE INDEX "pages_blocks_pricing_cards_features_parent_id_idx" ON "pages_blocks_pricing_cards_features" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_pricing_cards_order_idx" ON "pages_blocks_pricing_cards" USING btree ("_order");
  CREATE INDEX "pages_blocks_pricing_cards_parent_id_idx" ON "pages_blocks_pricing_cards" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_pricing_order_idx" ON "pages_blocks_pricing" USING btree ("_order");
  CREATE INDEX "pages_blocks_pricing_parent_id_idx" ON "pages_blocks_pricing" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_pricing_path_idx" ON "pages_blocks_pricing" USING btree ("_path");
  CREATE INDEX "pages_english_hero_links_order_idx" ON "pages_english_hero_links" USING btree ("_order");
  CREATE INDEX "pages_english_hero_links_parent_id_idx" ON "pages_english_hero_links" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_faq_items_order_idx" ON "_pages_v_blocks_faq_items" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_faq_items_parent_id_idx" ON "_pages_v_blocks_faq_items" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_faq_order_idx" ON "_pages_v_blocks_faq" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_faq_parent_id_idx" ON "_pages_v_blocks_faq" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_faq_path_idx" ON "_pages_v_blocks_faq" USING btree ("_path");
  CREATE INDEX "_pages_v_blocks_pricing_cards_features_order_idx" ON "_pages_v_blocks_pricing_cards_features" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_pricing_cards_features_parent_id_idx" ON "_pages_v_blocks_pricing_cards_features" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_pricing_cards_order_idx" ON "_pages_v_blocks_pricing_cards" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_pricing_cards_parent_id_idx" ON "_pages_v_blocks_pricing_cards" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_pricing_order_idx" ON "_pages_v_blocks_pricing" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_pricing_parent_id_idx" ON "_pages_v_blocks_pricing" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_pricing_path_idx" ON "_pages_v_blocks_pricing" USING btree ("_path");
  CREATE INDEX "_pages_v_version_english_hero_links_order_idx" ON "_pages_v_version_english_hero_links" USING btree ("_order");
  CREATE INDEX "_pages_v_version_english_hero_links_parent_id_idx" ON "_pages_v_version_english_hero_links" USING btree ("_parent_id");
  ALTER TABLE "pages" ADD CONSTRAINT "pages_english_hero_media_id_media_id_fk" FOREIGN KEY ("english_hero_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages" ADD CONSTRAINT "pages_english_meta_image_id_media_id_fk" FOREIGN KEY ("english_meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_english_hero_media_id_media_id_fk" FOREIGN KEY ("version_english_hero_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v" ADD CONSTRAINT "_pages_v_version_english_meta_image_id_media_id_fk" FOREIGN KEY ("version_english_meta_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "pages_english_hero_english_hero_media_idx" ON "pages" USING btree ("english_hero_media_id");
  CREATE INDEX "pages_english_meta_english_meta_image_idx" ON "pages" USING btree ("english_meta_image_id");
  CREATE INDEX "_pages_v_version_english_hero_version_english_hero_media_idx" ON "_pages_v" USING btree ("version_english_hero_media_id");
  CREATE INDEX "_pages_v_version_english_meta_version_english_meta_image_idx" ON "_pages_v" USING btree ("version_english_meta_image_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "pages_blocks_faq_items" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_blocks_faq" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_blocks_pricing_cards_features" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_blocks_pricing_cards" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_blocks_pricing" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "pages_english_hero_links" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_blocks_faq_items" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_blocks_faq" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_blocks_pricing_cards_features" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_blocks_pricing_cards" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_blocks_pricing" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_pages_v_version_english_hero_links" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "pages_blocks_faq_items" CASCADE;
  DROP TABLE "pages_blocks_faq" CASCADE;
  DROP TABLE "pages_blocks_pricing_cards_features" CASCADE;
  DROP TABLE "pages_blocks_pricing_cards" CASCADE;
  DROP TABLE "pages_blocks_pricing" CASCADE;
  DROP TABLE "pages_english_hero_links" CASCADE;
  DROP TABLE "_pages_v_blocks_faq_items" CASCADE;
  DROP TABLE "_pages_v_blocks_faq" CASCADE;
  DROP TABLE "_pages_v_blocks_pricing_cards_features" CASCADE;
  DROP TABLE "_pages_v_blocks_pricing_cards" CASCADE;
  DROP TABLE "_pages_v_blocks_pricing" CASCADE;
  DROP TABLE "_pages_v_version_english_hero_links" CASCADE;
  ALTER TABLE "pages" DROP CONSTRAINT "pages_english_hero_media_id_media_id_fk";
  
  ALTER TABLE "pages" DROP CONSTRAINT "pages_english_meta_image_id_media_id_fk";
  
  ALTER TABLE "_pages_v" DROP CONSTRAINT "_pages_v_version_english_hero_media_id_media_id_fk";
  
  ALTER TABLE "_pages_v" DROP CONSTRAINT "_pages_v_version_english_meta_image_id_media_id_fk";
  
  DROP INDEX "pages_english_hero_english_hero_media_idx";
  DROP INDEX "pages_english_meta_english_meta_image_idx";
  DROP INDEX "_pages_v_version_english_hero_version_english_hero_media_idx";
  DROP INDEX "_pages_v_version_english_meta_version_english_meta_image_idx";
  ALTER TABLE "pages" DROP COLUMN "public_offer_currency";
  ALTER TABLE "pages" DROP COLUMN "public_offer_standard_monthly_price";
  ALTER TABLE "pages" DROP COLUMN "public_offer_standard_renewal_monthly_price";
  ALTER TABLE "pages" DROP COLUMN "public_offer_standard_max_zones";
  ALTER TABLE "pages" DROP COLUMN "public_offer_premium_monthly_price";
  ALTER TABLE "pages" DROP COLUMN "public_offer_premium_renewal_monthly_price";
  ALTER TABLE "pages" DROP COLUMN "public_offer_premium_max_zones";
  ALTER TABLE "pages" DROP COLUMN "english_title";
  ALTER TABLE "pages" DROP COLUMN "english_hero_type";
  ALTER TABLE "pages" DROP COLUMN "english_hero_rich_text";
  ALTER TABLE "pages" DROP COLUMN "english_hero_media_id";
  ALTER TABLE "pages" DROP COLUMN "english_meta_title";
  ALTER TABLE "pages" DROP COLUMN "english_meta_description";
  ALTER TABLE "pages" DROP COLUMN "english_meta_image_id";
  ALTER TABLE "_pages_v" DROP COLUMN "version_public_offer_currency";
  ALTER TABLE "_pages_v" DROP COLUMN "version_public_offer_standard_monthly_price";
  ALTER TABLE "_pages_v" DROP COLUMN "version_public_offer_standard_renewal_monthly_price";
  ALTER TABLE "_pages_v" DROP COLUMN "version_public_offer_standard_max_zones";
  ALTER TABLE "_pages_v" DROP COLUMN "version_public_offer_premium_monthly_price";
  ALTER TABLE "_pages_v" DROP COLUMN "version_public_offer_premium_renewal_monthly_price";
  ALTER TABLE "_pages_v" DROP COLUMN "version_public_offer_premium_max_zones";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_title";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_hero_type";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_hero_rich_text";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_hero_media_id";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_meta_title";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_meta_description";
  ALTER TABLE "_pages_v" DROP COLUMN "version_english_meta_image_id";
  DROP TYPE "public"."enum_pages_blocks_pricing_cards_plan";
  DROP TYPE "public"."enum_pages_english_hero_links_link_type";
  DROP TYPE "public"."enum_pages_english_hero_links_link_appearance";
  DROP TYPE "public"."enum_pages_public_offer_currency";
  DROP TYPE "public"."enum_pages_english_hero_type";
  DROP TYPE "public"."enum__pages_v_blocks_pricing_cards_plan";
  DROP TYPE "public"."enum__pages_v_version_english_hero_links_link_type";
  DROP TYPE "public"."enum__pages_v_version_english_hero_links_link_appearance";
  DROP TYPE "public"."enum__pages_v_version_public_offer_currency";
  DROP TYPE "public"."enum__pages_v_version_english_hero_type";`)
}

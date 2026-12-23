import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_pages_blocks_demos_cards_icon" AS ENUM('garage', 'tire', 'barber', 'beauty', 'spa', 'pet', 'clinic', 'local', 'calendar', 'dashboard', 'confirmation', 'email', 'telegram', 'phone', 'calendarSync', 'rules', 'zones');
  CREATE TYPE "public"."enum__pages_v_blocks_demos_cards_icon" AS ENUM('garage', 'tire', 'barber', 'beauty', 'spa', 'pet', 'clinic', 'local', 'calendar', 'dashboard', 'confirmation', 'email', 'telegram', 'phone', 'calendarSync', 'rules', 'zones');
  CREATE TABLE "pages_blocks_demos_cards" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"description" varchar,
  	"image_id" integer,
  	"icon" "enum_pages_blocks_demos_cards_icon",
  	"url" varchar,
  	"button_label" varchar
  );
  
  CREATE TABLE "pages_blocks_demos" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"heading" varchar,
  	"description" varchar,
  	"block_name" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_demos_cards" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"description" varchar,
  	"image_id" integer,
  	"icon" "enum__pages_v_blocks_demos_cards_icon",
  	"url" varchar,
  	"button_label" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_pages_v_blocks_demos" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"_path" text NOT NULL,
  	"_locale" "_locales" NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"heading" varchar,
  	"description" varchar,
  	"_uuid" varchar,
  	"block_name" varchar
  );
  
  ALTER TABLE "pages_blocks_demos_cards" ADD CONSTRAINT "pages_blocks_demos_cards_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "pages_blocks_demos_cards" ADD CONSTRAINT "pages_blocks_demos_cards_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages_blocks_demos"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "pages_blocks_demos" ADD CONSTRAINT "pages_blocks_demos_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_demos_cards" ADD CONSTRAINT "_pages_v_blocks_demos_cards_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_demos_cards" ADD CONSTRAINT "_pages_v_blocks_demos_cards_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v_blocks_demos"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_pages_v_blocks_demos" ADD CONSTRAINT "_pages_v_blocks_demos_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "pages_blocks_demos_cards_order_idx" ON "pages_blocks_demos_cards" USING btree ("_order");
  CREATE INDEX "pages_blocks_demos_cards_parent_id_idx" ON "pages_blocks_demos_cards" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_demos_cards_locale_idx" ON "pages_blocks_demos_cards" USING btree ("_locale");
  CREATE INDEX "pages_blocks_demos_cards_image_idx" ON "pages_blocks_demos_cards" USING btree ("image_id");
  CREATE INDEX "pages_blocks_demos_order_idx" ON "pages_blocks_demos" USING btree ("_order");
  CREATE INDEX "pages_blocks_demos_parent_id_idx" ON "pages_blocks_demos" USING btree ("_parent_id");
  CREATE INDEX "pages_blocks_demos_path_idx" ON "pages_blocks_demos" USING btree ("_path");
  CREATE INDEX "pages_blocks_demos_locale_idx" ON "pages_blocks_demos" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_demos_cards_order_idx" ON "_pages_v_blocks_demos_cards" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_demos_cards_parent_id_idx" ON "_pages_v_blocks_demos_cards" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_demos_cards_locale_idx" ON "_pages_v_blocks_demos_cards" USING btree ("_locale");
  CREATE INDEX "_pages_v_blocks_demos_cards_image_idx" ON "_pages_v_blocks_demos_cards" USING btree ("image_id");
  CREATE INDEX "_pages_v_blocks_demos_order_idx" ON "_pages_v_blocks_demos" USING btree ("_order");
  CREATE INDEX "_pages_v_blocks_demos_parent_id_idx" ON "_pages_v_blocks_demos" USING btree ("_parent_id");
  CREATE INDEX "_pages_v_blocks_demos_path_idx" ON "_pages_v_blocks_demos" USING btree ("_path");
  CREATE INDEX "_pages_v_blocks_demos_locale_idx" ON "_pages_v_blocks_demos" USING btree ("_locale");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "pages_blocks_demos_cards" CASCADE;
  DROP TABLE "pages_blocks_demos" CASCADE;
  DROP TABLE "_pages_v_blocks_demos_cards" CASCADE;
  DROP TABLE "_pages_v_blocks_demos" CASCADE;
  DROP TYPE "public"."enum_pages_blocks_demos_cards_icon";
  DROP TYPE "public"."enum__pages_v_blocks_demos_cards_icon";`)
}

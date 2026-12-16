import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-postgres'

async function backfillCatalogs(db: MigrateUpArgs['db'], version: boolean) {
  const blockTable = sql.identifier(version ? '_pages_v_blocks_service_catalog' : 'pages_blocks_service_catalog')
  const pageTable = sql.identifier(version ? '_pages_v' : 'pages')
  const tenantColumn = sql.identifier(version ? 'version_tenant_id' : 'tenant_id')
  const groupTable = sql.identifier(version ? '_service_catalog_groups_v' : 'service_catalog_groups')
  const itemTable = sql.identifier(version ? '_service_catalog_items_v' : 'service_catalog_items')
  const subitemTable = sql.identifier(version ? '_service_catalog_subitems_v' : 'service_catalog_subitems')
  const storedKey = sql.identifier(version ? '_uuid' : 'id')
  const blockKey = version ? sql`coalesce(block._uuid, block.id::text)` : sql`block.id`
  const { rows: currencies } = await db.execute<{ code: string }>(sql`
    SELECT DISTINCT coalesce(currency, 'UAH') AS code FROM tenants
  `)
  if (!currencies.length) return

  const scales = sql.join(currencies.map(({ code }) => {
    const digits = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits ?? 2
    return sql`(${code}::text, ${10 ** digits}::numeric)`
  }), sql`, `)

  // Existing blocks displayed the active organization catalog. Materialize that
  // same selection in each locale and version without republishing the page.
  await db.execute(sql`
    WITH scales(code, factor) AS (VALUES ${scales}),
    blocks AS (
      SELECT block.id, block._locale, ${blockKey} AS block_key, page.${tenantColumn} AS tenant_id, scales.factor
      FROM ${blockTable} block
      JOIN ${pageTable} page ON page.id = block._parent_id
      JOIN tenants ON tenants.id = page.${tenantColumn}
      JOIN scales ON scales.code = coalesce(tenants.currency, 'UAH')
    ),
    group_rows AS (
      SELECT blocks.*, service.id AS service_id,
        left(md5(blocks.block_key || ':g:' || service.id), 24) AS row_key,
        row_number() OVER (PARTITION BY blocks.id ORDER BY service.sort_order, service.id) AS position,
        name.name, CASE WHEN service.price > 0 THEN service.price / blocks.factor END AS price
      FROM blocks
      JOIN services service ON service.tenant_id = blocks.tenant_id AND service.active AND service.level = 'group'
      JOIN LATERAL (
        SELECT localized.name FROM services_locales localized
        WHERE localized._parent_id = service.id
        ORDER BY (localized._locale = blocks._locale) DESC, (localized._locale = 'uk') DESC
        LIMIT 1
      ) name ON true
    ),
    inserted_groups AS (
      INSERT INTO ${groupTable} (_parent_id, _locale, _order, ${storedKey}, name, service_id, price)
      SELECT id, _locale, position, row_key, name, service_id, price FROM group_rows
      RETURNING id, _parent_id, ${storedKey} AS row_key
    ),
    item_rows AS (
      SELECT inserted_groups.id AS group_id, group_rows._locale, group_rows.tenant_id, group_rows.factor, service.id AS service_id,
        left(md5(group_rows.row_key || ':s:' || service.id), 24) AS row_key,
        row_number() OVER (PARTITION BY inserted_groups.id ORDER BY service.sort_order, service.id) AS position,
        CASE WHEN service.price > 0 THEN service.price / group_rows.factor END AS price
      FROM group_rows
      JOIN inserted_groups ON inserted_groups._parent_id = group_rows.id AND inserted_groups.row_key = group_rows.row_key
      JOIN services service ON service.parent_id = group_rows.service_id AND service.tenant_id = group_rows.tenant_id
        AND service.active AND service.level = 'service'
    ),
    inserted_items AS (
      INSERT INTO ${itemTable} (_parent_id, _locale, _order, ${storedKey}, service_id, price)
      SELECT group_id, _locale, position, row_key, service_id, price FROM item_rows
      RETURNING id, _parent_id, ${storedKey} AS row_key
    )
    INSERT INTO ${subitemTable} (_parent_id, _locale, _order, ${storedKey}, service_id, price)
    SELECT inserted_items.id, item_rows._locale,
      row_number() OVER (PARTITION BY inserted_items.id ORDER BY service.sort_order, service.id),
      left(md5(item_rows.row_key || ':sub:' || service.id), 24), service.id,
      CASE WHEN service.price > 0 THEN service.price / item_rows.factor END
    FROM item_rows
    JOIN inserted_items ON inserted_items._parent_id = item_rows.group_id AND inserted_items.row_key = item_rows.row_key
    JOIN services service ON service.parent_id = item_rows.service_id AND service.tenant_id = item_rows.tenant_id
      AND service.active AND service.level = 'subservice';
  `)
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "service_catalog_subitems" (
    "_order" integer NOT NULL,
    "_parent_id" varchar NOT NULL,
    "_locale" "_locales" NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "service_id" integer,
    "price" numeric
  );

  CREATE TABLE "service_catalog_items" (
    "_order" integer NOT NULL,
    "_parent_id" varchar NOT NULL,
    "_locale" "_locales" NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "service_id" integer,
    "price" numeric
  );

  CREATE TABLE "service_catalog_groups" (
    "_order" integer NOT NULL,
    "_parent_id" varchar NOT NULL,
    "_locale" "_locales" NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "name" varchar,
    "service_id" integer,
    "price" numeric
  );

  CREATE TABLE "_service_catalog_subitems_v" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "_locale" "_locales" NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "service_id" integer,
    "price" numeric,
    "_uuid" varchar
  );

  CREATE TABLE "_service_catalog_items_v" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "_locale" "_locales" NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "service_id" integer,
    "price" numeric,
    "_uuid" varchar
  );

  CREATE TABLE "_service_catalog_groups_v" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "_locale" "_locales" NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "name" varchar,
    "service_id" integer,
    "price" numeric,
    "_uuid" varchar
  );

  ALTER TABLE "service_catalog_subitems" ADD CONSTRAINT "service_catalog_subitems_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "service_catalog_subitems" ADD CONSTRAINT "service_catalog_subitems_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."service_catalog_items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "service_catalog_items" ADD CONSTRAINT "service_catalog_items_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "service_catalog_items" ADD CONSTRAINT "service_catalog_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."service_catalog_groups"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "service_catalog_groups" ADD CONSTRAINT "service_catalog_groups_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "service_catalog_groups" ADD CONSTRAINT "service_catalog_groups_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."pages_blocks_service_catalog"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_service_catalog_subitems_v" ADD CONSTRAINT "_service_catalog_subitems_v_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_service_catalog_subitems_v" ADD CONSTRAINT "_service_catalog_subitems_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_service_catalog_items_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_service_catalog_items_v" ADD CONSTRAINT "_service_catalog_items_v_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_service_catalog_items_v" ADD CONSTRAINT "_service_catalog_items_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_service_catalog_groups_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_service_catalog_groups_v" ADD CONSTRAINT "_service_catalog_groups_v_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_service_catalog_groups_v" ADD CONSTRAINT "_service_catalog_groups_v_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_pages_v_blocks_service_catalog"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "service_catalog_subitems_order_idx" ON "service_catalog_subitems" USING btree ("_order");
  CREATE INDEX "service_catalog_subitems_parent_id_idx" ON "service_catalog_subitems" USING btree ("_parent_id");
  CREATE INDEX "service_catalog_subitems_locale_idx" ON "service_catalog_subitems" USING btree ("_locale");
  CREATE INDEX "service_catalog_subitems_service_idx" ON "service_catalog_subitems" USING btree ("service_id");
  CREATE INDEX "service_catalog_items_order_idx" ON "service_catalog_items" USING btree ("_order");
  CREATE INDEX "service_catalog_items_parent_id_idx" ON "service_catalog_items" USING btree ("_parent_id");
  CREATE INDEX "service_catalog_items_locale_idx" ON "service_catalog_items" USING btree ("_locale");
  CREATE INDEX "service_catalog_items_service_idx" ON "service_catalog_items" USING btree ("service_id");
  CREATE INDEX "service_catalog_groups_order_idx" ON "service_catalog_groups" USING btree ("_order");
  CREATE INDEX "service_catalog_groups_parent_id_idx" ON "service_catalog_groups" USING btree ("_parent_id");
  CREATE INDEX "service_catalog_groups_locale_idx" ON "service_catalog_groups" USING btree ("_locale");
  CREATE INDEX "service_catalog_groups_service_idx" ON "service_catalog_groups" USING btree ("service_id");
  CREATE INDEX "_service_catalog_subitems_v_order_idx" ON "_service_catalog_subitems_v" USING btree ("_order");
  CREATE INDEX "_service_catalog_subitems_v_parent_id_idx" ON "_service_catalog_subitems_v" USING btree ("_parent_id");
  CREATE INDEX "_service_catalog_subitems_v_locale_idx" ON "_service_catalog_subitems_v" USING btree ("_locale");
  CREATE INDEX "_service_catalog_subitems_v_service_idx" ON "_service_catalog_subitems_v" USING btree ("service_id");
  CREATE INDEX "_service_catalog_items_v_order_idx" ON "_service_catalog_items_v" USING btree ("_order");
  CREATE INDEX "_service_catalog_items_v_parent_id_idx" ON "_service_catalog_items_v" USING btree ("_parent_id");
  CREATE INDEX "_service_catalog_items_v_locale_idx" ON "_service_catalog_items_v" USING btree ("_locale");
  CREATE INDEX "_service_catalog_items_v_service_idx" ON "_service_catalog_items_v" USING btree ("service_id");
  CREATE INDEX "_service_catalog_groups_v_order_idx" ON "_service_catalog_groups_v" USING btree ("_order");
  CREATE INDEX "_service_catalog_groups_v_parent_id_idx" ON "_service_catalog_groups_v" USING btree ("_parent_id");
  CREATE INDEX "_service_catalog_groups_v_locale_idx" ON "_service_catalog_groups_v" USING btree ("_locale");
  CREATE INDEX "_service_catalog_groups_v_service_idx" ON "_service_catalog_groups_v" USING btree ("service_id");`)
  await backfillCatalogs(db, false)
  await backfillCatalogs(db, true)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "service_catalog_subitems" CASCADE;
  DROP TABLE "service_catalog_items" CASCADE;
  DROP TABLE "service_catalog_groups" CASCADE;
  DROP TABLE "_service_catalog_subitems_v" CASCADE;
  DROP TABLE "_service_catalog_items_v" CASCADE;
  DROP TABLE "_service_catalog_groups_v" CASCADE;`)
}

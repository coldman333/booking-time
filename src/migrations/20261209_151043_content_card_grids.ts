import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_pages_blocks_content_columns_icon" AS ENUM('garage', 'tire', 'barber', 'beauty', 'spa', 'pet', 'clinic', 'local', 'calendar', 'dashboard', 'confirmation', 'email', 'telegram', 'phone', 'calendarSync', 'rules', 'zones');
  CREATE TYPE "public"."enum_pages_blocks_content_card_layout" AS ENUM('three', 'four');
  CREATE TYPE "public"."enum__pages_v_blocks_content_columns_icon" AS ENUM('garage', 'tire', 'barber', 'beauty', 'spa', 'pet', 'clinic', 'local', 'calendar', 'dashboard', 'confirmation', 'email', 'telegram', 'phone', 'calendarSync', 'rules', 'zones');
  CREATE TYPE "public"."enum__pages_v_blocks_content_card_layout" AS ENUM('three', 'four');
  ALTER TABLE "pages_blocks_content_columns" ADD COLUMN "subtitle" varchar;
  ALTER TABLE "pages_blocks_content_columns" ADD COLUMN "icon" "enum_pages_blocks_content_columns_icon";
  ALTER TABLE "pages_blocks_content" ADD COLUMN "subtitle" varchar;
  ALTER TABLE "pages_blocks_content" ADD COLUMN "card_layout" "enum_pages_blocks_content_card_layout";
  ALTER TABLE "_pages_v_blocks_content_columns" ADD COLUMN "subtitle" varchar;
  ALTER TABLE "_pages_v_blocks_content_columns" ADD COLUMN "icon" "enum__pages_v_blocks_content_columns_icon";
  ALTER TABLE "_pages_v_blocks_content" ADD COLUMN "subtitle" varchar;
  ALTER TABLE "_pages_v_blocks_content" ADD COLUMN "card_layout" "enum__pages_v_blocks_content_card_layout";`)
  await restoreLandingLabels(db, false)
  await restoreLandingLabels(db, true)
}

export async function restoreLandingLabels(db: MigrateUpArgs['db'], versions: boolean): Promise<void> {
  const parent = versions ? '_pages_v' : 'pages'
  const blocks = sql.identifier(`${parent}_blocks_content`)
  const columns = sql.identifier(`${parent}_blocks_content_columns`)
  const layoutType = sql.identifier(`enum_${parent}_blocks_content_card_layout`)
  const iconType = sql.identifier(`enum_${parent}_blocks_content_columns_icon`)
  const slug = sql.identifier(versions ? 'version_slug' : 'slug')
  const tenant = sql.identifier(versions ? 'version_tenant_id' : 'tenant_id')
  const path = versions ? 'version.layout' : 'layout'

  // The original landing import kept headings and descriptions, but omitted these labels and icons.
  await db.execute(sql`
    UPDATE ${blocks} AS b
    SET subtitle = coalesce(b.subtitle, CASE b.block_name
      WHEN 'industries' THEN CASE b._locale WHEN 'en' THEN 'Who it is for' ELSE 'Для кого' END
      WHEN 'features' THEN CASE b._locale WHEN 'en' THEN 'What''s inside' ELSE 'Що всередині' END
      WHEN 'how' THEN CASE b._locale WHEN 'en' THEN 'How it works' ELSE 'Як це працює' END
    END),
    card_layout = coalesce(b.card_layout,
      CASE b.block_name WHEN 'industries' THEN 'four' WHEN 'features' THEN 'three' END::${layoutType})
    FROM ${sql.identifier(parent)} AS p
    WHERE p.id = b._parent_id AND p.${slug} = 'booking' AND p.${tenant} IS NULL
      AND b._path = ${path} AND b.block_name IN ('industries', 'features', 'how');
  `)

  await db.execute(sql`
    UPDATE ${columns} AS c
    SET icon = coalesce(c.icon, content.icon::${iconType}),
      subtitle = coalesce(c.subtitle,
        CASE WHEN content.tier = 'Core' AND c._locale = 'uk' THEN 'Базове' ELSE content.tier END)
    FROM ${blocks} AS b
    JOIN ${sql.identifier(parent)} AS p ON p.id = b._parent_id
    JOIN (VALUES
        ('industries', 'garage', 'Автомайстерні', 'Auto repair', NULL),
        ('industries', 'tire', 'Шиномонтаж', 'Tire service', NULL),
        ('industries', 'barber', 'Барбершопи', 'Barbershops', NULL),
        ('industries', 'beauty', 'Нігтьові та beauty-салони', 'Nail & beauty salons', NULL),
        ('industries', 'spa', 'SPA та масаж', 'SPA & massage', NULL),
        ('industries', 'pet', 'Грумінг тварин', 'Pet grooming', NULL),
        ('industries', 'clinic', 'Клініки та приватна практика', 'Clinics & private practice', NULL),
        ('industries', 'local', 'Локальні сервіси', 'Local services', NULL),
        ('features', 'calendar', 'Бронювання тайм-слотів', 'Time-slot booking', 'Core'),
        ('features', 'dashboard', 'Адмін-панель', 'Admin dashboard', 'Core'),
        ('features', 'confirmation', 'Підтвердження записів', 'Confirmation flow', 'Core'),
        ('features', 'email', 'Email-сповіщення', 'Email notifications', 'Standard'),
        ('features', 'telegram', 'Telegram-сповіщення', 'Telegram notifications', 'Standard'),
        ('features', 'phone', 'SMS-сповіщення', 'SMS notifications', 'Premium'),
        ('features', 'calendarSync', 'Синхронізація з Google Calendar', 'Google Calendar sync', 'Premium'),
        ('features', 'rules', 'Кастомна логіка бронювання', 'Custom booking logic', 'Core'),
        ('features', 'zones', 'Зони обслуговування', 'Slot zones', 'Core')
    ) AS content(block_name, icon, uk_title, en_title, tier) ON content.block_name = b.block_name
    WHERE c._parent_id = b.id AND c.size = 'oneThird'
      AND p.${slug} = 'booking' AND p.${tenant} IS NULL AND b._path = ${path}
      AND c.rich_text #>> '{root,children,0,children,0,text}' =
        CASE c._locale WHEN 'en' THEN content.en_title ELSE content.uk_title END;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "pages_blocks_content_columns" DROP COLUMN "subtitle";
  ALTER TABLE "pages_blocks_content_columns" DROP COLUMN "icon";
  ALTER TABLE "pages_blocks_content" DROP COLUMN "subtitle";
  ALTER TABLE "pages_blocks_content" DROP COLUMN "card_layout";
  ALTER TABLE "_pages_v_blocks_content_columns" DROP COLUMN "subtitle";
  ALTER TABLE "_pages_v_blocks_content_columns" DROP COLUMN "icon";
  ALTER TABLE "_pages_v_blocks_content" DROP COLUMN "subtitle";
  ALTER TABLE "_pages_v_blocks_content" DROP COLUMN "card_layout";
  DROP TYPE "public"."enum_pages_blocks_content_columns_icon";
  DROP TYPE "public"."enum_pages_blocks_content_card_layout";
  DROP TYPE "public"."enum__pages_v_blocks_content_columns_icon";
  DROP TYPE "public"."enum__pages_v_blocks_content_card_layout";`)
}

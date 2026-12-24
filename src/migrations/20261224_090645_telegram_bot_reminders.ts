import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_telegram_links_kind" AS ENUM('staff', 'customer');
  CREATE TYPE "public"."enum_telegram_links_language" AS ENUM('uk', 'en');
  CREATE TYPE "public"."enum_telegram_broadcasts_status" AS ENUM('draft', 'sending', 'done', 'cancelled');
  CREATE TYPE "public"."enum_notifications_channel" AS ENUM('telegram', 'email');
  CREATE TYPE "public"."enum_notifications_kind" AS ENUM('booking', 'reminder', 'broadcast');
  CREATE TYPE "public"."enum_notifications_status" AS ENUM('queued', 'sending', 'sent', 'failed', 'skipped');
  CREATE TYPE "public"."enum_bookings_language" AS ENUM('uk', 'en');
  CREATE TABLE "telegram_chats" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"telegram_id" varchar NOT NULL,
  	"first_name" varchar,
  	"last_name" varchar,
  	"username" varchar,
  	"language_code" varchar,
  	"source" varchar,
  	"lead" boolean DEFAULT false,
  	"subscribed" boolean DEFAULT true,
  	"booking_notifications" boolean DEFAULT true,
  	"solo_requested_at" timestamp(3) with time zone,
  	"last_message_at" timestamp(3) with time zone,
  	"blocked_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "telegram_links" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"kind" "enum_telegram_links_kind" NOT NULL,
  	"tenant_id" integer NOT NULL,
  	"chat_id" integer,
  	"user_id" integer,
  	"booking_id" integer,
  	"language" "enum_telegram_links_language" DEFAULT 'uk' NOT NULL,
  	"token_hash" varchar,
  	"token_expires_at" timestamp(3) with time zone,
  	"linked_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "telegram_broadcasts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"status" "enum_telegram_broadcasts_status" DEFAULT 'draft' NOT NULL,
  	"group_id" varchar NOT NULL,
  	"message_id" numeric NOT NULL,
  	"requested_by" varchar,
  	"recipients" numeric,
  	"sent" numeric,
  	"failed" numeric,
  	"finished_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "telegram_updates" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"update_id" varchar NOT NULL,
  	"done" boolean DEFAULT false NOT NULL,
  	"attempts" numeric DEFAULT 1 NOT NULL,
  	"claimed_at" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "telegram_support_messages" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"group_id" varchar NOT NULL,
  	"message_id" numeric NOT NULL,
  	"chat_id" integer NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "notifications" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"channel" "enum_notifications_channel" NOT NULL,
  	"kind" "enum_notifications_kind" NOT NULL,
  	"booking_id" integer,
  	"chat_id" integer,
  	"link_id" integer,
  	"broadcast_id" integer,
  	"data" jsonb,
  	"status" "enum_notifications_status" DEFAULT 'queued' NOT NULL,
  	"attempts" numeric DEFAULT 0 NOT NULL,
  	"next_attempt_at" timestamp(3) with time zone NOT NULL,
  	"claimed_at" timestamp(3) with time zone,
  	"error" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "bookings" ADD COLUMN "language" "enum_bookings_language";
  ALTER TABLE "telegram_links" ADD CONSTRAINT "telegram_links_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "telegram_links" ADD CONSTRAINT "telegram_links_chat_id_telegram_chats_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."telegram_chats"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "telegram_links" ADD CONSTRAINT "telegram_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "telegram_links" ADD CONSTRAINT "telegram_links_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "telegram_support_messages" ADD CONSTRAINT "telegram_support_messages_chat_id_telegram_chats_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."telegram_chats"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_chat_id_telegram_chats_id_fk" FOREIGN KEY ("chat_id") REFERENCES "public"."telegram_chats"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_link_id_telegram_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."telegram_links"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_broadcast_id_telegram_broadcasts_id_fk" FOREIGN KEY ("broadcast_id") REFERENCES "public"."telegram_broadcasts"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "telegram_chats_telegram_id_idx" ON "telegram_chats" USING btree ("telegram_id");
  CREATE INDEX "telegram_chats_updated_at_idx" ON "telegram_chats" USING btree ("updated_at");
  CREATE INDEX "telegram_chats_created_at_idx" ON "telegram_chats" USING btree ("created_at");
  CREATE INDEX "telegram_links_tenant_idx" ON "telegram_links" USING btree ("tenant_id");
  CREATE INDEX "telegram_links_chat_idx" ON "telegram_links" USING btree ("chat_id");
  CREATE INDEX "telegram_links_user_idx" ON "telegram_links" USING btree ("user_id");
  CREATE INDEX "telegram_links_booking_idx" ON "telegram_links" USING btree ("booking_id");
  CREATE UNIQUE INDEX "telegram_links_token_hash_idx" ON "telegram_links" USING btree ("token_hash");
  CREATE INDEX "telegram_links_updated_at_idx" ON "telegram_links" USING btree ("updated_at");
  CREATE INDEX "telegram_links_created_at_idx" ON "telegram_links" USING btree ("created_at");
  CREATE INDEX "telegram_broadcasts_status_idx" ON "telegram_broadcasts" USING btree ("status");
  CREATE INDEX "telegram_broadcasts_updated_at_idx" ON "telegram_broadcasts" USING btree ("updated_at");
  CREATE INDEX "telegram_broadcasts_created_at_idx" ON "telegram_broadcasts" USING btree ("created_at");
  CREATE UNIQUE INDEX "telegram_updates_update_id_idx" ON "telegram_updates" USING btree ("update_id");
  CREATE INDEX "telegram_updates_updated_at_idx" ON "telegram_updates" USING btree ("updated_at");
  CREATE INDEX "telegram_updates_created_at_idx" ON "telegram_updates" USING btree ("created_at");
  CREATE INDEX "telegram_support_messages_chat_idx" ON "telegram_support_messages" USING btree ("chat_id");
  CREATE INDEX "telegram_support_messages_updated_at_idx" ON "telegram_support_messages" USING btree ("updated_at");
  CREATE INDEX "telegram_support_messages_created_at_idx" ON "telegram_support_messages" USING btree ("created_at");
  CREATE UNIQUE INDEX "groupId_messageId_idx" ON "telegram_support_messages" USING btree ("group_id","message_id");
  CREATE UNIQUE INDEX "notifications_key_idx" ON "notifications" USING btree ("key");
  CREATE INDEX "notifications_booking_idx" ON "notifications" USING btree ("booking_id");
  CREATE INDEX "notifications_chat_idx" ON "notifications" USING btree ("chat_id");
  CREATE INDEX "notifications_link_idx" ON "notifications" USING btree ("link_id");
  CREATE INDEX "notifications_broadcast_idx" ON "notifications" USING btree ("broadcast_id");
  CREATE INDEX "notifications_updated_at_idx" ON "notifications" USING btree ("updated_at");
  CREATE INDEX "notifications_created_at_idx" ON "notifications" USING btree ("created_at");
  CREATE INDEX "channel_status_nextAttemptAt_idx" ON "notifications" USING btree ("channel","status","next_attempt_at");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "telegram_chats" CASCADE;
  DROP TABLE "telegram_links" CASCADE;
  DROP TABLE "telegram_broadcasts" CASCADE;
  DROP TABLE "telegram_updates" CASCADE;
  DROP TABLE "telegram_support_messages" CASCADE;
  DROP TABLE "notifications" CASCADE;
  ALTER TABLE "bookings" DROP COLUMN "language";
  DROP TYPE "public"."enum_telegram_links_kind";
  DROP TYPE "public"."enum_telegram_links_language";
  DROP TYPE "public"."enum_telegram_broadcasts_status";
  DROP TYPE "public"."enum_notifications_channel";
  DROP TYPE "public"."enum_notifications_kind";
  DROP TYPE "public"."enum_notifications_status";
  DROP TYPE "public"."enum_bookings_language";`)
}

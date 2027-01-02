-- Migration base (01/jan/2027): cria o schema inteiro num banco vazio.
-- Causa do google_oauth_failed no preview: o banco Neon novo nao tinha
-- tabela nenhuma (users/sessions nao existiam) e as migrations add_*
-- assumem tabelas preexistentes (ALTER TABLE users...), abortando na
-- primeira. Idempotente (IF NOT EXISTS / duplicate_object): em banco
-- ja populado (producao) nao altera nada. Gerado do schema REAL da
-- branch redesign-2027-fase0 (shared/schema.ts remoto, com
-- email_verified etc.) via drizzle-kit generate.

CREATE TABLE IF NOT EXISTS "blog_posts" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"content" text NOT NULL,
	"excerpt" text,
	"cover_image" text,
	"language" text DEFAULT 'pt' NOT NULL,
	"is_published" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "blog_posts_slug_unique" UNIQUE("slug")
);

CREATE TABLE IF NOT EXISTS "booking_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"event" text NOT NULL,
	"message" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference_code" text,
	"user_id" uuid,
	"featured_deal_id" uuid,
	"booking_type" text DEFAULT 'travel' NOT NULL,
	"flight_data" jsonb NOT NULL,
	"passenger_details" jsonb NOT NULL,
	"total_price" numeric(12, 2) NOT NULL,
	"currency" text DEFAULT 'USD',
	"status" text DEFAULT 'pending',
	"commission_rate" numeric(5, 2) DEFAULT '0.085',
	"commission_amount" numeric(12, 2),
	"stripe_payment_intent_id" text,
	"stripe_payment_status" text DEFAULT 'pending',
	"stripe_receipt_url" text,
	"confirmation_email_sent" boolean DEFAULT false,
	"contact_email" text NOT NULL,
	"contact_phone" text,
	"destination" text,
	"departure_date" text,
	"return_date" text,
	"provider" text,
	"provider_booking_id" text,
	"provider_booking_reference" text,
	"provider_prebook_id" text,
	"provider_transaction_id" text,
	"last_provider_webhook_at" timestamp,
	"duffel_order_id" text,
	"duffel_booking_reference" text,
	"ticket_status" text DEFAULT 'pending',
	"ticket_number" text,
	"airline_initiated_changes" jsonb,
	"last_duffel_webhook_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "bookings_reference_code_unique" UNIQUE("reference_code")
);

CREATE TABLE IF NOT EXISTS "cruise_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"protocol" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"region" text NOT NULL,
	"departure_port" text,
	"month" text,
	"exact_date" text,
	"nights" text,
	"adults" integer DEFAULT 2 NOT NULL,
	"children_ages" jsonb,
	"cabin" text,
	"budget" text,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"notes" text,
	"language" text DEFAULT 'pt',
	"source" text DEFAULT 'site-cruzeiros',
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "cruise_requests_protocol_unique" UNIQUE("protocol")
);

CREATE TABLE IF NOT EXISTS "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"visitor_id" text,
	"full_name" text,
	"email" text,
	"phone" text,
	"whatsapp" text,
	"loyalty_points" integer DEFAULT 0,
	"preferences" jsonb,
	"notes" text,
	"tags" jsonb,
	"total_bookings" integer DEFAULT 0,
	"region" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "customers_visitor_id_unique" UNIQUE("visitor_id")
);

CREATE TABLE IF NOT EXISTS "featured_deal_batches" (
	"id" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"verified_at" timestamp with time zone NOT NULL,
	"deal_count" integer DEFAULT 0 NOT NULL,
	"manifest" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "featured_deals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origin" text NOT NULL,
	"origin_city" text,
	"destination" text NOT NULL,
	"destination_city" text,
	"departure_date" text,
	"return_date" text,
	"price" numeric(12, 2),
	"currency" text DEFAULT 'USD',
	"airline" text,
	"cabin_class" text DEFAULT 'economy',
	"stops" integer DEFAULT 0,
	"duration" text,
	"headline" text,
	"description" text,
	"image_url" text,
	"is_automatic" boolean DEFAULT false,
	"is_active" boolean DEFAULT true,
	"batch_id" text,
	"last_published_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "flight_searches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origin" text NOT NULL,
	"destination" text NOT NULL,
	"departure_date" text NOT NULL,
	"return_date" text,
	"passengers" integer DEFAULT 1,
	"adults" integer DEFAULT 1,
	"children" integer DEFAULT 0,
	"infants" integer DEFAULT 0,
	"cabin_class" text DEFAULT 'economy',
	"search_count" integer DEFAULT 1,
	"last_searched_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "internal_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"sender_role" text NOT NULL,
	"sender_name" text,
	"content" text NOT NULL,
	"read_by_admin" boolean DEFAULT false,
	"read_by_user" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "internal_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"subject" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"last_message_at" timestamp DEFAULT now(),
	"created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "knowledge_base" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" text NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"language" text DEFAULT 'pt' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "live_session_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"block_type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"shared" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0,
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "live_session_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "live_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"access_token" text NOT NULL,
	"conversation_id" uuid,
	"visitor_id" text,
	"language" text DEFAULT 'pt',
	"service_mode" text DEFAULT 'standard',
	"entry_point" text DEFAULT 'chatbot',
	"context_snapshot" jsonb,
	"status" text DEFAULT 'requested' NOT NULL,
	"whatsapp_link" text,
	"approved_offer_id" text,
	"approved_flight_data" jsonb,
	"booking_id" uuid,
	"booking_status" text,
	"customer_name" text,
	"customer_email" text,
	"customer_phone" text,
	"submitted_documents" jsonb,
	"created_at" timestamp DEFAULT now(),
	"closed_at" timestamp
);

CREATE TABLE IF NOT EXISTS "nuitee_webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"booking_id" text,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "nuitee_webhook_events_event_id_unique" UNIQUE("event_id")
);

CREATE TABLE IF NOT EXISTS "senior_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"booking_id" uuid,
	"type" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"message" text,
	"created_at" timestamp DEFAULT now(),
	"resolved_at" timestamp
);

CREATE TABLE IF NOT EXISTS "site_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"site_name" text DEFAULT 'Michel''s Travel',
	"commission_percentage" numeric(5, 2) DEFAULT '8.50',
	"hero_title" text DEFAULT 'Find Your Next Adventure',
	"hero_subtitle" text DEFAULT 'Best prices on flights worldwide.',
	"test_mode" boolean DEFAULT true NOT NULL,
	"provider_registry" jsonb,
	"updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "stripe_webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"booking_id" text,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "stripe_webhook_events_event_id_unique" UNIQUE("event_id")
);

CREATE TABLE IF NOT EXISTS "transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"payment_intent_id" text,
	"type" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"status" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "universal_ticket_price_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" text NOT NULL,
	"price_amount" numeric(12, 2),
	"currency" text DEFAULT 'USD' NOT NULL,
	"source" text DEFAULT 'TAAP' NOT NULL,
	"verified_at" timestamp with time zone NOT NULL,
	"snapshot" jsonb,
	"created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "universal_ticket_prices" (
	"id" text PRIMARY KEY NOT NULL,
	"days" integer NOT NULL,
	"type" text NOT NULL,
	"parks" jsonb NOT NULL,
	"audience" text NOT NULL,
	"express" boolean DEFAULT false NOT NULL,
	"use_window_days" integer,
	"date_specific" boolean DEFAULT false NOT NULL,
	"price_amount" numeric(12, 2),
	"currency" text DEFAULT 'USD' NOT NULL,
	"taxes_included" boolean,
	"source" text DEFAULT 'TAAP' NOT NULL,
	"verified_at" timestamp with time zone,
	"valid_from" text,
	"valid_until" text,
	"conditions" text,
	"manifest_hash" text,
	"updated_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "voice_escalations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" text NOT NULL,
	"reason" text NOT NULL,
	"customer_phone" text,
	"summary" text,
	"call_sid" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now(),
	"resolved_at" timestamp
);

CREATE TABLE IF NOT EXISTS "customer_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"full_name" text,
	"address_line1" text,
	"address_line2" text,
	"city" text,
	"state_province" text,
	"postal_code" text,
	"country" text,
	"date_of_birth" timestamp,
	"preferred_destinations" text[],
	"accessibility_needs" text,
	"emergency_contact_name" text,
	"emergency_contact_phone" text,
	"experience_mode" text DEFAULT 'standard' NOT NULL,
	"preferred_language" text DEFAULT 'pt' NOT NULL,
	"preferred_airport" text,
	"saved_passengers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"documents" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"loyalty_programs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"travel_preferences" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"price_alerts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notification_prefs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"consents" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"payment_methods_masked" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"connection_tolerance" text DEFAULT 'balanced' NOT NULL,
	"bags_preference" text DEFAULT 'flexible' NOT NULL,
	"needs_human_help" boolean DEFAULT false NOT NULL,
	"senior_assistant_enabled" boolean DEFAULT false NOT NULL,
	"last_active_booking_id" uuid,
	"last_active_offer_id" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "customer_profiles_user_id_unique" UNIQUE("user_id")
);

CREATE TABLE IF NOT EXISTS "sessions" (
	"sid" varchar PRIMARY KEY NOT NULL,
	"sess" jsonb NOT NULL,
	"expire" timestamp NOT NULL
);

CREATE TABLE IF NOT EXISTS "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"display_name" text,
	"role" text DEFAULT 'customer' NOT NULL,
	"phone" text,
	"profile_image_url" text,
	"github_id" text,
	"github_username" text,
	"password_hash" text,
	"email_verified" boolean DEFAULT false,
	"stripe_customer_id" text,
	"stripe_subscription_id" text,
	"is_admin" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_github_id_unique" UNIQUE("github_id")
);

CREATE TABLE IF NOT EXISTS "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"visitor_id" text,
	"language" text DEFAULT 'pt',
	"escalated" boolean DEFAULT false,
	"escalated_at" timestamp,
	"resolved" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
	ALTER TABLE "booking_logs" ADD CONSTRAINT "booking_logs_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "bookings" ADD CONSTRAINT "bookings_featured_deal_id_featured_deals_id_fk" FOREIGN KEY ("featured_deal_id") REFERENCES "public"."featured_deals"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "customers" ADD CONSTRAINT "customers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "internal_messages" ADD CONSTRAINT "internal_messages_thread_id_internal_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."internal_threads"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "internal_threads" ADD CONSTRAINT "internal_threads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "live_session_blocks" ADD CONSTRAINT "live_session_blocks_session_id_live_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."live_sessions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "live_session_messages" ADD CONSTRAINT "live_session_messages_session_id_live_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."live_sessions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "live_sessions" ADD CONSTRAINT "live_sessions_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "senior_alerts" ADD CONSTRAINT "senior_alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "senior_alerts" ADD CONSTRAINT "senior_alerts_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "transactions" ADD CONSTRAINT "transactions_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "customer_profiles" ADD CONSTRAINT "customer_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
	ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "sessions" USING btree ("expire");

-- Tabela criada depois por add_mobile_consumer_platform.sql, mas
-- add_mobile_biometric_auth.sql (alfabeticamente antes) ja faz ALTER
-- nela; num banco vazio precisa existir desde a base.
CREATE TABLE IF NOT EXISTS customer_mobile_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('ios', 'android')),
  store_channel text NOT NULL DEFAULT 'direct' CHECK (store_channel IN ('app_store', 'play_store', 'galaxy_store', 'internal', 'direct')),
  app_variant text NOT NULL DEFAULT 'standard' CHECK (app_variant IN ('standard', 'senior')),
  device_name text,
  device_model text,
  os_version text,
  app_version text,
  push_token text,
  trusted_at timestamp,
  last_seen_at timestamp,
  revoked_at timestamp,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

-- Colunas que uma versao anterior desta base (schema local defasado)
-- pode ter criado sem: garante presenca sem tocar dados.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean DEFAULT false;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_booking_id text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_booking_reference text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_prebook_id text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_transaction_id text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS last_provider_webhook_at timestamp;
ALTER TABLE featured_deals ADD COLUMN IF NOT EXISTS batch_id text;
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS provider_registry jsonb;

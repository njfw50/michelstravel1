-- 00_core_tables.sql — Cria TODAS as tabelas-base do schema (shared/schema.ts,
-- shared/models/auth.ts, shared/models/chat.ts) quando o banco está vazio.
--
-- CAUSA-RAIZ (preview, 11/dez/2026): nenhuma migration do repo jamais criou
-- as tabelas-base. Os arquivos em migrations/ são só ALTER/CREATE de tabelas
-- complementares e pressupõem que as tabelas-base já existam (elas nasceram
-- de um `drizzle-kit push` pontual contra o banco de produção, nunca
-- repetido no banco do preview). Num banco vazio, o primeiro ALTER do boot
-- (add_booking_idempotency_key.sql / add_live_session_profiles.sql, ...)
-- falha, runAppMigrations aborta o resto, e TODA rota que toca o banco
-- retorna 500 — ex.: GET /api/test-mode e POST /api/bookings falhavam com
-- 'Failed query: select ... from "site_settings" limit $1' (~0,5s, ou seja,
-- conexão OK e a tabela simplesmente não existia).
--
-- Este arquivo tem prefixo "00_" para rodar ANTES de todos os add_*.sql
-- (runAppMigrations ordena por nome) e usa IF NOT EXISTS em tudo, então é
-- seguro rodar num banco que já tem as tabelas (produção): não muda nada.
-- Definições espelhadas do schema em vigor na branch redesign-2027.
-- Não inclui stripe_webhook_events nem bookings.idempotency_key: esses
-- pertencem a outro branch/fix e têm migration própria.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Sessões (Replit Auth) — sem dependências.
CREATE TABLE IF NOT EXISTS sessions (
  sid VARCHAR PRIMARY KEY,
  sess JSONB NOT NULL,
  expire TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON sessions (expire);

-- Usuários — sem dependências.
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  display_name TEXT,
  role TEXT NOT NULL DEFAULT 'customer',
  phone TEXT,
  profile_image_url TEXT,
  github_id TEXT UNIQUE,
  github_username TEXT UNIQUE,
  password_hash TEXT,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  is_admin BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Conversas do chatbot — sem dependências.
CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  visitor_id TEXT,
  language TEXT DEFAULT 'pt',
  escalated BOOLEAN DEFAULT FALSE,
  escalated_at TIMESTAMP,
  resolved BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Ofertas em destaque — sem dependências.
CREATE TABLE IF NOT EXISTS featured_deals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  origin TEXT NOT NULL,
  origin_city TEXT,
  destination TEXT NOT NULL,
  destination_city TEXT,
  departure_date TEXT,
  return_date TEXT,
  price DECIMAL(12, 2),
  currency TEXT DEFAULT 'USD',
  airline TEXT,
  cabin_class TEXT DEFAULT 'economy',
  stops INTEGER DEFAULT 0,
  duration TEXT,
  headline TEXT,
  description TEXT,
  image_url TEXT,
  is_automatic BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  last_published_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Cache de buscas — sem dependências.
CREATE TABLE IF NOT EXISTS flight_searches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  departure_date TEXT NOT NULL,
  return_date TEXT,
  passengers INTEGER DEFAULT 1,
  adults INTEGER DEFAULT 1,
  children INTEGER DEFAULT 0,
  infants INTEGER DEFAULT 0,
  cabin_class TEXT DEFAULT 'economy',
  search_count INTEGER DEFAULT 1,
  last_searched_at TIMESTAMP DEFAULT NOW()
);

-- Configurações do site — sem dependências.
CREATE TABLE IF NOT EXISTS site_settings (
  id SERIAL PRIMARY KEY,
  site_name TEXT DEFAULT 'SkyScanner Clone',
  commission_percentage DECIMAL(5, 2) DEFAULT '8.50',
  hero_title TEXT DEFAULT 'Find Your Next Adventure',
  hero_subtitle TEXT DEFAULT 'Best prices on flights worldwide.',
  test_mode BOOLEAN DEFAULT TRUE NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Blog — sem dependências.
CREATE TABLE IF NOT EXISTS blog_posts (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL,
  excerpt TEXT,
  cover_image TEXT,
  language TEXT DEFAULT 'pt' NOT NULL,
  is_published BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Reservas — depende de users e featured_deals.
CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT UNIQUE,
  user_id UUID REFERENCES users (id),
  featured_deal_id UUID REFERENCES featured_deals (id),
  booking_type TEXT NOT NULL DEFAULT 'travel',
  flight_data JSONB NOT NULL,
  passenger_details JSONB NOT NULL,
  total_price DECIMAL(12, 2) NOT NULL,
  currency TEXT DEFAULT 'USD',
  status TEXT DEFAULT 'pending',
  commission_rate DECIMAL(5, 2) DEFAULT '0.085',
  commission_amount DECIMAL(12, 2),
  stripe_payment_intent_id TEXT,
  stripe_payment_status TEXT DEFAULT 'pending',
  stripe_receipt_url TEXT,
  confirmation_email_sent BOOLEAN DEFAULT FALSE,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  destination TEXT,
  departure_date TEXT,
  return_date TEXT,
  duffel_order_id TEXT,
  duffel_booking_reference TEXT,
  ticket_status TEXT DEFAULT 'pending',
  ticket_number TEXT,
  airline_initiated_changes JSONB,
  last_duffel_webhook_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- CRM de clientes — depende de users.
CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users (id),
  visitor_id TEXT UNIQUE,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  whatsapp TEXT,
  loyalty_points INTEGER DEFAULT 0,
  preferences JSONB,
  notes TEXT,
  tags JSONB,
  total_bookings INTEGER DEFAULT 0,
  region TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Transações financeiras — depende de bookings.
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  payment_intent_id TEXT,
  type TEXT NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  currency TEXT DEFAULT 'USD' NOT NULL,
  status TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Linha do tempo da reserva — depende de bookings.
CREATE TABLE IF NOT EXISTS booking_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  message TEXT,
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Alertas Sênior — depende de users e bookings.
CREATE TABLE IF NOT EXISTS senior_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users (id),
  booking_id UUID REFERENCES bookings (id),
  type TEXT NOT NULL,
  status TEXT DEFAULT 'pending' NOT NULL,
  message TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  resolved_at TIMESTAMP
);

-- Threads internas — depende de users.
CREATE TABLE IF NOT EXISTS internal_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users (id),
  subject TEXT NOT NULL,
  status TEXT DEFAULT 'open' NOT NULL,
  last_message_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Mensagens internas — depende de internal_threads.
CREATE TABLE IF NOT EXISTS internal_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id UUID NOT NULL REFERENCES internal_threads (id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL,
  sender_name TEXT,
  content TEXT NOT NULL,
  read_by_admin BOOLEAN DEFAULT FALSE,
  read_by_user BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Sessões ao vivo — depende de conversations.
CREATE TABLE IF NOT EXISTS live_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  access_token TEXT NOT NULL,
  conversation_id UUID REFERENCES conversations (id),
  visitor_id TEXT,
  language TEXT DEFAULT 'pt',
  service_mode TEXT DEFAULT 'standard',
  entry_point TEXT DEFAULT 'chatbot',
  context_snapshot JSONB,
  status TEXT DEFAULT 'requested' NOT NULL,
  whatsapp_link TEXT,
  approved_offer_id TEXT,
  approved_flight_data JSONB,
  booking_id UUID,
  booking_status TEXT,
  customer_name TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  submitted_documents JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  closed_at TIMESTAMP
);

-- Blocos de sessão ao vivo — depende de live_sessions.
CREATE TABLE IF NOT EXISTS live_session_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES live_sessions (id) ON DELETE CASCADE,
  block_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  shared BOOLEAN DEFAULT FALSE NOT NULL,
  sort_order INTEGER DEFAULT 0,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Mensagens de sessão ao vivo — depende de live_sessions.
CREATE TABLE IF NOT EXISTS live_session_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES live_sessions (id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Mensagens do chatbot — depende de conversations.
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Escalonamentos de voz — sem dependências.
CREATE TABLE IF NOT EXISTS voice_escalations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL,
  reason TEXT NOT NULL,
  customer_phone TEXT,
  summary TEXT,
  call_sid TEXT,
  status TEXT DEFAULT 'pending' NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  resolved_at TIMESTAMP
);

-- Base de conhecimento — sem dependências.
CREATE TABLE IF NOT EXISTS knowledge_base (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  language TEXT DEFAULT 'pt' NOT NULL,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Perfis de cliente — depende de users.
CREATE TABLE IF NOT EXISTS customer_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  full_name TEXT,
  date_of_birth TIMESTAMP,
  preferred_destinations TEXT[],
  accessibility_needs TEXT,
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  experience_mode TEXT NOT NULL DEFAULT 'standard',
  preferred_language TEXT NOT NULL DEFAULT 'pt',
  preferred_airport TEXT,
  saved_passengers JSONB NOT NULL DEFAULT '[]'::jsonb,
  connection_tolerance TEXT NOT NULL DEFAULT 'balanced',
  bags_preference TEXT NOT NULL DEFAULT 'flexible',
  needs_human_help BOOLEAN NOT NULL DEFAULT FALSE,
  senior_assistant_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  last_active_booking_id UUID,
  last_active_offer_id TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Linha-padrão de configurações (modo teste ligado, como o código já
-- assume quando não há linha: settings?.testMode ?? true). Só insere se
-- a tabela estiver vazia — nunca duplica.
INSERT INTO site_settings (site_name, commission_percentage, hero_title, hero_subtitle, test_mode)
SELECT 'Michels Travel', '8.50', 'Find Your Next Adventure', 'Best prices on flights worldwide.', TRUE
WHERE NOT EXISTS (SELECT 1 FROM site_settings);

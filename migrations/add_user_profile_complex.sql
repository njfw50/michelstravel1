-- Perfil de usuário complexo (ordem presidente 20/dez/2026).
-- Idempotente: pode rodar em banco que já tenha parte das colunas.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE;

ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS documents JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS loyalty_programs JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS travel_preferences JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS price_alerts JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS notification_prefs JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS consents JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS payment_methods_masked JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Tokens de verificação de e-mail / recuperação de senha: só o HASH fica
-- no banco; o envio depende de SMTP (fila honesta, tela não promete envio).
CREATE TABLE IF NOT EXISTS account_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_account_tokens_user ON account_tokens(user_id, purpose);

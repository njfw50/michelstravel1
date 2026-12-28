-- As colunas biométricas dependem de customer_mobile_devices, criada por
-- add_mobile_consumer_platform.sql — que ordena DEPOIS deste arquivo
-- (runAppMigrations ordena por nome). Num banco vazio o ALTER direto
-- falhava e abortava todo o run de boot. O DO block abaixo só altera se a
-- tabela já existir; as mesmas colunas são adicionadas ao final de
-- add_mobile_consumer_platform.sql, então o preview as recebe de todo modo.
-- Em produção este arquivo já foi aplicado e nunca roda de novo.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'customer_mobile_devices') THEN
    ALTER TABLE customer_mobile_devices
      ADD COLUMN IF NOT EXISTS biometric_public_key TEXT,
      ADD COLUMN IF NOT EXISTS biometric_key_alias TEXT,
      ADD COLUMN IF NOT EXISTS biometric_key_type TEXT,
      ADD COLUMN IF NOT EXISTS biometric_registered_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS biometric_last_validated_at TIMESTAMP;
  END IF;
END $$;

-- A tabela de challenges também depende de customer_mobile_devices (FK
-- device_id), criada por add_mobile_consumer_platform.sql, que ordena
-- depois. O DO block só cria se a tabela já existir; a mesma definição
-- está ao final de add_mobile_consumer_platform.sql, então o preview a
-- recebe de todo modo. Em produção este arquivo já foi aplicado.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'customer_mobile_devices') THEN
    CREATE TABLE IF NOT EXISTS customer_mobile_biometric_challenges (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      device_id UUID NOT NULL REFERENCES customer_mobile_devices(id) ON DELETE CASCADE,
      challenge_hash TEXT NOT NULL UNIQUE,
      purpose TEXT NOT NULL DEFAULT 'login',
      expires_at TIMESTAMP NOT NULL,
      consumed_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_customer_mobile_biometric_challenges_user_id
      ON customer_mobile_biometric_challenges(user_id);
    CREATE INDEX IF NOT EXISTS idx_customer_mobile_biometric_challenges_device_id
      ON customer_mobile_biometric_challenges(device_id);
  END IF;
END $$;

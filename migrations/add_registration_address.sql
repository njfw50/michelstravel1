-- Registro completo obrigatório pra comprar (ordem presidente 20/dez/2026 21:00 EST):
-- e-mail + telefone + endereço. Idempotente.
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS address_line1 TEXT;
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS address_line2 TEXT;
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS state_province TEXT;
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS postal_code TEXT;
ALTER TABLE customer_profiles ADD COLUMN IF NOT EXISTS country TEXT;

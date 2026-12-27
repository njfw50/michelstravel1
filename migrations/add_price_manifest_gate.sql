-- Manifesto de preço da vitrine (Código Canônico, lote 22/dez/2026):
-- 1) universal_ticket_prices.manifest_hash — linha do banco só exibe
--    preço com hash que confira (shared/priceManifest.ts).
-- 2) featured_deal_batches — registro auditável de cada lote da
--    automação de ofertas (escritor único sob advisory lock; nenhuma
--    troca de vitrine sem lote/manifesto registrado).
-- Idempotente. Preview apenas até aprovação do presidente.
ALTER TABLE universal_ticket_prices ADD COLUMN IF NOT EXISTS manifest_hash TEXT;

CREATE TABLE IF NOT EXISTS featured_deal_batches (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  verified_at TIMESTAMPTZ NOT NULL,
  deal_count INTEGER NOT NULL DEFAULT 0,
  manifest JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE featured_deals ADD COLUMN IF NOT EXISTS batch_id TEXT;

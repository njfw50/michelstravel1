-- Registro extensível de provedores de API (ordem do presidente 21/dez/2026
-- 19:23–19:24 EST): Duffel permanece, Nuitee entra, outras companhias
-- cadastráveis no painel. Só nomes de variável de ambiente das chaves —
-- valor de chave nunca no banco. Idempotente. Preview apenas até aprovação.
ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS provider_registry JSONB;

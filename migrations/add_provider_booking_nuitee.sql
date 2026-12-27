-- P2 (presidente 21/dez/2026 23:07): provedor genérico em bookings +
-- ledger durável de webhook Nuitee. Idempotente.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_booking_id TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_booking_reference TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_prebook_id TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_transaction_id TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS last_provider_webhook_at TIMESTAMP;
CREATE UNIQUE INDEX IF NOT EXISTS bookings_provider_booking_uidx
  ON bookings (provider, provider_booking_id) WHERE provider_booking_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS nuitee_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  booking_id TEXT,
  created_at TIMESTAMP DEFAULT now()
);

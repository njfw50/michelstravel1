-- Aceite eletronico E-SIGN/UETA (ordem presidente 20/dez/2026).
-- Retencao recomendada 5 anos (retain_until); copia entregavel ao cliente.
CREATE TABLE IF NOT EXISTS payment_acceptances (
  id SERIAL PRIMARY KEY,
  booking_reference TEXT,
  terms_version TEXT NOT NULL,
  text_hash TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL,
  ip TEXT,
  user_agent TEXT,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  method TEXT NOT NULL,
  retain_until TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payment_acceptances_booking_idx
  ON payment_acceptances (booking_reference);

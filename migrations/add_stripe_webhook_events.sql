-- Migration: Stripe webhook idempotency ledger (MT-3SAXAY follow-up, 2026-12-11)
-- One row per Stripe event id, claimed before fulfillment runs, so a
-- redelivered checkout.session.completed / payment_intent.succeeded never
-- creates a second Duffel order for the same payment. Applied by
-- runAppMigrations() at server startup; tracked in app_migrations.

CREATE TABLE IF NOT EXISTS stripe_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  booking_id TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_booking
  ON stripe_webhook_events(booking_id);

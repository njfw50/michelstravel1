-- Migration: cruise_requests — formulário de busca de cruzeiro (17/dez/2026)
-- Fila assistida: queued -> searching -> quoted -> closed.

CREATE TABLE IF NOT EXISTS cruise_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  protocol TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'searching', 'quoted', 'closed')),
  region TEXT NOT NULL,
  departure_port TEXT,
  month TEXT,
  exact_date TEXT,
  nights TEXT,
  adults INTEGER NOT NULL DEFAULT 2,
  children_ages JSONB,
  cabin TEXT,
  budget TEXT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  notes TEXT,
  language TEXT DEFAULT 'pt',
  source TEXT DEFAULT 'site-cruzeiros',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cruise_requests_status ON cruise_requests(status);
CREATE INDEX IF NOT EXISTS idx_cruise_requests_created_at ON cruise_requests(created_at DESC);

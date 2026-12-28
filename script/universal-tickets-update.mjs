#!/usr/bin/env node
// Atualiza a base própria de ingressos Universal a partir de recotação
// VERIFICADA no TAAP (plataforma do presidente; TAAP não tem API pra ele,
// então a recotação é conferida no navegador e registrada aqui).
//
// Uso:
//   DATABASE_URL=... node script/universal-tickets-update.mjs recotacao.json
//
// recotacao.json: { "verifiedAt": "2026-12-16T10:30:00-05:00",
//   "source": "TAAP", "tickets": [ { "id": "uor-2d-park-to-park-adult",
//   "priceAmount": 0.00, "currency": "USD", "taxesIncluded": true,
//   "validFrom": null, "validUntil": null, "conditions": "..." } ] }
// verifiedAt com HORA é obrigatório — sem hora o site esconde o preço
// (fail-closed 36h). Cada atualização grava histórico.
import { readFileSync } from "node:fs";
import pg from "pg";

// Manifesto de preço (22/dez/2026): espelho de shared/priceManifest.ts
// (FNV-1a). A regressão script/test-manifesto-preco.ts confere os dois
// lados com o mesmo vetor — mudou um, muda o outro.
// [price-manifest-mirror:start]
function priceManifestHash(parts) {
  let h = 0x811c9dc5;
  const str = parts.join("|");
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}
function universalManifestHash(ticket, priceAmount, currency, source, verifiedAtIso) {
  return priceManifestHash([
    `universal:${ticket.id}:${ticket.startDate}`,
    priceAmount.toFixed(2),
    currency || "USD",
    source,
    verifiedAtIso,
  ]);
}
// [price-manifest-mirror:end]

const file = process.argv[2];
if (!file || !process.env.DATABASE_URL) {
  console.error("Uso: DATABASE_URL=... node script/universal-tickets-update.mjs <recotacao.json>");
  process.exit(1);
}
const data = JSON.parse(readFileSync(file, "utf8"));
if (!data.verifiedAt?.includes("T") || !Array.isArray(data.tickets) || !data.tickets.length) {
  console.error("verifiedAt com hora e tickets[] são obrigatórios. Nada gravado.");
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query(`CREATE TABLE IF NOT EXISTS universal_ticket_prices (
    id text PRIMARY KEY, days integer NOT NULL, type text NOT NULL,
    parks jsonb NOT NULL, audience text NOT NULL,
    express boolean NOT NULL DEFAULT false, use_window_days integer,
    date_specific boolean NOT NULL DEFAULT false,
    price_amount numeric(12,2), currency text NOT NULL DEFAULT 'USD',
    taxes_included boolean, source text NOT NULL DEFAULT 'TAAP',
    verified_at timestamptz, valid_from text, valid_until text,
    conditions text, updated_at timestamptz DEFAULT now())`);
  await client.query(`CREATE TABLE IF NOT EXISTS universal_ticket_price_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ticket_id text NOT NULL,
    price_amount numeric(12,2), currency text NOT NULL DEFAULT 'USD',
    source text NOT NULL DEFAULT 'TAAP', verified_at timestamptz NOT NULL,
    snapshot jsonb, created_at timestamptz DEFAULT now())`);
  const verifiedAtIso = new Date(data.verifiedAt).toISOString();
  for (const t of data.tickets) {
    if (!t.id || typeof t.priceAmount !== "number" || !t.startDate) throw new Error(`ticket inválido (id/priceAmount/startDate obrigatórios p/ manifesto): ${JSON.stringify(t)}`);
    const manifestHash = universalManifestHash(t, t.priceAmount, t.currency || "USD", data.source || "TAAP", verifiedAtIso);
    await client.query(
      `INSERT INTO universal_ticket_prices
         (id, days, type, parks, audience, express, use_window_days, date_specific,
          price_amount, currency, taxes_included, source, verified_at, valid_from, valid_until, conditions, manifest_hash, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,now())
       ON CONFLICT (id) DO UPDATE SET price_amount=EXCLUDED.price_amount,
         currency=EXCLUDED.currency, taxes_included=EXCLUDED.taxes_included,
         source=EXCLUDED.source, verified_at=EXCLUDED.verified_at,
         valid_from=EXCLUDED.valid_from, valid_until=EXCLUDED.valid_until,
         conditions=EXCLUDED.conditions, manifest_hash=EXCLUDED.manifest_hash, updated_at=now()`,
      [t.id, t.days, t.type, JSON.stringify(t.parks), t.audience, Boolean(t.express),
       t.useWindowDays ?? null, Boolean(t.dateSpecific), t.priceAmount,
       t.currency || "USD", t.taxesIncluded ?? null, data.source || "TAAP",
       data.verifiedAt, t.validFrom ?? null, t.validUntil ?? null, t.conditions ?? null, manifestHash],
    );
    await client.query(
      `INSERT INTO universal_ticket_price_history (ticket_id, price_amount, currency, source, verified_at, snapshot)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [t.id, t.priceAmount, t.currency || "USD", data.source || "TAAP", data.verifiedAt, JSON.stringify(t)],
    );
  }
  await client.query("COMMIT");
  console.log(`OK: ${data.tickets.length} ingressos atualizados, verifiedAt=${data.verifiedAt}`);
} catch (e) {
  await client.query("ROLLBACK");
  console.error("Falhou, nada gravado:", e.message);
  process.exit(1);
} finally {
  client.release();
  await pool.end();
}

import { getPool, isDatabaseConfigured } from "../db";
import {
  withFreshness,
  UNIVERSAL_TICKET_CATALOG,
  type UniversalTicketPrice,
} from "@shared/universalTickets";
import seed from "../data/universal-tickets-seed.json";
import {
  priceManifestHash,
  universalManifestSubject,
  type PriceManifest,
} from "@shared/priceManifest";

// Base própria de ingressos Universal (fonte TAAP): seed versionado
// gravado por recotação verificada + tabela universal_ticket_prices
// quando houver banco (linha do banco, mais nova, prevalece).
// Fail-closed 36h na leitura: preço vencido some ("a reconfirmar").
interface SeedTicket {
  id: string;
  priceAmount: number;
  currency: string;
  taxesIncluded: boolean;
  manifest?: PriceManifest | null;
}

const seedById = new Map<string, SeedTicket>(
  (seed.tickets as SeedTicket[]).map((t) => [t.id, t]),
);

function fromSeed(): UniversalTicketPrice[] {
  return UNIVERSAL_TICKET_CATALOG.map((opt) => {
    const s = seedById.get(opt.id);
    return withFreshness({
      ...opt,
      priceAmount: s ? s.priceAmount : null,
      currency: s?.currency || "USD",
      taxesIncluded: s ? s.taxesIncluded : null,
      source: seed.source || "TAAP",
      verifiedAt: s ? seed.verifiedAt : null,
      conditions: null,
      manifest: s?.manifest ?? null,
    });
  });
}

export async function getUniversalTickets(): Promise<{
  tickets: UniversalTicketPrice[];
  source: string;
  database: boolean;
  verifiedAt: string;
  startDate: string;
}> {
  const base = {
    tickets: fromSeed(),
    source: "TAAP",
    database: false,
    verifiedAt: seed.verifiedAt,
    startDate: seed.startDate,
  };
  if (!isDatabaseConfigured()) return base;
  try {
    const pool = getPool();
    const { rows } = await pool.query(
      `SELECT id, price_amount, currency, taxes_included, source,
              verified_at, conditions,
              manifest_hash
         FROM universal_ticket_prices`,
    ).catch(async () =>
      // Banco anterior à migração do manifesto: sem manifest_hash
      // nenhuma linha do banco exibe preço (fail-closed); o seed
      // versionado segue valendo até a migração/recotação.
      pool.query(
        `SELECT id, price_amount, currency, taxes_included, source,
                verified_at, conditions, NULL AS manifest_hash
           FROM universal_ticket_prices`,
      ),
    );
    if (!rows.length) return base;
    const byId = new Map(rows.map((r: any) => [r.id, r]));
    const tickets = base.tickets.map((t) => {
      const r = byId.get(t.id);
      if (!r) return t;
      const verifiedAt = r.verified_at ? new Date(r.verified_at).toISOString() : null;
      if (!verifiedAt || verifiedAt <= seed.verifiedAt) return t;
      // Manifesto do banco: a linha só prevalece com manifest_hash
      // que confira com id+data de início+preço+fonte+verificação.
      // Sem hash (troca sem registro auditável), o seed permanece.
      const priceAmount = r.price_amount == null ? null : Number(r.price_amount);
      const subject = universalManifestSubject(t);
      const source = r.source || "TAAP";
      const expectedHash =
        priceAmount == null
          ? null
          : priceManifestHash([
              subject,
              priceAmount.toFixed(2),
              r.currency || "USD",
              source,
              verifiedAt,
            ]);
      if (!r.manifest_hash || r.manifest_hash !== expectedHash) return t;
      return withFreshness({
        ...t,
        priceAmount,
        currency: r.currency || "USD",
        taxesIncluded: r.taxes_included ?? null,
        source,
        verifiedAt,
        conditions: r.conditions ?? null,
        manifest: { source, verified_at: verifiedAt, subject, hash: r.manifest_hash },
      });
    });
    return { ...base, tickets, database: true };
  } catch (error) {
    console.error("[universal/tickets] leitura da base falhou, usando seed:", error);
    return base;
  }
}

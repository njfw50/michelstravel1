import { db, getPool, isDatabaseConfigured } from "../db";
import { featuredDealBatches, featuredDeals } from "@shared/schema";
import { priceManifestHash } from "@shared/priceManifest";
import { eq, and, desc, sql } from "drizzle-orm";
import { searchFlightOffers } from "./duffel";
import { dealPlausible } from "./dealPlausibility";
import { addDays, format } from "date-fns";

const POPULAR_ROUTES = [
  { origin: "EWR", originCity: "Newark", destination: "GIG", destinationCity: "Rio de Janeiro", image: "https://images.unsplash.com/photo-1483729558449-99ef09a8c325?auto=format&fit=crop&q=80&w=1000" },
  // Auditoria 12/dez/2026: Lisboa saía de Miami (MIA) na vitrine da
  // home; a agência é de Newark — rota semeada é EWR -> LIS e o preço
  // vem da busca ao vivo dessa rota (nunca o valor de MIA relabelado).
  { origin: "EWR", originCity: "Newark", destination: "LIS", destinationCity: "Lisboa", image: "https://images.unsplash.com/photo-1580237541049-2d715a09486e?auto=format&fit=crop&q=80&w=1000" },
  { origin: "EWR", originCity: "Newark", destination: "GRU", destinationCity: "São Paulo", image: "https://images.pexels.com/photos/18179143/pexels-photo-18179143.jpeg?auto=compress&cs=tinysrgb&w=1000&h=625&fit=crop" },
  { origin: "EWR", originCity: "Newark", destination: "MCO", destinationCity: "Orlando", image: "https://images.unsplash.com/photo-1597466599360-3b9775841aec?auto=format&fit=crop&q=80&w=1000" },
  { origin: "JFK", originCity: "New York", destination: "CDG", destinationCity: "Paris", image: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&q=80&w=1000" },
];

// Trava de escritor único (Código Canônico, lote 22/dez/2026).
// Causa raiz da oscilação da vitrine: boot + ciclo de 6h + escrita
// disparada pelo GET público, em cada instância do processo, com
// trava só em memória — vários escritores apagando/reinserindo sem
// manifesto de lote. Correção estrutural:
//  1) automação DESLIGADA por padrão: só roda com
//     DEALS_AUTOMATION_ENABLED=true no ambiente (gate expresso);
//  2) escritor único de fato: advisory lock do Postgres segurado
//     durante toda a rodada — outra instância não escreve;
//  3) nenhuma troca sem lote auditável: o lote/manifesto é gravado
//     em featured_deal_batches na mesma transação da troca, e cada
//     oferta automática carrega o batch_id;
//  4) rodada que não precifica nada NÃO apaga a vitrine atual
//     (oferta vencida cai sozinha no fail-closed de frescor).
let automationRunning = false;

/** True while a deals automation refresh is in progress. */
export function isDealsAutomationRunning() {
  return automationRunning;
}

export function isDealsAutomationEnabled() {
  return process.env.DEALS_AUTOMATION_ENABLED === "true";
}

// Chave fixa do advisory lock (um escritor por banco, não por processo).
const DEALS_WRITER_LOCK_KEY = 20261222;

export async function runDealsAutomation() {
  if (!isDealsAutomationEnabled()) {
    console.log("[DEALS AUTOMATION] Desligada (gate DEALS_AUTOMATION_ENABLED). Vitrine sem escrita automática.");
    return;
  }
  if (!isDatabaseConfigured()) {
    console.log("[DEALS AUTOMATION] Sem banco configurado; nada a escrever.");
    return;
  }
  if (automationRunning) {
    console.log("[DEALS AUTOMATION] Already running, skipping concurrent execution.");
    return;
  }
  automationRunning = true;
  const lockClient = await getPool().connect();
  try {
    const { rows } = await lockClient.query(
      "SELECT pg_try_advisory_lock($1) AS locked",
      [DEALS_WRITER_LOCK_KEY],
    );
    if (!rows[0]?.locked) {
      console.log("[DEALS AUTOMATION] Outro processo detém a trava de escritor único; rodada ignorada.");
      return;
    }
    console.log("[DEALS AUTOMATION] Starting periodic refresh (escritor único)...");
    await runDealsAutomationLocked();
  } catch (error) {
    console.error("[DEALS AUTOMATION] Critical failure:", error);
  } finally {
    try {
      await lockClient.query("SELECT pg_advisory_unlock($1)", [DEALS_WRITER_LOCK_KEY]);
    } catch { /* conexão encerrando; o lock cai com a sessão */ }
    lockClient.release();
    automationRunning = false;
  }
}

async function runDealsAutomationLocked() {
  try {
    // 1. Get current active manual deals
    const currentManualDeals = await db.select()
      .from(featuredDeals)
      .where(and(eq(featuredDeals.isActive, true), eq(featuredDeals.isAutomatic, false)));
    
    const manualCount = currentManualDeals.length;
    const neededCount = Math.max(0, 4 - manualCount);

    console.log(`[DEALS AUTOMATION] Found ${manualCount} manual deals. Need ${neededCount} automatic ones.`);

    if (neededCount === 0) {
      // Manual deals fully cover the 4 slots: drop stale automatic
      // deals and stop — com lote auditável da troca.
      const batch = buildDealBatch([]);
      await db.transaction(async (tx) => {
        await tx.insert(featuredDealBatches).values(batch.row);
        await tx.delete(featuredDeals).where(eq(featuredDeals.isAutomatic, true));
      });
      console.log("[DEALS AUTOMATION] Manual deals fully cover the 4 slots. Skipping automation.");
      return;
    }

    // 2. Price the remaining slots first (slow Duffel calls stay OUTSIDE the
    // transaction so no DB locks are held while waiting on the network).
    // We shuffle or just pick the first ones not in manual deals
    const availableRoutes = POPULAR_ROUTES.filter(r => 
      !currentManualDeals.some(m => m.origin === r.origin && m.destination === r.destination)
    );

    const toInsert: Array<typeof featuredDeals.$inferInsert> = [];
    for (const route of availableRoutes) {
      if (toInsert.length >= neededCount) break;

      try {
        console.log(`[DEALS AUTOMATION] Fetching fresh price for ${route.origin} -> ${route.destination}...`);
        
        // Search for a flight ~30 days from now
        const searchDate = format(addDays(new Date(), 30), "yyyy-MM-dd");
        const offers = await searchFlightOffers({
          origin: route.origin,
          destination: route.destination,
          date: searchDate,
          adults: "1",
          cabinClass: "economy",
          tripType: "one-way"
        });

        // Auditoria 15/dez/2026: companhia de teste (Duffel Airways)
        // nunca entra na vitrine pública como cia real.
        const realOffers = (offers ?? []).filter((o: any) => dealPlausible({ origin: route.origin, destination: route.destination, airline: o.airline, stops: typeof o.stops === "number" ? o.stops : null, price: o.price }));
        if (realOffers.length > 0) {
          const cheapest = realOffers.reduce((min, o) => o.price < min.price ? o : min, realOffers[0]);
          
          toInsert.push({
            origin: route.origin,
            originCity: route.originCity,
            destination: route.destination,
            destinationCity: route.destinationCity,
            departureDate: searchDate,
            price: cheapest.price.toString() as any,
            currency: cheapest.currency,
            airline: cheapest.airline,
            stops: typeof cheapest.stops === "number" ? cheapest.stops : null,
            duration: cheapest.duration || null,
            imageUrl: route.image,
            isAutomatic: true,
            isActive: true,
            headline: `Oferta Incrível para ${route.destinationCity}`,
            description: `Voos de ${route.originCity} para ${route.destinationCity} com a Michels Travel.`
          });

          console.log(`[DEALS AUTOMATION] Priced automatic deal for ${route.destinationCity} at ${cheapest.price} ${cheapest.currency}`);
        }
      } catch (err) {
        console.error(`[DEALS AUTOMATION] Failed to price deal for ${route.destination}:`, err);
      }
    }

    // 3. Rodada sem nenhum preço provado não apaga a vitrine atual:
    // oferta vencida já cai no fail-closed de frescor/manifesto.
    if (toInsert.length === 0) {
      console.log("[DEALS AUTOMATION] Nenhum preço provado nesta rodada; vitrine atual preservada, sem troca.");
      return;
    }

    // 4. Swap atômico com lote auditável: grava o manifesto do lote
    // e troca as automáticas na mesma transação; cada oferta nova
    // carrega o batch_id do lote que a escreveu.
    const batch = buildDealBatch(toInsert);
    await db.transaction(async (tx) => {
      await tx.insert(featuredDealBatches).values(batch.row);
      await tx.delete(featuredDeals).where(eq(featuredDeals.isAutomatic, true));
      await tx.insert(featuredDeals).values(
        toInsert.map((deal) => ({ ...deal, batchId: batch.row.id })),
      );
    });

    console.log(`[DEALS AUTOMATION] Automation complete. Lote ${batch.row.id}: ${toInsert.length} deals.`);
  } catch (error) {
    console.error("[DEALS AUTOMATION] Critical failure:", error);
  }
}

/** Lote/manifesto auditável da troca: fonte, verificação e hash de
 *  cada oferta (rota+data+preço). Sem lote gravado, sem troca. */
function buildDealBatch(deals: Array<typeof featuredDeals.$inferInsert>) {
  const verifiedAt = new Date();
  const entries = deals.map((deal) => ({
    route: `${deal.origin}->${deal.destination}`,
    departureDate: deal.departureDate,
    price: deal.price,
    currency: deal.currency || "USD",
    hash: priceManifestHash([
      `${deal.origin}->${deal.destination}`,
      String(deal.departureDate || ""),
      Number(deal.price).toFixed(2),
      deal.currency || "USD",
      "live-search",
      verifiedAt.toISOString(),
    ]),
  }));
  const id = `deals-${verifiedAt.toISOString()}-${priceManifestHash(entries.map((e) => e.hash))}`;
  return {
    row: {
      id,
      source: "live-search",
      verifiedAt,
      dealCount: deals.length,
      manifest: { entries },
    },
  };
}

// Helper to ensure exactly 4 deals are returned to frontend
export async function getBalancedDeals() {
  const allDeals = await db.select()
    .from(featuredDeals)
    .where(eq(featuredDeals.isActive, true))
    .orderBy(desc(featuredDeals.isAutomatic), desc(featuredDeals.createdAt));

  // Sort: Manual first, then Automatic
  const sorted = [...allDeals].sort((a, b) => {
    if (a.isAutomatic === b.isAutomatic) return 0;
    return a.isAutomatic ? 1 : -1;
  });

  // Automatic rows only render while their route is still seeded:
  // a stale automatic row from a retired route (e.g. MIA -> LIS,
  // replaced by EWR -> LIS on 2026-12-12) must never come back to
  // the homepage with its old price. Manual deals are untouched.
  const seededRoutes = new Set(POPULAR_ROUTES.map((r) => `${r.origin}->${r.destination}`));
  const current = sorted.filter(
    (deal) => (!deal.isAutomatic || seededRoutes.has(`${deal.origin}->${deal.destination}`))
      && (!deal.isAutomatic || dealPlausible(deal)),
  );

  // Dedupe by route (keep the most recent of each origin -> destination),
  // so stale duplicate rows can never render twice on the homepage.
  const seen = new Set<string>();
  const deduped = current.filter((deal) => {
    const key = `${deal.origin}->${deal.destination}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return deduped.slice(0, 4);
}

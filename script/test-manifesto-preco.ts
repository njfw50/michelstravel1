// Regressão item 1 do lote Código Canônico (22/dez/2026): manifesto
// de preço como gate + trava de escritor único das ofertas.
// Preço sem manifesto válido = fail-closed; troca sem registro
// quebra o hash; automação desligada por padrão, sem escrita no GET.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import {
  buildPriceManifest,
  isPriceManifestValid,
  packageManifestSubject,
  priceManifestHash,
  universalManifestSubject,
} from "../shared/priceManifest";
import { withFreshness, UNIVERSAL_TICKET_CATALOG } from "../shared/universalTickets";

let n = 0;
const ok = (cond: boolean, name: string) => { assert(cond, name); console.log(`PASS ${name}`); n++; };
const read = (p: string) => readFileSync(p, "utf8");

const verifiedAt = "2026-12-22T08:00:00-05:00";
const now = new Date("2026-12-22T20:00:00-05:00");
const subject = "package:porto-jan-2027:OPO:2027-01-10:2027-01-17";
const manifest = buildPriceManifest(
  { subject, price: 2101.38, currency: "USD", source: "TAAP", verifiedAt },
  now,
);
ok(!!manifest, "manifesto constrói com base completa e fresca");
ok(isPriceManifestValid(manifest, { subject, price: 2101.38, currency: "USD" }, now), "manifesto válido confere");
ok(!isPriceManifestValid(manifest, { subject, price: 1999.0, currency: "USD" }, now), "troca de preço sem registro quebra o hash");
ok(!isPriceManifestValid(null, { subject, price: 2101.38, currency: "USD" }, now), "sem manifesto = fail-closed");
ok(!isPriceManifestValid(manifest, { subject, price: 2101.38, currency: "USD" }, new Date("2026-12-24T09:00:00-05:00")), "vencido (>36h) = fail-closed");
ok(buildPriceManifest({ subject, price: 100, source: "a reconfirmar no TAAP", verifiedAt }, now) === null, "fonte 'a reconfirmar' não é fonte");
ok(buildPriceManifest({ subject, price: 100, source: "TAAP", verifiedAt: "2026-12-23T08:00:00-05:00" }, now) === null, "verificação futura não constrói manifesto");

// Pacotes: item com manifesto tem hash que confere; item sem
// manifesto (Retiro 'a reconfirmar'; recheck 27/dez/2026 sem hora
// registrada) fica fail-closed = preço fora, nunca carimbado.
const pkgData = JSON.parse(read("client/src/data/packages.json"));
for (const pkg of pkgData.packages) {
  const at = new Date(new Date(pkg.verifiedAt).getTime() + 3600_000);
  const valid = isPriceManifestValid(
    pkg.manifest,
    { subject: packageManifestSubject(pkg), price: pkg.price.amount, currency: pkg.price.currency },
    at,
  );
  if (!pkg.manifest) {
    ok(!valid, `pacote ${pkg.id} sem manifesto: preço fail-closed`);
  } else {
    ok(valid, `pacote ${pkg.id} com manifesto que confere`);
  }
}

// Universal: seed inteiro com manifesto; withFreshness exige manifesto.
const seed = JSON.parse(read("server/data/universal-tickets-seed.json"));
ok(seed.tickets.every((t: any) => !!t.manifest), "seed Universal: manifesto por item (42)");
const seedAt = new Date(new Date(seed.verifiedAt).getTime() + 3600_000);
ok(
  seed.tickets.every((t: any) =>
    isPriceManifestValid(t.manifest, { subject: universalManifestSubject(t), price: t.priceAmount, currency: t.currency }, seedAt),
  ),
  "seed Universal: hashes conferem",
);
const opt = UNIVERSAL_TICKET_CATALOG[0];
const seedTicket = seed.tickets.find((t: any) => t.id === opt.id);
const row = {
  ...opt, priceAmount: seedTicket.priceAmount, currency: "USD",
  taxesIncluded: true, source: "TAAP", verifiedAt: seed.verifiedAt, conditions: null,
};
ok(withFreshness({ ...row, manifest: seedTicket.manifest }, seedAt).priceAmount === seedTicket.priceAmount, "Universal com manifesto fresco mostra preço");
ok(withFreshness({ ...row, manifest: null }, seedAt).priceAmount === null, "Universal sem manifesto esconde preço");

// Hotéis verificados: manifesto por item.
const hotels = JSON.parse(read("client/src/data/hotels.json"));
ok(hotels.hotels.every((h: any) => !!h.manifest), "hotéis: manifesto por item");

// Espelho do script de recotação Universal confere com o shared.
const updateScript = read("script/universal-tickets-update.mjs");
const mirror = updateScript.match(/\[price-manifest-mirror:start\]([\s\S]*?)\[price-manifest-mirror:end\]/)?.[1] ?? "";
const mirrorHash = new Function(`${mirror}\n; return universalManifestHash;`)() as Function;
const ticket = { id: "uor-1d-1park-base-adult", startDate: "2027-01-15" };
const viaMirror = mirrorHash(ticket, 179.36, "USD", "TAAP", "2026-12-19T14:34:00.000Z");
const viaShared = priceManifestHash([
  universalManifestSubject(ticket), "179.36", "USD", "TAAP", "2026-12-19T14:34:00.000Z",
]);
ok(viaMirror === viaShared, "espelho universal-tickets-update = shared/priceManifest");
ok(updateScript.includes("manifest_hash"), "recotação grava manifest_hash");

// Trava de escritor único + gate + GET sem escrita.
const automation = read("server/services/deals-automation.ts");
ok(automation.includes('process.env.DEALS_AUTOMATION_ENABLED === "true"'), "automação desligada por padrão (gate)");
ok(automation.includes("pg_try_advisory_lock"), "escritor único: advisory lock no banco");
ok(automation.includes("featuredDealBatches"), "troca só com lote auditável gravado");
ok(automation.includes("batchId: batch.row.id"), "oferta automática carrega batch_id");
ok(automation.includes("vitrine atual preservada"), "rodada sem preço não apaga a vitrine");
const routes = read("server/routes.ts");
ok(!routes.includes("triggering on-demand automation"), "GET público não dispara escrita");
ok(routes.includes("deal.isAutomatic && deal.batchId"), "oferta automática sem lote = fail-closed");
ok(routes.includes("isDealsAutomationEnabled()"), "ciclo de 6h atrás do gate");

ok(read("script/gate-pre-deploy.mjs").includes("test-manifesto-preco.ts"), "gate pre-deploy roda esta regressão");
console.log(`Manifesto de preço: ALL PASS (${n})`);

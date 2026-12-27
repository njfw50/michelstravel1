#!/usr/bin/env tsx
// Regenera os manifestos de preço por item (Código Canônico,
// 22/dez/2026) a partir da base JÁ registrada: packages.json
// (verifiedAt/verifiedSource/price) e seed Universal
// (verifiedAt/source/priceAmount). Não inventa preço nem data:
// item sem fonte honesta (ex.: "a reconfirmar no TAAP") fica com
// manifest: null e o preço cai para fail-closed na vitrine.
// Rodar DEPOIS de toda recotação verificada que atualizar os JSONs:
//   npx tsx script/gerar-manifestos-preco.ts
// O frescor (≤36h) é conferido na leitura; aqui o manifesto é
// carimbado mesmo se já vencido, para o registro ficar auditável —
// vencido, a vitrine esconde o preço do mesmo jeito.
import { readFileSync, writeFileSync } from "node:fs";
import {
  isHonestPriceSource,
  packageManifestSubject,
  priceManifestHash,
  hotelManifestSubject,
  universalManifestSubject,
  type PriceManifest,
} from "../shared/priceManifest";

function stamp(
  subject: string,
  price: number,
  currency: string,
  source: string,
  verifiedAt: string,
): PriceManifest | null {
  if (!isHonestPriceSource(source) || !verifiedAt?.includes("T")) return null;
  const verifiedIso = new Date(verifiedAt).toISOString();
  if (Number.isNaN(Date.parse(verifiedIso))) return null;
  return {
    source: source.trim(),
    verified_at: verifiedIso,
    subject,
    hash: priceManifestHash([
      subject,
      price.toFixed(2),
      currency || "USD",
      source.trim(),
      verifiedIso,
    ]),
  };
}

const pkgPath = "client/src/data/packages.json";
const pkgData = JSON.parse(readFileSync(pkgPath, "utf8"));
for (const pkg of pkgData.packages) {
  pkg.manifest = stamp(
    packageManifestSubject(pkg),
    pkg.price.amount,
    pkg.price.currency,
    pkg.verifiedSource,
    pkg.verifiedAt,
  );
  console.log(`pacote ${pkg.id}: ${pkg.manifest ? pkg.manifest.hash : "SEM manifesto (fail-closed)"}`);
}
writeFileSync(pkgPath, JSON.stringify(pkgData, null, 2) + "\n");

const seedPath = "server/data/universal-tickets-seed.json";
const seed = JSON.parse(readFileSync(seedPath, "utf8"));
for (const t of seed.tickets) {
  t.manifest = stamp(
    universalManifestSubject(t),
    t.priceAmount,
    t.currency,
    seed.source,
    seed.verifiedAt,
  );
}
console.log(`universal seed: ${seed.tickets.filter((t: any) => t.manifest).length}/${seed.tickets.length} manifestos`);
writeFileSync(seedPath, JSON.stringify(seed, null, 1) + "\n");

const hotelsPath = "client/src/data/hotels.json";
const hotelsData = JSON.parse(readFileSync(hotelsPath, "utf8"));
for (const h of hotelsData.hotels) {
  h.manifest = stamp(
    hotelManifestSubject(h),
    h.total,
    h.currency,
    hotelsData.verifiedSource,
    hotelsData.verifiedAt,
  );
}
console.log(`hotels: ${hotelsData.hotels.filter((h: any) => h.manifest).length}/${hotelsData.hotels.length} manifestos`);
writeFileSync(hotelsPath, JSON.stringify(hotelsData) + "\n");

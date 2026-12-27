import assert from "node:assert";
import { readFileSync } from "node:fs";
import {
  UNIVERSAL_TICKET_CATALOG,
  catalogWithoutPrices,
  isFreshVerifiedAt,
  withFreshness,
} from "../shared/universalTickets";

const seed = JSON.parse(readFileSync("server/data/universal-tickets-seed.json", "utf8"));
const now = new Date("2026-12-19T10:00:00-05:00");
let n = 0;
const ok = (cond: boolean, name: string) => { assert(cond, name); n++; };

ok(UNIVERSAL_TICKET_CATALOG.length === 42, "catálogo 42 (30 ingressos + 12 express)");
ok(UNIVERSAL_TICKET_CATALOG.filter((t) => t.category === "ticket").length === 30, "15 combinações x adulto/criança");
ok(UNIVERSAL_TICKET_CATALOG.filter((t) => t.category === "express").length === 12, "12 express");
ok(new Set(UNIVERSAL_TICKET_CATALOG.map((t) => t.id)).size === 42, "ids únicos");
ok(!UNIVERSAL_TICKET_CATALOG.some((t) => t.parks.includes("volcano")), "sem Volcano Bay jan/2027");
ok(UNIVERSAL_TICKET_CATALOG.every((t) => t.startDate === "2027-01-15"), "datado 15/jan/2027");
ok(seed.verifiedAt === "2026-12-19T09:34:00-05:00" && seed.source === "TAAP", "seed verifiedAt TAAP");
ok(seed.tickets.length === 42, "seed 42 preços");
const price = (id: string) => seed.tickets.find((t: any) => t.id === id)?.priceAmount;
ok(price("uor-1d-1park-base-adult") === 179.36, "1d base adulto 179.36");
ok(price("uor-3d-one-per-park-promo-child") === 415.34, "promo criança 415.34");
ok(price("uor-7d-p2p-adult") === 636.51, "7d p2p 636.51");
ok(price("uor-exp-1d-epic") === 283.99, "express epic 283.99");
ok(catalogWithoutPrices().every((t) => t.priceAmount === null && !t.fresh), "sem base = sem preço");
ok(isFreshVerifiedAt(seed.verifiedAt, now), "fresco na gravação");
ok(!isFreshVerifiedAt(seed.verifiedAt, new Date("2026-12-20T22:00:00-05:00")), "vencido após 36h");
ok(!isFreshVerifiedAt("2026-12-17", now), "sem hora = não comprova");
const base = { ...UNIVERSAL_TICKET_CATALOG[0], currency: "USD", taxesIncluded: true, source: "TAAP", conditions: null };
const seedManifest = seed.tickets.find((t: any) => t.id === base.id)?.manifest;
ok(withFreshness({ ...base, priceAmount: 179.36, verifiedAt: seed.verifiedAt, manifest: seedManifest }, now).priceAmount === 179.36, "fresco com manifesto mostra");
ok(withFreshness({ ...base, priceAmount: 179.36, verifiedAt: seed.verifiedAt, manifest: null }, now).priceAmount === null, "sem manifesto some (fail-closed)");
ok(withFreshness({ ...base, priceAmount: 179.36, verifiedAt: seed.verifiedAt, manifest: seedManifest }, new Date("2026-12-21T00:00:00-05:00")).priceAmount === null, "vencido some");
// Regressão 15/dez/2026 (verificação ao vivo): combos "1 dia + 1 dia
// Epic" são 2 dias de parque no total — filtro Dias bate com o nome.
const byId = (id: string) => UNIVERSAL_TICKET_CATALOG.find((t) => t.id === id)!;
ok(byId("uor-1d-base-1d-epic-adult").days === 2, "Base+Epic dias=2");
ok(byId("uor-1d-p2p-1d-epic-adult").days === 2, "P2P+Epic dias=2");
ok(byId("uor-3d-one-per-park-promo-adult").days === 3, "promo um por parque dias=3");
ok(byId("uor-3d-2d-p2p-1d-epic-promo-adult").days === 3, "promo 2d P2P+1d Epic dias=3");
ok(
  UNIVERSAL_TICKET_CATALOG.filter((t) => t.category === "ticket").every(
    (t) =>
      t.name.pt.startsWith(`${t.days} dia`) &&
      t.name.en.startsWith(`${t.days}-Day`) &&
      t.name.es.startsWith(`${t.days} día`),
  ),
  "nome do ingresso começa com total de dias PT/EN/ES",
);
const shownIds = (category: string, days: number, audience: string) =>
  UNIVERSAL_TICKET_CATALOG.filter(
    (t) =>
      t.category === category &&
      t.days === days &&
      (category === "express" || t.audience === audience),
  ).map((t) => t.id);
ok(!shownIds("ticket", 1, "adult").includes("uor-1d-base-1d-epic-adult"), "filtro 1 dia exclui Base+Epic");
ok(shownIds("ticket", 2, "adult").includes("uor-1d-base-1d-epic-adult"), "filtro 2 dias inclui Base+Epic");
ok(shownIds("ticket", 2, "adult").includes("uor-1d-p2p-1d-epic-adult"), "filtro 2 dias inclui P2P+Epic");
ok(price("uor-1d-base-1d-epic-adult") === 362.09, "Base+Epic adulto 362.09");
ok(price("uor-1d-p2p-1d-epic-adult") === 425.99, "P2P+Epic adulto 425.99");
ok(price("uor-3d-one-per-park-promo-adult") === price("uor-3d-one-per-park-promo-child"), "promo criança=adulto é preço TAAP");
// "Por viajante" só existe no Express; em Ingressos a UI esconde a opção.
ok(
  UNIVERSAL_TICKET_CATALOG.filter((t) => t.category === "ticket").every((t) => t.audience !== "traveler"),
  "ingresso sem audience traveler",
);
ok(
  UNIVERSAL_TICKET_CATALOG.filter((t) => t.category === "express").every((t) => t.audience === "traveler"),
  "express só traveler",
);
console.log(`universal-tickets: ${n}/${n} gates OK`);

// Regressão vigia 21/dez/2026 06:03 EST: o cartão Retiro Terra
// Santa regrediu para 05–12/jan. Ordem do presidente: janela
// 25/dez–06/jan, cartão 28/dez/2026–04/jan/2027, preço fail-closed
// "a reconfirmar" sem verificação fresca das datas canônicas.
import { readFileSync } from "node:fs";
let fail = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) fail++; };
const read = (p) => readFileSync(p, "utf8");

const data = JSON.parse(read("client/src/data/packages.json"));
const retiro = data.packages.find((p) => p.id === "terra-santa-natal-2026");
check("cartao Retiro existe no JSON", !!retiro);
check("nome canonico mantido", retiro?.destination === "Retiro Terra Santa — Semana do Natal");
check("datas canonicas 28/dez-04/jan", retiro?.dates?.start === "2026-12-28" && retiro?.dates?.end === "2027-01-04");
check("7 noites", retiro?.nights === 7);
check("janela 25/dez-06/jan registrada", (retiro?.compositionNote || "").includes("25/dez–6/jan"));
const ageMs = new Date("2026-12-21T06:03:00-05:00").getTime() - new Date(retiro?.verifiedAt).getTime();
check("preco fail-closed a reconfirmar (sem verificacao fresca)", ageMs > 36 * 3600_000 && (retiro?.verifiedSource || "").includes("a reconfirmar"));

const shared = read("shared/retiroTerraSanta.ts");
check("trava compartilhada com datas canonicas", shared.includes('start: "2026-12-28"') && shared.includes('end: "2027-01-04"'));
check("refresh nao apaga o cartao", shared.includes("index === -1") && shared.includes("RETIRO_FALLBACK"));
check("divergencia derruba preco p/ reconfirmar", shared.includes("verifiedAt: RETIRO_FALLBACK.verifiedAt") && shared.includes("verifiedSource: RETIRO_FALLBACK.verifiedSource"));
check("vitrine usa a trava", read("client/src/lib/packages.ts").includes("normalizeRetiroTerraSanta("));
check("conector usa a trava", read("server/services/connector.ts").includes("normalizeRetiroTerraSanta("));
check("gate pre-deploy roda esta regressao", read("script/gate-pre-deploy.mjs").includes("test-retiro-terra-santa.mjs"));
check("rotina refresh preserva janela", read("docs/packages-daily-refresh.md").includes("Retiro Terra Santa") && read("docs/packages-daily-refresh.md").includes("28/dez/2026–04/jan/2027"));

// Item 2 do lote 22/dez/2026: cartão fixo na home, noites calculadas,
// sem avaliação sem hotel, coluna larga, FAQ sem "credenciais TAAP".
const home = read("client/src/pages/Home.tsx");
check("cartao fixo na home em faixa propria, fora da grade de deals (27/dez/2026)", home.includes('pkgId === "terra-santa-natal-2026"') && home.includes("<DealCard deal={retiroDeal} />") && !home.includes("retiroDeal ? [retiroDeal]"));
check("noites calculadas das datas (shared)", shared.includes("export function nightsBetween") && shared.includes("withCalculatedNights"));
check("vitrine calcula noites p/ todos", read("client/src/lib/packages.ts").includes(".map(withCalculatedNights)"));
check("conector calcula noites p/ todos", read("server/services/connector.ts").includes("map(withCalculatedNights)"));
const lisboa = data.packages.find((p) => p.id === "lisboa-jan-2027");
const lisboaNights = Math.round((Date.parse(lisboa.dates.end) - Date.parse(lisboa.dates.start)) / 86400000);
check("Lisboa 5-12/jan = 7 noites calculadas (campo fixo dizia 6)", lisboaNights === 7);
check("sem estrela/nota sem hotel nomeado", read("client/src/components/PackageCard.tsx").includes("hasNamedHotel(pkg)"));
check("hotel do Retiro sem estrela/nota no JSON", retiro?.hotel?.stars === 0 && retiro?.hotel?.rating === 0);
check("pacotes em breve sem preco (ordem 30/dez)", read("client/src/pages/Packages.tsx").includes("comingSoon.packagesTitle") && !read("client/src/pages/Packages.tsx").includes("PackageCard"));
check("FAQ sem credenciais TAAP", !read("server/services/miaKnowledge.ts").includes("credenciais"));
check("Retiro sem manifesto = preco a reconfirmar", retiro?.manifest === null);

if (fail) { console.error(`Retiro Terra Santa: ${fail} falha(s)`); process.exit(1); }
console.log("Retiro Terra Santa: ALL PASS");

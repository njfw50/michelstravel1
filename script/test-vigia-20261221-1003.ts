/**
 * Regressão vigia 21/dez/2026 10:03 EST — 7 defeitos vivos.
 * Rodar: npx tsx script/test-vigia-20261221-1003.ts
 */
import { readFileSync } from "node:fs";
import { miaSemanticTurn, miaExtract } from "../server/services/miaSemantic";
import { buildDealFareBasis, isDealFareBasisValid } from "../shared/dealManifest";

let fail = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : " :: " + JSON.stringify(detail)}`);
  if (!ok) fail++;
};
const read = (p: string) => readFileSync(p, "utf8");
const NOW = new Date("2026-12-21T15:03:00Z");

/* 1. Blog Crônicas: royal legível + some sem posts */
{
  const blog = read("client/src/pages/BlogList.tsx");
  check("1 blog cronicas sem bg-white", !blog.includes('border-y border-[#101E42]/10 bg-white py-24'));
  check("1 blog titulo cronicas branco", blog.includes('tracking-tight text-white">{t("blog.chronicles_title")}'));
  check("1 blog secao some sem posts", blog.includes("!isLoading && (!posts || posts.length === 0) ? null"));
  check("1 blog cards legiveis", blog.includes('text-xl font-extrabold text-white transition-colors group-hover:text-[#E8B65D]'));
}

/* 2. Home: manifesto de preço provado ou fail-closed */
{
  const basis = buildDealFareBasis(
    { origin: "EWR", destination: "MCO", departureDate: "2027-01-20", returnDate: "2027-01-27", price: 210, currency: "USD", source: "live-search", verifiedAt: NOW },
    NOW,
  );
  check("2 manifesto fresco valido", !!basis && basis.route === "EWR->MCO", basis);
  check("2 manifesto confere no cliente", isDealFareBasisValid(basis, { origin: "EWR", destination: "MCO", departureDate: "2027-01-20", returnDate: "2027-01-27", price: 210, currency: "USD" }, NOW));
  check("2 preco trocado quebra manifesto", !isDealFareBasisValid(basis, { origin: "EWR", destination: "MCO", departureDate: "2027-01-20", returnDate: "2027-01-27", price: 199, currency: "USD" }, NOW));
  check("2 sem fonte fail-closed", buildDealFareBasis({ origin: "EWR", destination: "MCO", departureDate: "2027-01-20", price: 210, source: null, verifiedAt: NOW }, NOW) === null);
  check("2 verificacao velha fail-closed", buildDealFareBasis({ origin: "EWR", destination: "MCO", departureDate: "2027-01-20", price: 210, source: "live-search", verifiedAt: new Date(NOW.getTime() - 37 * 3600_000) }, NOW) === null);
  const routes = read("server/routes.ts");
  check("2 servidor filtra sem base", routes.includes("buildDealFareBasis({") && routes.includes("fare_basis ? [{ deal, fare_basis }] : []"));
  const home = read("client/src/pages/Home.tsx");
  check("2 home exige manifesto", home.includes("isDealFareBasisValid(deal.fare_basis"));
}

/* 3. Retiro: sem hotel nomeado, sem estrela/nota */
{
  const data = JSON.parse(read("client/src/data/packages.json"));
  const retiro = data.packages.find((p: any) => p.id === "terra-santa-natal-2026");
  check("3 retiro hotel a confirmar", /a confirmar/i.test(retiro.hotel.name), retiro.hotel);
  check("3 retiro sem estrela/nota no JSON", retiro.hotel.stars === 0 && retiro.hotel.rating === 0, retiro.hotel);
  const shared = read("shared/retiroTerraSanta.ts");
  check("3 retiro fallback sem estrela/nota", shared.includes("stars: 0") && shared.includes("rating: 0"));
  check("3 guard hasNamedHotel", read("client/src/lib/packages.ts").includes("export function hasNamedHotel"));
  check("3 cartao usa guard", read("client/src/components/PackageCard.tsx").includes("hasNamedHotel(pkg)"));
  check("3 pacotes em breve sem comparativo/preco (ordem 30/dez)", read("client/src/pages/Packages.tsx").includes("comingSoon.packagesTitle"));
}

/* 4. Pacotes mobile: coluna nao espreme, link nao corta */
{
  const pkgs = read("client/src/pages/Packages.tsx");
  check("4 pacotes em breve mobile sem tabela", pkgs.includes("comingSoon.headline") && pkgs.includes("max-w-xl"));
  check("4 pacotes em breve CTA WhatsApp inteiro", pkgs.includes("wa.me/18623501161"));
  check("4 pacotes sem preco/cartao", !pkgs.includes("PackageCard") && !pkgs.includes("US$"));
  check("4 nota/link do cartao quebra", read("client/src/components/PackageCard.tsx").includes("min-w-0 break-words"));
}

/* 5. Destinos: FAQ honesto sem preco fresco + contraste */
{
  const dest = read("client/src/pages/Destinos.tsx");
  check("5 titulos brancos sobre royal", !dest.includes('tracking-tight text-[#0B1B3A] md:text-3xl'));
  check("5 faq acompanha estado real", dest.includes("anyFreshPrice") && dest.includes('"_none"'));
  for (const lang of ["pt", "en", "es"]) {
    const d = JSON.parse(read(`client/src/locales/${lang}.json`));
    const faq = d.fase2.destinos.faq;
    check(`5 faq ${lang} honesto sem preco`, !!faq.a1_none && !!faq.a2_none && !/11/.test(faq.a1_none + faq.a2_none), faq.a1_none);
  }
  // Contraste provado: branco sobre royal #0B1B3A
  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (lum("#FFFFFF") + 0.05) / (lum("#0B1B3A") + 0.05);
  check("5 contraste branco/royal >= 7", ratio >= 7, ratio);
}

/* 6. Datas dd/mm/yyyy em PT, mm/dd/yyyy em EN */
{
  const comp = read("client/src/components/LocalizedDateInput.tsx");
  check("6 placeholder PT dd/mm/aaaa", comp.includes('"dd/mm/aaaa"') && comp.includes('"mm/dd/yyyy"'));
  for (const f of ["client/src/components/HotelSearchForm.tsx",
    "client/src/components/CruiseSearchForm.tsx", "client/src/pages/Booking.tsx", "client/src/pages/Profile.tsx"]) {
    const s = read(f);
    check(`6 ${f} sem type=date cru`, !s.includes('type="date"') && s.includes("LocalizedDateInput"));
  }
  check("6 hoteis em breve sem formulario (ordem 30/dez)", read("client/src/pages/Hotels.tsx").includes("comingSoon.hotelsTitle"));
  const form = read("client/src/components/FlightSearchForm.tsx");
  check("6 home data no idioma", form.includes('"dd/MM/yyyy"') && form.includes('"MM/dd/yyyy"'));
}

/* 7. MIA: Natal festa != cidade; viagem nova nao herda */
{
  const festa = miaExtract("Quero passar o Natal em Orlando, saindo de Newark", null, { now: NOW }).state;
  check("7 passar o Natal em Orlando = MCO, nao NAT", festa.destination?.airport === "MCO" && festa.origin?.airport === "EWR", festa);
  check("7 Natal festa vira data 25/dez", festa.departDate === "2026-12-25", festa.departDate);
  const semana = miaExtract("Voo de Newark pra Orlando na semana do Natal", null, { now: NOW }).state;
  check("7 semana do Natal nao e NAT", semana.destination?.airport === "MCO" && semana.origin?.airport === "EWR", semana);
  const cidade = miaExtract("Voo de Natal pra Orlando dia 20 de janeiro de 2027, 1 adulto", null, { now: NOW }).state;
  check("7 de Natal pra Orlando continua cidade NAT", cidade.origin?.airport === "NAT" && cidade.destination?.airport === "MCO", cidade);
  const cidade2 = miaExtract("Quero ir pra Natal dia 20 de janeiro de 2027 saindo de Newark, 2 adultos", null, { now: NOW }).state;
  check("7 pra Natal continua destino NAT", cidade2.destination?.airport === "NAT", cidade2);

  const t1 = miaSemanticTurn("Voo de Newark pro Rio dia 20 de janeiro de 2027, volta dia 27 de janeiro de 2027, 2 adultos e 1 crianca de 7 anos", null, { now: NOW }).decision.state;
  check("7 turno1 Rio 2+1", t1.destination?.airport === "RIO" && t1.adults === 2 && t1.children === 1, t1);
  const t2 = miaExtract("Agora quero voo pra Orlando dia 10 de fevereiro de 2027", t1, { now: NOW }).state;
  check("7 viagem nova nao herda passageiros", t2.destination?.airport === "MCO" && t2.adults === undefined && t2.children === undefined, t2);
  check("7 viagem nova nao herda origem/volta", t2.origin === undefined && t2.returnDate === undefined, t2);
  const t3 = miaExtract("Outra viagem: voo pra Lisboa dia 10 de fevereiro de 2027", t1, { now: NOW }).state;
  check("7 outra viagem zera contexto", t3.destination?.airport === "LIS" && t3.adults === undefined && t3.origin === undefined && t3.returnDate === undefined, t3);
  const t4 = miaExtract("E pra Orlando na mesma data, o resto igual", t1, { now: NOW }).state;
  check("7 referencia mantem passageiros/data", t4.adults === 2 && t4.departDate === "2027-01-20", t4);
}

check("gate roda esta regressao", read("script/gate-pre-deploy.mjs").includes("test-vigia-20261221-1003.ts"));

if (fail) { console.error(`Vigia 21/dez 10:03: ${fail} falha(s)`); process.exit(1); }
console.log("Vigia 21/dez 10:03: ALL PASS");

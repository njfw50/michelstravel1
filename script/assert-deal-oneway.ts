/* Asserts da rodada 10: o clique no card de oferta abre a busca no
   MESMO tipo de viagem que o preço do card (auditoria ChatGPT 29/nov:
   o "DIRECT São Paulo $805.61" é só ida e a home não dizia isso).
   Rodar: npx tsx script/assert-deal-oneway.ts — saída 0 = tudo certo. */
import { buildDealSearchHref } from "../client/src/lib/deal-search";

let pass = 0;
let fail = 0;

function check(name: string, cond: boolean, got: string) {
  if (cond) {
    pass++;
    console.log(`  ok — ${name}`);
  } else {
    fail++;
    console.log(`  FALHOU — ${name} (obteve: ${got})`);
  }
}

function params(href: string) {
  return new URLSearchParams(href.split("?")[1] || "");
}

/* Caso real da auditoria (API ao vivo 29/nov): EWR→GRU 29/dez/2026,
   USD 805.61, United, sem return_date — só ida. */
const saoPaulo = buildDealSearchHref({
  id: 1,
  origin: "EWR",
  destination: "GRU",
  departure_date: "2026-12-29",
});
console.log("São Paulo (só ida):", saoPaulo);
check("só ida abre tripType=one-way", params(saoPaulo).get("tripType") === "one-way", saoPaulo);
check("só ida não leva returnDate", params(saoPaulo).get("returnDate") === null, saoPaulo);
check(
  "só ida mantém origem/destino/data/dealId",
  params(saoPaulo).get("origin") === "EWR" &&
    params(saoPaulo).get("destination") === "GRU" &&
    params(saoPaulo).get("date") === "2026-12-29" &&
    params(saoPaulo).get("dealId") === "1",
  saoPaulo,
);

/* return_date vazia ("") — como a API manda — também é só ida. */
const emptyReturn = buildDealSearchHref({
  id: 2,
  origin: "EWR",
  destination: "GIG",
  departure_date: "2026-12-29",
  return_date: "",
});
check("return_date vazia abre tripType=one-way", params(emptyReturn).get("tripType") === "one-way", emptyReturn);

/* Oferta com volta: abre ida e volta COM a data de volta do card. */
const roundTrip = buildDealSearchHref({
  id: 3,
  origin: "EWR",
  destination: "GRU",
  departure_date: "2026-12-29",
  return_date: "2027-01-12",
});
console.log("Ida e volta:", roundTrip);
check("ida e volta abre tripType=round-trip", params(roundTrip).get("tripType") === "round-trip", roundTrip);
check(
  "ida e volta leva returnDate do card",
  params(roundTrip).get("returnDate") === "2027-01-12",
  roundTrip,
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

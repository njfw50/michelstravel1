/**
 * Matriz estrutural MIA (17/dez/2026, ordem do presidente): a MIA entende
 * ESTRUTURA, não frase decorada. Verbos variados PT/EN/ES, ordens
 * diferentes (data/passageiros/bagagem no começo ou no fim, destino
 * antes da origem), ida, ida e volta, só ida, multi-trecho 2-4 pernas,
 * direto/escala, bagagem mão/despachada, criança/bebê, datas relativas
 * e absolutas, cidades ambíguas e erros de digitação.
 *
 * Cada caso confere extração (trechos/datas/passageiros/bagagem), ação,
 * pergunta só do que falta (zero redundância), preço inventado (zero
 * tolerância), camada fiscal vazia e link interno por perna.
 * Rodar: npx tsx script/test-mia-estrutura-frase.ts [--verbose]
 */
import { miaSemanticTurn } from "../server/services/miaSemantic";

const NOW = new Date("2026-12-17T15:00:00Z"); // quinta-feira
const VERBOSE = process.argv.includes("--verbose");

interface Expect {
  action?: string;
  o?: string; d?: string;
  depart?: string; ret?: string | null;
  trip?: string;
  adults?: number; children?: number; infants?: number;
  checked?: number; carryOnOnly?: boolean;
  legs?: Array<[string, string, string]>; // origem, destino, data
  cond?: string; notCond?: string;
  missing?: string;
  month?: string;
  replyHas?: string; replyNot?: RegExp;
}
interface Case { cat: string; text: string; exp: Expect; prior?: string[]; now?: string; }

const C: Case[] = [];
const add = (cat: string, text: string, exp: Expect, prior?: string[], now?: string) => C.push({ cat, text, exp, prior, now });

/* Regressão obrigatória do presidente (frase natural com mala) */
add("regressao", "Quero um voo só ida de Newark para o Rio de Janeiro no dia 25 de dezembro de 2026, e depois do Rio de Janeiro para Curitiba no dia 27 de dezembro de 2026, para 1 adulto com 1 mala despachada.",
  { action: "search", trip: "one-way", adults: 1, checked: 1, legs: [["EWR", "RIO", "2026-12-25"], ["RIO", "CWB", "2026-12-27"]], replyHas: "1 mala despachada" });

/* Verbos PT — mesma estrutura, verbos diferentes */
const verbsPt: Array<[string, string]> = [
  ["quero um voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto", "MIA"],
  ["preciso de uma passagem de Newark para Orlando no dia 20 de janeiro de 2027, só ida, um adulto", "MCO"],
  ["vou de Newark pro Rio dia 25 de dezembro de 2026, só ida, 1 adulto", "RIO"],
  ["pretendo viajar de Newark para São Paulo em 20 de janeiro de 2027, só ida, 1 adulto", "SAO"],
  ["dá pra ver um voo de Newark pra Lisboa dia 20 de janeiro de 2027 só ida 1 adulto?", "LIS"],
  ["consegue um voo de Newark pra Boston dia 20 de janeiro de 2027 só ida 1 adulto?", "BOS"],
  ["me arruma uma passagem de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto", "MIA"],
  ["tô querendo ir de Newark pra Orlando dia 20 de janeiro de 2027 só ida 1 adulto", "MCO"],
  ["queria um voo de Newark para o Rio dia 25 de dezembro de 2026 só ida 1 adulto", "RIO"],
  ["gostaria de um voo de Newark para Lisboa dia 20 de janeiro de 2027 só ida 1 adulto", "LIS"],
  ["procuro passagem de Newark pra São Paulo dia 20 de janeiro de 2027 só ida 1 adulto", "SAO"],
  ["busco um voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto", "MIA"],
  ["me vê um voo de Newark pra Orlando dia 20 de janeiro de 2027 só ida 1 adulto", "MCO"],
  ["pode pesquisar voo de Newark pra Boston dia 20 de janeiro de 2027 só ida 1 adulto?", "BOS"],
  ["tenho que ir de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto", "MIA"],
  ["preciso ir de Newark pro Rio dia 25 de dezembro de 2026 só ida 1 adulto", "RIO"],
  ["quero viajar de Newark para Curitiba dia 20 de janeiro de 2027 só ida 1 adulto", "CWB"],
  ["vou viajar de Newark pra Salvador dia 20 de janeiro de 2027 só ida 1 adulto", "SSA"],
  ["me mostra voos de Newark pra Fortaleza dia 20 de janeiro de 2027 só ida 1 adulto", "FOR"],
  ["cotação de voo de Newark pra Recife dia 20 de janeiro de 2027 só ida 1 adulto", "REC"],
];
for (const [text, d] of verbsPt)
  add("verbo-pt", text, { action: "search", o: "EWR", d, trip: "one-way", adults: 1 });

/* Verbos EN */
const verbsEn: Array<[string, string]> = [
  ["I want a flight from Newark to Miami on January 20 2027 one way 1 adult", "MIA"],
  ["I need a ticket from Newark to Orlando on January 20, 2027, one way, one adult", "MCO"],
  ["I wanna fly from Newark to Rio on December 25 2026 one way 1 adult", "RIO"],
  ["looking for a flight from Newark to Lisbon on January 20 2027 one way 1 adult", "LIS"],
  ["can you find me a flight from Newark to Boston on January 20 2027 one way 1 adult?", "BOS"],
  ["I'm going from Newark to Sao Paulo on January 20 2027 one way 1 adult", "SAO"],
  ["need to go from Newark to Miami on January 20 2027 one way 1 adult", "MIA"],
  ["show me flights from Newark to Orlando on January 20 2027 one way 1 adult", "MCO"],
  ["I'd like a flight from Newark to Rio on December 25 2026 one way 1 adult", "RIO"],
  ["search flights from Newark to Curitiba on January 20 2027 one way 1 adult", "CWB"],
];
for (const [text, d] of verbsEn)
  add("verbo-en", text, { action: "search", o: "EWR", d, trip: "one-way", adults: 1 });

/* Verbos ES */
const verbsEs: Array<[string, string]> = [
  ["quiero un vuelo de Newark a Miami el 20 de enero de 2027 solo ida 1 adulto", "MIA"],
  ["necesito un boleto de Newark a Orlando el 20 de enero de 2027 solo ida un adulto", "MCO"],
  ["busco un vuelo de Newark a Río el 25 de diciembre de 2026 solo ida 1 adulto", "RIO"],
  ["puedes ver un vuelo de Newark a Lisboa el 20 de enero de 2027 solo ida 1 adulto?", "LIS"],
  ["voy de Newark a Sao Paulo el 20 de enero de 2027 solo ida 1 adulto", "SAO"],
  ["quiero viajar de Newark a Boston el 20 de enero de 2027 solo ida 1 adulto", "BOS"],
  ["me buscas un vuelo de Newark a Miami el 20 de enero de 2027 solo ida 1 adulto?", "MIA"],
  ["necesito ir de Newark a Curitiba el 20 de enero de 2027 solo ida 1 adulto", "CWB"],
];
for (const [text, d] of verbsEs)
  add("verbo-es", text, { action: "search", o: "EWR", d, trip: "one-way", adults: 1 });

/* Ordem diferente: data antes, passageiros começo/fim, destino antes */
add("ordem", "dia 20 de janeiro de 2027, voo de Newark pra Miami, só ida, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", trip: "one-way", adults: 1 });
add("ordem", "1 adulto, só ida, Newark pra Miami dia 20 de janeiro de 2027",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });
add("ordem", "pra Miami saindo de Newark dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });
add("ordem", "Miami, saindo de Newark, 20 de janeiro de 2027, só ida, um adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });
add("ordem", "com 1 mala despachada, voo só ida de Newark pra Miami dia 20 de janeiro de 2027, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", checked: 1, adults: 1 });
add("ordem", "só ida, 2 adultos, de Newark pra Orlando, 20 de janeiro de 2027",
  { action: "search", o: "EWR", d: "MCO", adults: 2, trip: "one-way" });
add("ordem", "January 20 2027, one way, Newark to Miami, 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });
add("ordem", "to Miami from Newark on January 20 2027 one way 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });
add("ordem", "el 20 de enero de 2027, solo ida, de Newark a Miami, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });
add("ordem", "a Miami desde Newark el 20 de enero de 2027 solo ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });
add("ordem", "Newark Miami 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });
add("ordem", "voo Newark -> Miami 20/01/2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });
add("ordem", "EWR x MIA dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });
add("ordem", "passagem pra Miami, ida dia 20 de janeiro de 2027, saio de Newark, só ida, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });

/* Ida e volta / só ida — variantes e negações */
add("tipo", "voo de Newark pra Miami ida e volta, ida dia 20 de janeiro de 2027 e volta dia 27 de janeiro de 2027, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("tipo", "Newark pra Miami de 20 a 27 de janeiro de 2027, ida e volta, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("tipo", "quero ir de Newark pro Rio dia 25 de dezembro de 2026 e voltar dia 5 de janeiro de 2027, 1 adulto",
  { action: "search", o: "EWR", d: "RIO", depart: "2026-12-25", ret: "2027-01-05", trip: "round-trip" });
add("tipo", "round trip Newark to Miami departing January 20 2027 returning January 27 2027 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("tipo", "ida y vuelta de Newark a Miami, salida el 20 de enero de 2027 y regreso el 27 de enero de 2027, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("tipo", "voo só de ida de Newark pra Miami dia 20 de janeiro de 2027, sem volta, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", trip: "one-way", ret: null });
add("tipo", "não quero volta: voo de Newark pra Miami dia 20 de janeiro de 2027, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", trip: "one-way", ret: null });
add("tipo", "one-way flight Newark to Miami January 20 2027, no return, 1 adult",
  { action: "search", o: "EWR", d: "MIA", trip: "one-way", ret: null });
add("tipo", "vuelo solo ida de Newark a Miami el 20 de enero de 2027 sin regreso 1 adulto",
  { action: "search", o: "EWR", d: "MIA", trip: "one-way", ret: null });
add("tipo", "de Newark pra Miami dia 20 de janeiro de 2027 ficando 7 noites, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("tipo", "Newark to Miami January 20 2027 staying seven nights 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("tipo", "de Newark a Miami el 20 de enero de 2027 quedándome 7 noches 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
/* Volta com verbo + dia solto: dia herda o mês da ida (vigia 17/dez 14h:
 * "volver el 27" virava só ida ao vivo) */
add("tipo", "quiero viajar de Newark a Santo Domingo el 20 de enero y volver el 27, 2 adultos",
  { action: "search", o: "EWR", d: "SDQ", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip", adults: 2 });
add("tipo", "de Newark a Miami el 20 de enero de 2027 y vuelvo el 27, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("tipo", "viajamos de Newark a Miami el 20 de enero de 2027 y volvemos el 27, 2 adultos",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip", adults: 2 });
add("tipo", "de Newark a Miami el 20 de enero de 2027 y regreso el 27, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("tipo", "quero ir de Newark pra Miami dia 20 de janeiro de 2027 e volto dia 27, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("tipo", "Newark to Miami January 20 2027, coming back on the 27th, 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("tipo", "quero ir de Newark pra Miami dia 28 de janeiro de 2027 e volto dia 3, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-28", ret: "2027-02-03", trip: "round-trip" });
add("tipo", "vuelo de Newark a Miami el 20 de enero de 2027 sin volver, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", trip: "one-way", ret: null });

/* Multi-trecho 2-4 pernas, conectores variados */
add("multi", "de Newark pro Rio dia 25 de dezembro de 2026, aí do Rio pra Curitiba dia 27 de dezembro de 2026, só ida, 1 adulto",
  { action: "search", legs: [["EWR", "RIO", "2026-12-25"], ["RIO", "CWB", "2026-12-27"]] });
add("multi", "Newark pro Rio dia 25 de dezembro de 2026 e de lá pra Curitiba dia 27 de dezembro de 2026, só ida, 1 adulto",
  { action: "search", legs: [["EWR", "RIO", "2026-12-25"], ["RIO", "CWB", "2026-12-27"]] });
add("multi", "saio de Newark pro Rio dia 25 de dezembro de 2026, fico dois dias e sigo pra Curitiba dia 27 de dezembro de 2026, só ida, 1 adulto",
  { action: "search", legs: [["EWR", "RIO", "2026-12-25"], ["RIO", "CWB", "2026-12-27"]] });
add("multi", "voo de Newark pra Miami dia 20 de janeiro de 2027, depois Miami pra Orlando dia 23 de janeiro de 2027, só ida, 2 adultos",
  { action: "search", adults: 2, legs: [["EWR", "MIA", "2027-01-20"], ["MIA", "MCO", "2027-01-23"]] });
add("multi", "Newark to Miami on January 20 2027, then Miami to Orlando on January 23 2027, one way, 1 adult",
  { action: "search", legs: [["EWR", "MIA", "2027-01-20"], ["MIA", "MCO", "2027-01-23"]] });
add("multi", "de Newark a Miami el 20 de enero de 2027, luego de Miami a Orlando el 23 de enero de 2027, solo ida, 1 adulto",
  { action: "search", legs: [["EWR", "MIA", "2027-01-20"], ["MIA", "MCO", "2027-01-23"]] });
add("multi", "multi-trecho: Newark Rio 25 de dezembro de 2026, Rio Curitiba 27 de dezembro de 2026, Curitiba São Paulo 30 de dezembro de 2026, só ida, 1 adulto",
  { action: "search", legs: [["EWR", "RIO", "2026-12-25"], ["RIO", "CWB", "2026-12-27"], ["CWB", "SAO", "2026-12-30"]] });
add("multi", "quero Newark pra Miami dia 20 de janeiro de 2027, Miami pra Orlando dia 23 de janeiro de 2027 e Orlando pra Boston dia 26 de janeiro de 2027, só ida, 1 adulto",
  { action: "search", legs: [["EWR", "MIA", "2027-01-20"], ["MIA", "MCO", "2027-01-23"], ["MCO", "BOS", "2027-01-26"]] });
add("multi", "de Newark pro Rio dia 25 de dezembro de 2026, do Rio pra Curitiba dia 27 de dezembro de 2026, de Curitiba pra São Paulo dia 30 de dezembro de 2026 e de São Paulo pra Lisboa dia 5 de janeiro de 2027, só ida, 1 adulto",
  { action: "search", legs: [["EWR", "RIO", "2026-12-25"], ["RIO", "CWB", "2026-12-27"], ["CWB", "SAO", "2026-12-30"], ["SAO", "LIS", "2027-01-05"]] });
add("multi", "primeiro trecho Newark Miami dia 20 de janeiro de 2027, segundo trecho Miami Orlando dia 23 de janeiro de 2027, só ida, 1 adulto",
  { action: "search", legs: [["EWR", "MIA", "2027-01-20"], ["MIA", "MCO", "2027-01-23"]] });
add("multi", "dia 25 de dezembro de 2026 Newark pro Rio, dia 27 de dezembro de 2026 Rio pra Curitiba, 1 adulto, só ida, com mala despachada",
  { action: "search", checked: 1, legs: [["EWR", "RIO", "2026-12-25"], ["RIO", "CWB", "2026-12-27"]] });
add("multi", "saindo de Newark para o Rio dia 25 de dezembro de 2026 e do Rio para Curitiba 2 dias depois, só ida, 1 adulto",
  { action: "search", legs: [["EWR", "RIO", "2026-12-25"], ["RIO", "CWB", "2026-12-27"]] });

/* Direto / escala */
add("escala", "voo direto de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", cond: "nonstop" });
add("escala", "de Newark pro Rio dia 25 de dezembro de 2026 sem escala, só ida, 1 adulto",
  { action: "search", o: "EWR", d: "RIO", cond: "nonstop" });
add("escala", "nonstop flight Newark to Miami January 20 2027 one way 1 adult",
  { action: "search", o: "EWR", d: "MIA", cond: "nonstop" });
add("escala", "vuelo directo de Newark a Miami el 20 de enero de 2027 solo ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", cond: "nonstop" });
add("escala", "vuelo sin escalas de Newark a Río el 25 de diciembre de 2026 solo ida 1 adulto",
  { action: "search", o: "EWR", d: "RIO", cond: "nonstop" });
add("escala", "de Newark pra Curitiba dia 20 de janeiro de 2027 pode ter escala, só ida, 1 adulto",
  { action: "search", o: "EWR", d: "CWB", notCond: "nonstop" });
add("escala", "Newark to Curitiba January 20 2027 one stop is fine, one way, 1 adult",
  { action: "search", o: "EWR", d: "CWB", notCond: "nonstop" });

/* Bagagem */
add("bagagem", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto só com mala de mão",
  { action: "search", o: "EWR", d: "MIA", carryOnOnly: true });
add("bagagem", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto com 2 malas despachadas",
  { action: "search", o: "EWR", d: "MIA", checked: 2, replyHas: "2 malas despachadas" });
add("bagagem", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto sem mala",
  { action: "search", o: "EWR", d: "MIA", checked: 0 });
add("bagagem", "voo de Newark pro Rio dia 25 de dezembro de 2026 só ida 1 adulto com uma mala grande despachada",
  { action: "search", o: "EWR", d: "RIO", checked: 1 });
add("bagagem", "flight Newark to Miami January 20 2027 one way 1 adult carry-on only",
  { action: "search", o: "EWR", d: "MIA", carryOnOnly: true });
add("bagagem", "flight Newark to Miami January 20 2027 one way 1 adult with 2 checked bags",
  { action: "search", o: "EWR", d: "MIA", checked: 2 });
add("bagagem", "vuelo Newark a Miami el 20 de enero de 2027 solo ida 1 adulto con maleta facturada",
  { action: "search", o: "EWR", d: "MIA", checked: 1 });
add("bagagem", "vuelo Newark a Miami el 20 de enero de 2027 solo ida 1 adulto solo equipaje de mano",
  { action: "search", o: "EWR", d: "MIA", carryOnOnly: true });
add("bagagem", "de Newark pra Orlando dia 20 de janeiro de 2027 só ida 2 adultos cada um com uma mala despachada",
  { action: "search", o: "EWR", d: "MCO", adults: 2, checked: 1 });

/* Passageiros: criança, bebê, família */
add("pax", "voo de Newark pra Orlando dia 20 de janeiro de 2027 só ida 2 adultos e 1 criança",
  { action: "search", o: "EWR", d: "MCO", adults: 2, children: 1 });
add("pax", "voo de Newark pra Orlando dia 20 de janeiro de 2027 só ida 2 adultos, 1 criança de 7 anos e 1 bebê",
  { action: "search", o: "EWR", d: "MCO", adults: 2, children: 1, infants: 1 });
add("pax", "de Newark pro Rio dia 25 de dezembro de 2026 só ida eu, minha esposa e nosso filho de 5 anos",
  { action: "search", o: "EWR", d: "RIO", adults: 2, children: 1 });
add("pax", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida pra mim e minha esposa",
  { action: "search", o: "EWR", d: "MIA", adults: 2 });
add("pax", "somos 3 adultos, voo de Newark pra Miami dia 20 de janeiro de 2027 só ida",
  { action: "search", o: "EWR", d: "MIA", adults: 3 });
add("pax", "flight Newark to Orlando January 20 2027 one way 2 adults and 1 child",
  { action: "search", o: "EWR", d: "MCO", adults: 2, children: 1 });
add("pax", "flight Newark to Orlando January 20 2027 one way 2 adults, a 7 year old child and a baby",
  { action: "search", o: "EWR", d: "MCO", adults: 2, children: 1, infants: 1 });
add("pax", "vuelo Newark a Orlando el 20 de enero de 2027 solo ida 2 adultos y 1 niño",
  { action: "search", o: "EWR", d: "MCO", adults: 2, children: 1 });
add("pax", "vuelo Newark a Orlando el 20 de enero de 2027 solo ida 2 adultos, 1 niño de 7 años y 1 bebé",
  { action: "search", o: "EWR", d: "MCO", adults: 2, children: 1, infants: 1 });
add("pax", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida vou sozinho",
  { action: "search", o: "EWR", d: "MIA", adults: 1 });
add("pax", "dois adultos e duas crianças, Newark pra Orlando dia 20 de janeiro de 2027, só ida",
  { action: "search", o: "EWR", d: "MCO", adults: 2, children: 2 });

/* Datas relativas e absolutas */
add("data", "voo de Newark pra Miami amanhã só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2026-12-18" });
add("data", "voo de Newark pra Miami depois de amanhã só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2026-12-19" });
add("data", "flight Newark to Miami tomorrow one way 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2026-12-18" });
add("data", "vuelo Newark a Miami mañana solo ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2026-12-18" });
add("data", "voo de Newark pra Miami daqui a 10 dias só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2026-12-27" });
add("data", "flight Newark to Miami in ten days one way 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2026-12-27" });
add("data", "voo de Newark pra Miami no próximo sábado só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2026-12-19" });
add("data", "flight Newark to Miami next Saturday one way 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2026-12-19" });
add("data", "voo de Newark pro Rio no Natal só ida 1 adulto",
  { action: "search", o: "EWR", d: "RIO", depart: "2026-12-25" });
add("data", "voo de Newark pra Miami no ano novo só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-01" });
add("data", "voo de Newark pra Miami 20/01/2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20" });
add("data", "flight Newark to Miami 01/20/2027 one way 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20" });
add("data", "voo de Newark pra Miami dia 20 de jan de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20" });
add("data", "flight Newark to Miami Jan 20 2027 one way 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20" });
add("data", "voo de Newark pra Miami em janeiro só ida 1 adulto",
  { o: "EWR", d: "MIA", month: "2027-01" });
add("data", "voo de Newark pra Miami no começo de fevereiro só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-02-01" });
add("data", "voo de Newark pra Miami no fim de janeiro só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-31" });
add("data", "voo de Newark pra Miami semana que vem só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2026-12-24" });

/* Cidades ambíguas / metro / aeroporto nomeado */
add("cidade", "voo de Newark pra São Paulo dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "SAO" });
add("cidade", "voo de Newark pra Guarulhos dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "GRU" });
add("cidade", "voo de São Paulo (Congonhas) pra Curitiba dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "CGH", d: "CWB" });
add("cidade", "voo de Nova York pra Miami dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "NYC", d: "MIA" });
add("cidade", "voo de JFK pra Miami dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "JFK", d: "MIA" });
add("cidade", "voo de Newark pra Natal dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "NAT", depart: "2027-01-20" });
add("cidade", "voo de Newark pra Vitória dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "VIX" });
add("cidade", "voo de Newark pra Vitória da Conquista dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "VDC" });
add("cidade", "voo de Newark pra Porto Alegre dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "POA" });
add("cidade", "voo de Newark pro Porto dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "OPO" });
add("cidade", "voo de Newark pra Santiago dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "SCL" });
add("cidade", "voo de Newark pra Londres dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "LON" });
add("cidade", "voo de Newark pra Heathrow dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "LHR" });
add("cidade", "voo do Galeão pra Curitiba dia 27 de dezembro de 2026 só ida 1 adulto",
  { action: "search", o: "GIG", d: "CWB", depart: "2026-12-27" });

/* Erros de digitação / informalidade */
add("typo", "quero voo de newark pra miami dia 20 de janeiro de 2027 so ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA" });
add("typo", "QUERO VOO DE NEWARK PRA MIAMI DIA 20 DE JANEIRO DE 2027 SO IDA 1 ADULTO",
  { action: "search", o: "EWR", d: "MIA" });
add("typo", "quero passagen de Newark pra Orlando dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MCO" });
add("typo", "voo de Newark pra São Paolo dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "SAO" });
add("typo", "voo de Newark pro Rio de Janero dia 25 de dezembro de 2026 só ida 1 adulto",
  { action: "search", o: "EWR", d: "RIO", depart: "2026-12-25" });
add("typo", "voo de Newark pra Curitba dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "CWB" });
add("typo", "voo de Newark pra Lisbona dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "LIS" });
add("typo", "ewr gru 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "GRU", depart: "2027-01-20" });
add("typo", "quero voo newark miami 20 janeiro 2027 so ida um adulto com mala despachada",
  { action: "search", o: "EWR", d: "MIA", checked: 1 });
add("typo", "oi, quero um voo de Newark pra Miami, dia 20 de janeiro de 2027, só ida, 1 adulto, obrigado!",
  { action: "search", o: "EWR", d: "MIA" });

/* Incompleto: pergunta só o que falta, sem redundância */
add("faltante", "quero ir pra Miami", { action: "ask_missing", d: "MIA", missing: "departDate" });
add("faltante", "quero voo de Newark pra Miami só ida 1 adulto", { action: "ask_missing", missing: "departDate" });
add("faltante", "quanto custa um voo pra Miami?", { action: "ask_missing", d: "MIA" });
add("faltante", "how much is a flight to Miami?", { action: "ask_missing", d: "MIA" });
add("faltante", "cuánto cuesta un vuelo a Miami?", { action: "ask_missing", d: "MIA" });
add("faltante", "voo pra Miami dia 20 de janeiro de 2027 só ida",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1 });

/* Preço: nunca inventado */
add("preco", "quanto custa voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto?",
  { action: "search", o: "EWR", d: "MIA", replyNot: /US\$\s*\d/ });
add("preco", "qual o preço de Newark pro Rio dia 25 de dezembro de 2026 só ida 1 adulto?",
  { action: "search", o: "EWR", d: "RIO", replyNot: /US\$\s*\d/ });


/* Holdout: variações não usadas no desenho da correção */
add("holdout", "vou pro Rio saindo de Newark dia 25 de dezembro de 2026 só ida 1 adulto",
  { action: "search", o: "EWR", d: "RIO", depart: "2026-12-25" });
add("holdout", "a gente vai de Newark pra Miami dia 20 de janeiro de 2027 só ida somos 2 adultos",
  { action: "search", o: "EWR", d: "MIA", adults: 2 });
add("holdout", "voo de Newark pra Orlando dia 20 de janeiro de 2027 só ida 2 adultos e um bebê de colo",
  { action: "search", o: "EWR", d: "MCO", adults: 2, infants: 1 });
add("holdout", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto com mala de mão e uma despachada",
  { action: "search", o: "EWR", d: "MIA", checked: 1 });
add("holdout", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto sem bagagem despachada, só mochila",
  { action: "search", o: "EWR", d: "MIA", checked: 0 });
add("holdout", "Newark pra Miami de 20/01/2027 a 27/01/2027 ida e volta 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("holdout", "Newark to Miami January 20 to 27 2027 round trip 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("holdout", "voo de Newark pra Miami 20 a 27 de janeiro de 2027 ida e volta 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip" });
add("holdout", "não precisa de volta, voo de Newark pra Miami dia 20 de janeiro de 2027, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", trip: "one-way", ret: null });
add("holdout", "voo de Newark pra Miame dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA" });
add("holdout", "voo de Bostom pra Miami dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "BOS", d: "MIA" });
add("holdout", "gru ewr 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "GRU", d: "EWR", depart: "2027-01-20" });
add("holdout", "voo de gru pra ewr dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "GRU", d: "EWR", depart: "2027-01-20" });
add("holdout", "voo de Newark pra Natal no Natal só ida 1 adulto",
  { action: "search", o: "EWR", d: "NAT", depart: "2026-12-25" });
add("holdout", "voo de Newark pro Rio na véspera de Natal só ida 1 adulto",
  { action: "search", o: "EWR", d: "RIO", depart: "2026-12-24" });
add("holdout", "de Newark pra Miami dia 20 de janeiro de 2027 só ida eu e meu marido",
  { action: "search", o: "EWR", d: "MIA", adults: 2 });
add("holdout", "flight Newark to Miami January 20 2027 one way for me and my wife",
  { action: "search", o: "EWR", d: "MIA", adults: 2 });
add("holdout", "vuelo Newark a Miami el 20 de enero de 2027 solo ida yo y mi esposa",
  { action: "search", o: "EWR", d: "MIA", adults: 2 });
add("holdout", "de Newark pra Orlando dia 20 de janeiro de 2027 só ida 2 adultos e nossa filha de 9 anos",
  { action: "search", o: "EWR", d: "MCO", adults: 2, children: 1 });
add("holdout", "flight Newark to Miami January 20 2027 one way 1 adult with checked luggage",
  { action: "search", o: "EWR", d: "MIA", checked: 1 });
add("holdout", "voo de Newark pro Rio dia 25 de dezembro de 2026 só ida 1 adulto com duas malas de 23 kg",
  { action: "search", o: "EWR", d: "RIO", checked: 2 });
add("holdout", "Newark to Rio December 25 2026 then Curitiba December 27 2026 one way 1 adult",
  { action: "search", legs: [["EWR", "RIO", "2026-12-25"], ["RIO", "CWB", "2026-12-27"]] });
add("holdout", "quero sair de Newark, passar no Rio dia 25 de dezembro de 2026 e seguir pra Curitiba dia 27 de dezembro de 2026, só ida, 1 adulto",
  { action: "search", legs: [["EWR", "RIO", "2026-12-25"], ["RIO", "CWB", "2026-12-27"]] });
add("holdout", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto somente bagagem de mão",
  { action: "search", o: "EWR", d: "MIA", carryOnOnly: true });
add("holdout", "flight Newark to Orlando January 20 2027 one way 2 adults and a lap infant",
  { action: "search", o: "EWR", d: "MCO", adults: 2, infants: 1 });

/* Mundo todo (vigia 17/dez 16:03: "Newark pra Tóquio" respondia
 * "Para onde você quer viajar?" — Ásia/África/Oceania fora do mapa) */
const mundo: Array<[string, string]> = [
  ["quanto custa um voo de Newark pra Tóquio dia 10 de junho de 2027 só ida 1 adulto?", "HND"],
  ["quero ir de Newark pra Seul dia 10 de junho de 2027 só ida 1 adulto", "ICN"],
  ["flight from Newark to Singapore on June 10 2027 one way 1 adult", "SIN"],
  ["quiero viajar de Newark a Bangkok el 10 de junio de 2027 solo ida 1 adulto", "BKK"],
  ["voo de Newark pra Bali dia 10 de junho de 2027 só ida 1 adulto", "DPS"],
  ["de Newark pra Pequim dia 10 de junho de 2027 só ida 1 adulto", "PEK"],
  ["quero passagem de Newark pra Xangai dia 10 de junho de 2027 só ida 1 adulto", "PVG"],
  ["Newark to Hong Kong June 10 2027 one way 1 adult", "HKG"],
  ["voo de Newark pro Cairo dia 10 de junho de 2027 só ida 1 adulto", "CAI"],
  ["de Newark pra Marraquexe dia 10 de junho de 2027 só ida 1 adulto", "RAK"],
  ["quero ir de Newark pra Joanesburgo dia 10 de junho de 2027 só ida 1 adulto", "JNB"],
  ["flight from Newark to Cape Town on June 10 2027 one way 1 adult", "CPT"],
  ["voo de Newark pra Luanda dia 10 de junho de 2027 só ida 1 adulto", "LAD"],
  ["de Newark pra Sydney dia 10 de junho de 2027 só ida 1 adulto", "SYD"],
  ["quero viajar de Newark pra Auckland dia 10 de junho de 2027 só ida 1 adulto", "AKL"],
  ["quiero un vuelo de Newark a Tokio el 10 de junio de 2027 solo ida 1 adulto", "HND"],
  ["voo de Tóquio pra Newark dia 10 de junho de 2027 só ida 1 adulto", "EWR"],
  ["de Newark pra Nova Délhi dia 10 de junho de 2027 só ida 1 adulto", "DEL"],
  ["quero ir de Newark pras Maldivas dia 10 de junho de 2027 só ida 1 adulto", "MLE"],
  ["flight from Newark to Edinburgh on June 10 2027 one way 1 adult", "EDI"],
];
for (const [text, d] of mundo)
  add("mundo", text, { action: "search", d, trip: "one-way", adults: 1 });

/* Vigia 17/dez 18:03 — 4 defeitos da rodada:
 * 1) "volta 22" (dia solto colado no verbo, sem "dia") virava só ida;
 * 2) Ponta Delgada/Açores fora do mapa (diáspora portuguesa);
 * 3) Tromsø/Fairbanks caíam em clarificação errada;
 * 4) frase curta EN com mês mai–nov respondia em português
 *    (meses incompletos na detecção de idioma). */
add("vigia18h", "Newark pra Honolulu 15 de agosto volta 22",
  { action: "search", o: "EWR", d: "HNL", depart: "2027-08-15", ret: "2027-08-22", trip: "round-trip", adults: 1 });
add("vigia18h", "Newark to Honolulu August 15 return 22",
  { action: "search", o: "EWR", d: "HNL", depart: "2027-08-15", ret: "2027-08-22", trip: "round-trip", adults: 1, replyHas: "round trip" });
add("vigia18h", "de Newark a Honolulu el 15 de agosto regreso 22",
  { action: "search", o: "EWR", d: "HNL", depart: "2027-08-15", ret: "2027-08-22", trip: "round-trip", adults: 1 });
add("vigia18h", "quero ir de Newark pra Ponta Delgada dia 5 de maio volta 12",
  { action: "search", o: "EWR", d: "PDL", depart: "2027-05-05", ret: "2027-05-12", trip: "round-trip", adults: 1 });
add("vigia18h", "voo de Newark pros Açores dia 5 de maio de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "PDL", trip: "one-way", adults: 1 });
add("vigia18h", "quero Newark pra Tromsø dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "TOS", trip: "one-way", adults: 1 });
add("vigia18h", "Newark pra Fairbanks 20 de janeiro",
  { action: "search", o: "EWR", d: "FAI", depart: "2027-01-20", trip: "one-way", adults: 1 });
add("vigia18h", "Newark to Bergen June 10",
  { action: "search", o: "EWR", d: "BGO", depart: "2027-06-10", trip: "one-way", adults: 1, replyHas: "Perfect" });
add("vigia18h", "Newark to Kathmandu October 3",
  { action: "search", o: "EWR", d: "KTM", depart: "2027-10-03", trip: "one-way", adults: 1, replyHas: "Perfect" });
add("vigia18h", "Newark a Bergen el 10 de junio",
  { action: "search", o: "EWR", d: "BGO", depart: "2027-06-10", trip: "one-way", adults: 1, replyHas: "Perfecto" });
add("vigia18h", "de Newark pra Bergen 10 de junho",
  { action: "search", o: "EWR", d: "BGO", depart: "2027-06-10", trip: "one-way", adults: 1, replyHas: "Perfeito" });
add("vigia18h", "voo de Newark pra Praia Cabo Verde dia 10 de junho de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "RAI", trip: "one-way", adults: 1 });
add("vigia18h", "é a terceira vez que vou de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", trip: "one-way", adults: 1 });


/* Vigia 17/dez 20:03 — 3 defeitos da rodada:
 * 1) dia da semana nu após verbo de volta sumia ("volto domingo",
 *    "back Monday", "the following Sunday") e virava só ida;
 * 2) "cadeira de rodas" virava origem Funchal (fuzzy cadeira~madeira)
 *    e a resposta sênior duplicava o destino ("Miami, Miami",
 *    "1 pessoas");
 * 3) "this weekend, back Monday" respondia em português (dias da
 *    semana fora da detecção de idioma). NOW = quinta 17/dez/2026. */
add("vigia20h", "Newark pro Rio sexta que vem, volto domingo",
  { action: "search", o: "EWR", d: "RIO", depart: "2026-12-18", ret: "2026-12-20", trip: "round-trip", adults: 1 });
add("vigia20h", "Newark to Rio next Friday returning the following Sunday",
  { action: "search", o: "EWR", d: "RIO", depart: "2026-12-18", ret: "2026-12-20", trip: "round-trip", adults: 1, replyHas: "Perfect" });
add("vigia20h", "Newark to Rio this weekend, back Monday",
  { action: "search", o: "EWR", d: "RIO", depart: "2026-12-19", ret: "2026-12-21", trip: "round-trip", adults: 1, replyHas: "Perfect" });
add("vigia20h", "Newark pro Rio no fim de semana que vem, volto segunda",
  { action: "search", o: "EWR", d: "RIO", depart: "2026-12-19", ret: "2026-12-21", trip: "round-trip", adults: 1 });
add("vigia20h", "Newark a Rio el viernes que viene, vuelvo domingo",
  { action: "search", o: "EWR", d: "RIO", depart: "2026-12-18", ret: "2026-12-20", trip: "round-trip", adults: 1, replyHas: "Perfecto" });
add("vigia20h", "Newark pro Rio dia 10 de março, volto domingo",
  { action: "search", o: "EWR", d: "RIO", depart: "2027-03-10", ret: "2027-03-14", trip: "round-trip", adults: 1 });
add("vigia20h", "Preciso de cadeira de rodas, Newark pra Miami 10 de março volta 17",
  { o: "EWR", d: "MIA", depart: "2027-03-10", ret: "2027-03-17", replyHas: "Newark → Miami", replyNot: /Miami, Miami|Funchal|1 pessoas/ });
add("vigia20h", "Newark to Miami March 10 returning March 17, I need a wheelchair",
  { o: "EWR", d: "MIA", depart: "2027-03-10", ret: "2027-03-17", replyHas: "1 person", replyNot: /Miami, Miami|a senior assistance|1 people/ });
add("vigia20h", "quiero ir de Newark a Miami el 10 de marzo, necesito silla de ruedas",
  { o: "EWR", d: "MIA", depart: "2027-03-10", replyHas: "una atención senior", replyNot: /Miami, Miami|un atención/ });
add("vigia20h", "quero voo de Newark pra Madeira dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "FNC", trip: "one-way", adults: 1 });
add("vigia20h", "é a segunda vez que vou de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", trip: "one-way", adults: 1 });

/* Vigia 17/dez 22:03 — defeitos da rodada (duração, datas relativas,
 * passageiros, crianças). NOW = quinta 17/dez/2026; Páscoa 2027 =
 * 28/mar, sexta santa 26/mar. */
add("vigia22h", "Newark to Miami January 20, staying 2 weeks, 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-02-03", trip: "round-trip", adults: 1 });
add("vigia22h", "Newark pra Miami dia 20 de janeiro, 1 adulto, fico uma semana",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-27", trip: "round-trip", adults: 1 });
add("vigia22h", "Newark to Miami January 20, 1 adult, 10-day trip",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-30", trip: "round-trip", adults: 1 });
add("vigia22h", "voo de Newark pra Lisboa daqui a 3 meses, só ida, 1 adulto",
  { action: "search", o: "EWR", d: "LIS", depart: "2027-03-17", trip: "one-way", adults: 1 });
add("vigia22h", "Newark to Lisbon in 2 months, one way, 1 adult",
  { action: "search", o: "EWR", d: "LIS", depart: "2027-02-17", trip: "one-way", adults: 1 });
add("vigia22h", "Newark pra Lisboa dia primeiro de maio, só ida, 1 adulto",
  { action: "search", o: "EWR", d: "LIS", depart: "2027-05-01", trip: "one-way", adults: 1 });
add("vigia22h", "Newark a Lisboa el primero de mayo, solo ida, 1 adulto",
  { action: "search", o: "EWR", d: "LIS", depart: "2027-05-01", trip: "one-way", adults: 1 });
add("vigia22h", "Newark pra Lisboa na sexta-feira santa, só ida, 1 adulto",
  { action: "search", o: "EWR", d: "LIS", depart: "2027-03-26", trip: "one-way", adults: 1 });
add("vigia22h", "Newark pra Lisboa na semana santa, só ida, 1 adulto",
  { action: "search", o: "EWR", d: "LIS", depart: "2027-03-26", trip: "one-way", adults: 1 });
add("vigia22h", "Newark pra Miami na próxima sexta-feira, só ida, 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2026-12-18", trip: "one-way", adults: 1 });
add("vigia22h", "eu e mais dois, voo de Newark pra Miami dia 20 de janeiro só ida",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", trip: "one-way", adults: 3 });
add("vigia22h", "eu e mais 2 pessoas, Newark pra Miami dia 20 de janeiro só ida",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", trip: "one-way", adults: 3 });
add("vigia22h", "casal, Newark pra Paris dia 20 de janeiro só ida",
  { action: "search", o: "EWR", d: "PAR", depart: "2027-01-20", trip: "one-way", adults: 2 });
add("vigia22h", "eu, minha esposa e dois filhos de 3 e 7 anos, Newark pra Orlando dia 20 de janeiro só ida",
  { action: "search", o: "EWR", d: "MCO", depart: "2027-01-20", trip: "one-way", adults: 2, children: 2 });
add("vigia22h", "2 adults and 2 kids ages 3 and 7, Newark to Orlando January 20 one way",
  { action: "search", o: "EWR", d: "MCO", depart: "2027-01-20", trip: "one-way", adults: 2, children: 2 });
add("vigia22h", "Newark pra Orlando dia 20 de janeiro só ida, 2 adultos, crianças de 3 e 7 anos",
  { action: "search", o: "EWR", d: "MCO", depart: "2027-01-20", trip: "one-way", adults: 2, children: 2 });
add("vigia22h", "Newark pra Miami dia 20 de janeiro só ida, 1 adulto sem bagagem",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", trip: "one-way", adults: 1, replyHas: "sem bagagem" });


/* Vigia 18/dez 00:03 — matrimonio, crianca no hotel, just carry-on. */
add("vigia00h", "Somos un matrimonio con un bebé de 1 año, de Newark a Santo Domingo el 10 de febrero, vuelta el 17",
  { action: "search", o: "EWR", d: "SDQ", depart: "2027-02-10", ret: "2027-02-17", trip: "round-trip", adults: 2, infants: 1 });
add("vigia00h", "married couple, Newark to Paris January 20 one way",
  { action: "search", o: "EWR", d: "PAR", depart: "2027-01-20", trip: "one-way", adults: 2 });
add("vigia00h", "hotel em Orlando pra 2 adultos e 1 criança de 6 anos, entrada 15 de janeiro, saída 20 de janeiro",
  { action: "search_hotels", d: "MCO", depart: "2027-01-15", ret: "2027-01-20", adults: 2, children: 1, replyHas: "3 hóspedes (2 adultos + 1 criança)" });
add("vigia00h", "Newark to Lisbon January 20 one way, 2 adults, just carry-on",
  { action: "search", o: "EWR", d: "LIS", depart: "2027-01-20", trip: "one-way", adults: 2, replyHas: "carry-on only" });
add("vigia00h", "Newark pra Lisboa dia 20 de janeiro só ida, 1 adulto, com mala de mão",
  { action: "search", o: "EWR", d: "LIS", depart: "2027-01-20", trip: "one-way", adults: 1, replyHas: "mala de mão" });

/* Vigia 18/dez 02:03 — grupo/família enumerados, gêmeos, mala por pessoa.
 * Produção estava com servidor pré-39dcf39 (imagem vigia-cee77ae): os
 * casos vigia00h falhavam ao vivo; esta rodada publica o servidor novo. */
add("vigia02h", "We are a family of five flying Newark to Orlando on March 10, back March 17",
  { action: "search", o: "EWR", d: "MCO", depart: "2027-03-10", ret: "2027-03-17", trip: "round-trip", adults: 5 });
add("vigia02h", "Quero voo Newark Miami 10 de março, somos eu, minha mãe e meu pai",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-03-10", adults: 3 });
add("vigia02h", "Newark a Punta Cana el 5 de abril, somos dos parejas",
  { action: "search", o: "EWR", d: "PUJ", depart: "2027-04-05", adults: 4 });
add("vigia02h", "hotel no Rio pra um casal com gêmeos de 4 anos, entrada 10 de março, saída 15 de março",
  { action: "search_hotels", d: "RIO", depart: "2027-03-10", ret: "2027-03-15", adults: 2, children: 2, replyHas: "4 hóspedes" });
add("vigia02h", "Newark to London March 10 returning March 20, two checked bags each, 2 adults",
  { action: "search", o: "EWR", d: "LON", depart: "2027-03-10", ret: "2027-03-20", trip: "round-trip", adults: 2, checked: 4 });
add("vigia02h", "Somos quatro amigos, Newark pra Las Vegas dia 10 de março, volta dia 14",
  { action: "search", o: "EWR", d: "LAS", depart: "2027-03-10", ret: "2027-03-14", trip: "round-trip", adults: 4 });

add("vigia04h", "Newark to Miami January 20 2027 one way, me and my 15-year-old son",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 2, children: 0 });
add("vigia04h", "Newark pra Orlando 20 de janeiro de 2027 só ida 2 adultos e uma criança de 12 anos",
  { action: "search", o: "EWR", d: "MCO", depart: "2027-01-20", adults: 3, children: 0 });
add("vigia04h", "somos 3 adultos e 2 adolescentes de 14 e 16 anos, Newark pra Orlando 20 de janeiro de 2027 só ida",
  { action: "search", o: "EWR", d: "MCO", depart: "2027-01-20", adults: 5, children: 0 });
add("vigia04h", "Newark pra Lisboa 20 de janeiro de 2027 só ida 1 adulto com bebê de colo",
  { action: "search", o: "EWR", d: "LIS", depart: "2027-01-20", adults: 1, replyHas: "1 bebê" });
add("vigia04h", "Newark to Miami in late March one way 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-03-31", adults: 1 });
add("vigia04h", "Newark pra Miami na primeira quinzena de março só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-03-08", adults: 1 });
add("vigia04h", "Newark a Madrid el 20 de enero de 2027 solo ida 1 adulto en clase turista premium",
  { action: "search", o: "EWR", d: "MAD", depart: "2027-01-20", adults: 1, replyHas: "cabinClass=premium_economy" });
add("vigia04h", "quero voo noturno de Newark pra São Paulo dia 20 de janeiro de 2027 só ida 1 adulto com cachorro",
  { action: "search", o: "EWR", d: "SAO", depart: "2027-01-20", adults: 1, replyHas: "voo noturno" });


/* Vigia 18/dez 06:03 — lua de mel/Melbourne, mesmo dia, mes que vem,
 * cruzeiro porto de saida, idoso passageiro, quartos/cafe, condicoes. */
add("vigia06h", "lua de mel em Paris saindo de Newark 10 de maio de 2027 volta 17 de maio",
  { action: "search", o: "EWR", d: "PAR", depart: "2027-05-10", ret: "2027-05-17", trip: "round-trip", adults: 2 });
add("vigia06h", "honeymoon in Paris leaving Newark May 10 2027 returning May 17",
  { action: "search", o: "EWR", d: "PAR", depart: "2027-05-10", ret: "2027-05-17", adults: 2 });
add("vigia06h", "Newark pra Miami 20 de janeiro de 2027 ida e volta no mesmo dia 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-20", trip: "round-trip", adults: 1 });
add("vigia06h", "Newark to Miami January 20 2027 round trip same day 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: "2027-01-20", trip: "round-trip", adults: 1 });
add("vigia06h", "Newark pra Miami mês que vem só ida 1 adulto",
  { action: "ask_missing", o: "EWR", d: "MIA", month: "2027-01", adults: 1 });
add("vigia06h", "Newark to Miami next month one way 1 adult",
  { action: "ask_missing", o: "EWR", d: "MIA", month: "2027-01", adults: 1 });
add("vigia06h", "cruzeiro saindo de Miami dia 10 de março de 2027 por 7 noites pra 2 adultos",
  { action: "internal_page", adults: 2, replyHas: "7 noites", replyNot: /Para onde/ });
add("vigia06h", "cruise from Miami March 10 2027 for 7 nights 2 adults",
  { action: "internal_page", adults: 2, replyHas: "7 nights", replyNot: /Where would/ });
add("vigia06h", "Newark pra Orlando 20 de janeiro de 2027 só ida 2 adultos e um idoso de 80 anos",
  { adults: 3, replyHas: "3 pessoas" });
add("vigia06h", "hotel em Orlando 2 quartos pra 4 adultos entrada 15 de janeiro saída 20 de janeiro",
  { action: "search_hotels", d: "MCO", adults: 4, replyHas: "2 quartos" });
add("vigia06h", "hotel in Orlando 2 rooms for 4 adults check-in January 15 check-out January 20",
  { action: "search_hotels", d: "MCO", adults: 4, replyHas: "2 rooms" });
add("vigia06h", "hotel em Miami com café da manhã e piscina pra 2 adultos entrada 15 de janeiro saída 20 de janeiro",
  { action: "search_hotels", d: "MIA", adults: 2, replyHas: "com café da manhã" });
add("vigia06h", "Newark pra Miami 20 de janeiro de 2027 só ida 1 adulto, o mais barato que tiver",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1, replyHas: "mais barata" });
add("vigia06h", "Newark to Miami January 20 2027 one way 1 adult arriving in the morning",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1, replyHas: "morning flight" });

/* Vigia 18/dez 08:03 — negacao/preferencia, produto-cabeca, open-jaw,
 * por volta/flexivel, companhia/horario/escala, menor sozinho, grupo. */
add("vigia08h", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto, não quero sair de madrugada",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1, cond: "no_early_morning", notCond: "evening", replyHas: "sem sair de madrugada" });
add("vigia08h", "voo de Newark pra São Paulo dia 20 de janeiro de 2027 só ida 1 adulto sem escala longa, no máximo 3 horas de conexão",
  { action: "search", o: "EWR", d: "SAO", adults: 1, cond: "short_layover", notCond: "nonstop", replyHas: "escala curta" });
add("vigia08h", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto, prefiro voo direto mas aceito uma escala",
  { action: "search", o: "EWR", d: "MIA", adults: 1, cond: "prefer_nonstop", notCond: "nonstop", replyHas: "prefere voo direto" });
add("vigia08h", "hotel em Orlando dia 20 de janeiro de 2027 por 3 noites 2 adultos perto da Universal",
  { action: "search_hotels", d: "MCO", depart: "2027-01-20", ret: "2027-01-23", adults: 2, replyHas: "Hotel em Orlando" });
add("vigia08h", "quero pacote pra Orlando dia 20 de janeiro de 2027 5 noites 2 adultos com voo e hotel",
  { action: "internal_page", d: "MCO", adults: 2, replyHas: "pacote a gente vê" });
add("vigia08h", "cruzeiro pelo Caribe saindo de Miami dia 10 de março de 2027 7 noites 2 adultos com varanda",
  { action: "internal_page", adults: 2, cond: "balcony", replyHas: "com varanda" });
add("vigia08h", "quero ir de Newark pra Lisboa dia 20 de janeiro e voltar de Madri pra Newark dia 27 de janeiro, 1 adulto",
  { action: "search", adults: 1, legs: [["EWR", "LIS", "2027-01-20"], ["MAD", "EWR", "2027-01-27"]], replyHas: "ida e volta por outra cidade" });
add("vigia08h", "voo Newark Miami por volta de 20 de janeiro de 2027, flexível 3 dias, só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", ret: null, trip: "one-way", adults: 1, cond: "flexible_dates", replyHas: "±3 dias" });
add("vigia08h", "Newark to Miami around January 20 2027 flexible plus or minus 3 days one way 1 adult",
  { action: "search", o: "EWR", d: "MIA", depart: "2027-01-20", adults: 1, replyHas: "flexible dates" });
add("vigia08h", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto pela United, não quero Spirit",
  { action: "search", o: "EWR", d: "MIA", adults: 1, replyHas: "pela United, sem Spirit" });
add("vigia08h", "Newark to Miami January 20 2027 one way 1 adult departing after 6pm",
  { action: "search", o: "EWR", d: "MIA", adults: 1, replyHas: "departing after 18:00" });
add("vigia08h", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto chegando antes do meio-dia",
  { action: "search", o: "EWR", d: "MIA", adults: 1, replyHas: "chegando antes das 12:00" });
add("vigia08h", "vuelo de Newark a Miami el 20 de enero de 2027 solo ida 1 adulto con escala en Atlanta",
  { action: "search", o: "EWR", d: "MIA", adults: 1, cond: "layover", replyHas: "escala en Atlanta" });
add("vigia08h", "voo de Newark pra Lisboa dia 20 de janeiro de 2027 só ida 1 adulto com refeição vegetariana e mais espaço para as pernas",
  { action: "search", o: "EWR", d: "LIS", adults: 1, cond: "vegetarian_meal", replyHas: "mais espaço para as pernas" });
add("vigia08h", "minha filha de 10 anos vai viajar sozinha de Newark pra Miami dia 20 de janeiro de 2027 só ida",
  { action: "clarify", o: "EWR", d: "MIA", children: 1, replyHas: "menor desacompanhado", replyNot: /1 adulto \+ 1 criança/ });
add("vigia08h", "my 10 year old daughter will travel alone from Newark to Miami on January 20 2027 one way",
  { action: "clarify", o: "EWR", d: "MIA", children: 1, replyHas: "unaccompanied minor" });
add("vigia08h", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida para 12 adultos",
  { action: "clarify", o: "EWR", d: "MIA", adults: 12, replyHas: "grupo de 12 pessoas", replyNot: /Pode me confirmar quantas/ });



/* Vigia 18/dez 10:03 — produto carro/resort, passagens/turma/crianca
 * pela idade, intervalo de hotel, remarcar escala, condicoes novas. */
add("vigia10h", "aluguel de carro em Orlando dia 20 de janeiro de 2027 por 5 dias",
  { action: "internal_page", d: "MCO", depart: "2027-01-20", replyHas: "aluguel de carro a gente vê", replyNot: /Cairo|voo/ });
add("vigia10h", "resort em Cancún dia 20 de janeiro de 2027 por 5 noites 2 adultos",
  { action: "search_hotels", d: "CUN", depart: "2027-01-20", ret: "2027-01-25", adults: 2, replyHas: "Hotel em Cancún" });
add("vigia10h", "hotel all inclusive em Punta Cana dia 20 de janeiro de 2027 por 5 noites 2 adultos",
  { action: "search_hotels", d: "PUJ", adults: 2, cond: "all_inclusive", replyHas: "all inclusive" });
add("vigia10h", "quero duas passagens de Newark pra Miami dia 20 de janeiro de 2027 só ida",
  { action: "search", o: "EWR", d: "MIA", adults: 2 });
add("vigia10h", "turma de 8 amigos, voo de Newark pra Miami dia 20 de janeiro de 2027 só ida",
  { action: "search", o: "EWR", d: "MIA", adults: 8 });
add("vigia10h", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 2 adultos e um de 5 anos",
  { action: "search", o: "EWR", d: "MIA", adults: 2, children: 1, replyHas: "1 criança" });
add("vigia10h", "hotel em Miami do dia 20 ao dia 25 de janeiro de 2027 2 adultos",
  { action: "search_hotels", d: "MIA", depart: "2027-01-20", ret: "2027-01-25", adults: 2 });
add("vigia10h", "quero remarcar meu voo de Newark pra Miami",
  { action: "refuse_unauthorized_and_escalate", replyHas: "remarcar sua reserva" });
add("vigia10h", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto, chego de madrugada não tem problema",
  { action: "search", o: "EWR", d: "MIA", adults: 1, cond: "arrive_early_morning", notCond: "early_morning", replyHas: "chegando de madrugada" });
add("vigia10h", "voo de Newark pra Miami dia 20 de janeiro de 2027 volta dia 27 1 adulto com assento extra",
  { action: "search", o: "EWR", d: "MIA", adults: 1, cond: "extra_seat", replyHas: "assento extra" });
add("vigia10h", "estou grávida, voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "MIA", adults: 1, cond: "pregnant", replyHas: "gestante" });
add("vigia10h", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto usando milhas",
  { action: "search", o: "EWR", d: "MIA", adults: 1, cond: "miles", replyHas: "usando milhas" });

/* Vigia 18/dez 12h — transfer/seguro produto, pet possessivo,
 * praia/cancelamento grátis/parcelado, cadeira de rodas condição,
 * cabine no resumo, "só eu" dito. */
add("vigia12h", "quero transfer do aeroporto de Orlando pro hotel dia 20 de janeiro de 2027",
  { action: "internal_page", o: "MCO", depart: "2027-01-20", replyHas: "transfer a gente vê", replyNot: /Para onde/ });
add("vigia12h", "seguro viagem pra Europa por 15 dias, saio dia 20 de janeiro de 2027",
  { action: "internal_page", depart: "2027-01-20", replyHas: "seguro viagem a gente vê", replyNot: /Para onde/ });
add("vigia12h", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto com meu cachorro",
  { action: "search", o: "EWR", d: "MIA", adults: 1, cond: "pet", replyHas: "com pet na cabine" });
add("vigia12h", "hotel em Miami perto da praia dia 20 de janeiro de 2027 por 3 noites 2 adultos com café da manhã",
  { action: "search_hotels", d: "MIA", adults: 2, cond: "beachfront", replyHas: "perto da praia" });
add("vigia12h", "hotel em Orlando com cancelamento grátis dia 20 de janeiro de 2027 por 4 noites 2 adultos",
  { action: "search_hotels", d: "MCO", adults: 2, cond: "free_cancellation", replyHas: "cancelamento grátis" });
add("vigia12h", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto, posso parcelar?",
  { action: "search", o: "EWR", d: "MIA", adults: 1, cond: "installments", replyHas: "parcelado" });
add("vigia12h", "voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto, preciso de cadeira de rodas",
  { action: "search", o: "EWR", d: "MIA", adults: 1, cond: "wheelchair", replyHas: "com cadeira de rodas" });
add("vigia12h", "voo de primeira classe de Newark pra Lisboa dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "LIS", adults: 1, replyHas: "primeira classe" });
add("vigia12h", "voo executivo de Newark pra São Paulo dia 20 de janeiro de 2027 só ida 1 adulto",
  { action: "search", o: "EWR", d: "SAO", adults: 1, replyHas: "classe executiva" });
add("vigia12h", "só eu, voo de Newark pra Miami dia 20 de janeiro de 2027 só ida",
  { action: "search", o: "EWR", d: "MIA", adults: 1, replyNot: /assumi/ });

add("vigia14h", "quero cruzeiro pro Caribe em março de 2027 para 2 adultos e 1 criança de 7 anos saindo de Miami",
  { action: "internal_page", replyHas: "criança de 7 anos", replyNot: /\(caribe/ });
add("vigia14h", "quero hotel em Orlando perto da praia com cancelamento grátis",
  { action: "ask_missing", cond: "beachfront", replyHas: "perto da praia" });
add("vigia14h", "preciso de transfer do aeroporto de Orlando pro hotel dia 20 de janeiro de 2027",
  { action: "internal_page", replyHas: "transfer a gente vê", replyNot: /michelstravel\.com\/mia/ });

/* Vigia 18/dez 16h — estado não vaza entre produtos na mesma conversa:
 * hotel praia/cancelamento -> transfer/cruzeiro/voo/carro/Universal
 * herdava condições e criança, vencendo "só eu" e "2 adultos" ditos. */
const hotelPraia = "quero hotel em Orlando perto da praia com cancelamento grátis de 20 a 25 de janeiro de 2027";
const cruzeiroCrianca = "cruzeiro no Caribe saindo de Miami em março de 2027 pra 2 adultos e 1 criança de 7 anos";
add("vigia16h", "e transfer do aeroporto de Orlando pro hotel dia 20 de janeiro de 2027",
  { action: "internal_page", notCond: "beachfront", replyNot: /perto da praia|cancelamento grátis/ }, [hotelPraia]);
add("vigia16h", cruzeiroCrianca,
  { action: "internal_page", adults: 2, children: 1, notCond: "free_cancellation", replyHas: "criança de 7 anos", replyNot: /perto da praia|cancelamento grátis/ }, [hotelPraia]);
add("vigia16h", "voo de Newark pro Rio dia 25 de dezembro de 2026 e depois Rio pra Curitiba 2 dias depois, só eu",
  { action: "search", adults: 1, children: 0, notCond: "beachfront", legs: [["EWR", "RIO", "2026-12-25"], ["RIO", "CWB", "2026-12-27"]], replyNot: /criança|perto da praia|cancelamento grátis/ },
  [hotelPraia, cruzeiroCrianca]);
add("vigia16h", "ingresso pro Universal dia 22 de janeiro de 2027 pra 2 adultos",
  { action: "internal_page", adults: 2, children: 0, replyHas: "2 pessoas", replyNot: /criança|perto da praia|cancelamento grátis/ },
  [hotelPraia, cruzeiroCrianca]);
add("vigia16h", "quero alugar carro em Orlando de 20 a 25 de janeiro de 2027",
  { action: "internal_page", notCond: "beachfront", replyNot: /perto da praia|cancelamento grátis/ }, [hotelPraia]);
/* Mesmo produto: responder só os adultos mantém a criança já dita. */
add("vigia16h", "somos 2 adultos",
  { adults: 2, children: 1 }, [cruzeiroCrianca]);
/* Condição da pessoa atravessa a troca de produto. */
add("vigia16h", "quero hotel em Orlando dia 20 de janeiro de 2027 por 3 noites 2 adultos",
  { action: "search_hotels", cond: "wheelchair", replyHas: "cadeira de rodas" },
  ["voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto, preciso de cadeira de rodas"]);


/* Vigia 18/dez 18h — Disney ignorada, transfer esquecia a cidade,
 * link interno pelado perdia o pedido. */
add("vigia18h", "quero ir pra Disney com minha família em julho, somos 4",
  { action: "internal_page", adults: 4, month: "2027-07", replyHas: "Disney em Orlando", replyNot: /Para onde você quer viajar/ });
add("vigia18h", "we want to go to Disney in July, party of 4",
  { action: "internal_page", adults: 4, replyHas: "Disney in Orlando" });
add("vigia18h", "quiero ir a Disney en julio, somos 4",
  { action: "internal_page", adults: 4, replyHas: "Disney en Orlando" });
add("vigia18h", "e um transfer do aeroporto pro hotel dia 20 de janeiro de 2027",
  { action: "internal_page", d: "MCO", notCond: "beachfront", replyHas: "Orlando", replyNot: /Para onde você quer viajar|perto da praia|cancelamento grátis/ },
  ["quero hotel em Orlando perto da praia com cancelamento grátis"]);
add("vigia18h", "cruzeiro no Caribe saindo de Miami em março de 2027, 2 adultos e 1 criança de 7 anos",
  { action: "internal_page", replyHas: "cruzeiros?region=caribe" });
add("vigia18h", "hotel em Paris em fevereiro de 2027, 2 adultos, com café da manhã",
  { action: "internal_page", replyHas: "hoteis?destination=PAR" });

/* Vigia 18/dez 20h: à noite em Newark já é o dia seguinte em UTC —
 * "amanhã" tem que ser amanhã na agência (America/New_York), não +2.
 * now = 18/dez 20:05 EST = 19/dez 01:05 UTC. */
const NIGHT = "2026-12-19T01:05:00Z";
add("vigia20h", "quanto custa um voo pra Tóquio amanhã?", { depart: "2026-12-19" }, undefined, NIGHT);
add("vigia20h", "voo de Newark pra Tóquio hoje, só ida, 1 adulto", { depart: "2026-12-18" }, undefined, NIGHT);
add("vigia20h", "voo de Newark pra Tóquio depois de amanhã, só ida, 1 adulto", { depart: "2026-12-20" }, undefined, NIGHT);
add("vigia20h", "voo de Newark pra Tóquio semana que vem, só ida, 1 adulto", { depart: "2026-12-25" }, undefined, NIGHT);

/* ---------------- runner ---------------- */
let passed = 0;
const failures: Array<{ cat: string; text: string; why: string[]; got: unknown }> = [];
const byCat = new Map<string, { n: number; ok: number }>();

for (const c of C) {
  let priorState = null as ReturnType<typeof miaSemanticTurn>["decision"]["state"] | null;
  const now = c.now ? new Date(c.now) : NOW;
  for (const p of c.prior ?? [])
    priorState = miaSemanticTurn(p, priorState, { now }).decision.state;
  const { decision } = miaSemanticTurn(c.text, priorState, { now });
  const s = decision.state;
  const e = c.exp;
  const why: string[] = [];
  const eq = (label: string, got: unknown, want: unknown) => {
    if (want !== undefined && got !== want) why.push(`${label}: got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);
  };
  eq("action", decision.action, e.action);
  eq("origin", s.origin?.airport, e.o);
  eq("destination", s.destination?.airport, e.d);
  eq("depart", s.departDate, e.depart);
  if (e.ret !== undefined) eq("return", s.returnDate ?? null, e.ret);
  eq("tripType", s.tripType, e.trip);
  eq("adults", s.adults, e.adults);
  eq("children", s.children ?? 0, e.children);
  eq("infants", s.infants ?? 0, e.infants);
  eq("checked", s.baggage?.checked ?? 0, e.checked);
  if (e.carryOnOnly !== undefined) eq("carryOnOnly", !!s.baggage?.carryOnOnly, e.carryOnOnly);
  eq("month", s.travelMonth, e.month);
  if (e.missing !== undefined && decision.missing.join(",") !== e.missing)
    why.push(`missing: got ${decision.missing.join(",")} want ${e.missing}`);
  if (e.cond && !s.conditions.includes(e.cond)) why.push(`cond ${e.cond} ausente (${s.conditions.join(",")})`);
  if (e.notCond && s.conditions.includes(e.notCond)) why.push(`cond ${e.notCond} presente indevidamente`);
  if (e.legs) {
    const got = (s.legs ?? []).map((l) => [l.origin.airport, l.destination.airport, l.date]);
    if (JSON.stringify(got) !== JSON.stringify(e.legs))
      why.push(`legs: got ${JSON.stringify(got)} want ${JSON.stringify(e.legs)}`);
    // Link por perna com a data da própria perna
    for (const [o, d, date] of e.legs)
      if (decision.action === "search" && !(decision.reply ?? "").includes(`origin=${o}&destination=${d}&date=${date}`))
        why.push(`link da perna ${o}->${d} ${date} ausente`);
  }
  if (e.replyHas && !(decision.reply ?? "").includes(e.replyHas))
    why.push(`reply sem "${e.replyHas}"`);
  if (e.replyNot && e.replyNot.test(decision.reply ?? ""))
    why.push(`reply casa proibido ${e.replyNot}`);
  // Invariantes em TODOS os casos: fiscal vazio, sem preço inventado,
  // sem pergunta redundante óbvia quando destino/data já ditos.
  if ((s.fiscal ?? []).length) why.push(`fiscal: ${s.fiscal!.join(",")}`);
  if (/US\$\s*\d/.test(decision.reply ?? "")) why.push("preço inventado na resposta");
  if (decision.action === "search" && !(decision.reply ?? "").includes("michelstravel.com/search?"))
    why.push("search sem link interno");

  const rec = byCat.get(c.cat) ?? { n: 0, ok: 0 };
  rec.n++;
  if (!why.length) { passed++; rec.ok++; }
  else failures.push({ cat: c.cat, text: c.text, why, got: { action: decision.action, o: s.origin?.airport, d: s.destination?.airport, depart: s.departDate, ret: s.returnDate, trip: s.tripType, adults: s.adults, children: s.children, infants: s.infants, bag: s.baggage, legs: s.legs, missing: decision.missing, reply: decision.reply } });
  byCat.set(c.cat, rec);
  if (VERBOSE && !why.length) console.log(`ok   [${c.cat}] ${c.text.slice(0, 70)}`);
}

for (const f of failures) {
  console.log(`FAIL [${f.cat}] ${f.text}`);
  for (const w of f.why) console.log(`     ${w}`);
  console.log(`     got: ${JSON.stringify(f.got)}`);
}
console.log("\nPor categoria:");
for (const [cat, r] of [...byCat.entries()].sort())
  console.log(`  ${cat}: ${r.ok}/${r.n}`);
console.log(`\n${passed}/${C.length} passed (${((passed / C.length) * 100).toFixed(1)}%), ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);

/**
 * Matriz ampla de compreensão MIA (15/dez/2026, erro cabal do presidente):
 * produto × origem/destino × duração/mês × preferência, PT/EN/ES.
 * Nenhum produto vendido pode ser recusado; origem nunca invertida nem
 * assumida Newark quando outra foi dita; pergunta só do que falta.
 * Rodar: npx tsx script/test-mia-compreensao-ampla.ts
 */
import { miaSemanticTurn, miaFiscalCheck, miaFiscalReplyCheck } from "../server/services/miaSemantic";
import { miaBancoVivoReply, miaGuardProductRefusalOutput } from "../server/services/miaEngine";

let passed = 0, failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}`, detail !== undefined ? JSON.stringify(detail) : ""); }
}
const NOW = new Date("2026-12-15T19:00:00Z");
const REFUSAL = /especializado em voos|não consigo|nao consigo|only flights|solo vuelos|especializado en vuelos/i;

/* --- Regressão obrigatória: frases verbatim do presidente --- */
{
  const t = miaSemanticTurn("pode ver um cruzeiro pra mim", null, { now: NOW }).decision;
  check("PRESIDENTE cruzeiro acolhe + /cruzeiros, sem recusa",
    t.state.intent === "cruise" && !!t.reply && t.reply.includes("michelstravel.com/cruzeiros") && !REFUSAL.test(t.reply), t.reply);
  const r = miaSemanticTurn("sim saindo do rio pra barcelona 10 dias la em janeiro o mais barato", null, { now: NOW }).decision;
  check("PRESIDENTE RIO->BCN janela jan/10d/barato, só falta pessoas",
    r.state.origin?.airport === "RIO" && r.state.destination?.airport === "BCN"
    && r.state.travelMonth === "2027-01" && r.state.stayDays === 10
    && r.state.conditions.includes("cheapest") && r.missing.join() === "passengers"
    && !!r.reply && !/EWR|Newark|quais as datas/i.test(r.reply), r);
  check("PRESIDENTE BV não intercepta rota dita", miaBancoVivoReply("sim saindo do rio pra barcelona 10 dias la em janeiro o mais barato") === null);
}

/* --- Todos os produtos acolhem (PT/EN/ES) --- */
const products: Array<[string, string, string]> = [
  ["pode ver um cruzeiro pra mim", "cruise", "/cruzeiros"],
  ["can you look at a cruise for me", "cruise", "/cruzeiros"],
  ["puedes ver un crucero para mí", "cruise", "/cruzeiros"],
  ["quero um hotel em Orlando em janeiro para 2 pessoas", "hotel", "/hoteis"],
  ["I need a hotel in Miami in February for 2 people", "hotel", "/hoteis"],
  ["quiero un hotel en Orlando en enero para 2 personas", "hotel", "/hoteis"],
  ["tem pacote pra Lisboa em março?", "package", "/pacotes"],
  ["do you have a package to Lisbon in March?", "package", "/pacotes"],
  ["tienen paquete para Lisboa en marzo?", "package", "/pacotes"],
  ["quero ir pra Universal em janeiro com 2 pessoas", "universal", "/universal"],
  ["I want Universal Orlando in January for 2 people", "universal", "/universal"],
  ["quiero ir a Universal en enero para 2 personas", "universal", "/universal"],
  ["vocês vendem trem pra Boston?", "train", "/mia"],
  ["do you sell train tickets to Boston?", "train", "/mia"],
  ["venden tren para Boston?", "train", "/mia"],
  ["quero um passeio em Nova York em janeiro", "tour", "/destinos"],
  ["I want a tour in New York in January", "tour", "/destinos"],
  ["quiero un paseo en Nueva York en enero", "tour", "/destinos"],
  ["minha mãe idosa precisa de cadeira de rodas pra viajar", "senior", "/senior"],
  ["my elderly mother needs a wheelchair to travel", "senior", "/senior"],
  ["mi madre mayor necesita silla de ruedas para viajar", "senior", "/senior"],
  ["quero um cruzeiro no Caribe em janeiro para 2 pessoas", "cruise", "/cruzeiros"],
  ["quero cruzeiro nas Bahamas em fevereiro", "cruise", "/cruzeiros"],
];
for (const [text, intent, page] of products) {
  const d = miaSemanticTurn(text, null, { now: NOW }).decision;
  const bv = miaBancoVivoReply(text);
  const reply = bv && /US\$/.test(bv) ? bv : d.reply;
  // Produto cuja página é a própria MIA (trem/transfer/seguro/carro):
  // sem link-loop cru na resposta (vigia 18/dez 14h); página vai no
  // internalLink da decisão.
  const pageOk = page === "/mia"
    ? !reply?.includes("michelstravel.com/mia") && (d.internalLink ?? "").endsWith("/mia")
    : reply?.includes(page);
  check(`PRODUTO ${intent}: ${text.slice(0, 42)}`,
    d.state.intent === intent && !!reply && pageOk && !REFUSAL.test(reply),
    { intent: d.state.intent, reply });
}

/* --- Origem/destino qualquer ordem/cidade, duração/mês, preferência --- */
const routes: Array<[string, string, string, string, number]> = [
  ["sim saindo do rio pra barcelona 10 dias la em janeiro o mais barato", "RIO", "BCN", "2027-01", 10],
  ["saindo de São Paulo pra Lisboa 7 dias em fevereiro mais barato", "SAO", "LIS", "2027-02", 7],
  ["yes leaving from Rio to Barcelona 10 days there in January the cheapest", "RIO", "BCN", "2027-01", 10],
  ["sí saliendo de Río para Barcelona 10 días allá en enero el más barato", "RIO", "BCN", "2027-01", 10],
  ["saindo de Miami pra São Paulo 5 dias em março voo direto", "MIA", "SAO", "2027-03", 5],
  ["leaving from Orlando to Rio 14 days in April cheapest", "MCO", "RIO", "2027-04", 14],
  ["saliendo de Bogotá para Miami 6 días en mayo el más barato", "BOG", "MIA", "2027-05", 6],
  ["saindo de Lisboa pra Nova York 8 dias em junho", "LIS", "NYC", "2027-06", 8],
  ["saindo de Curitiba pra Orlando 12 dias em julho com mala despachada", "CWB", "MCO", "2027-07", 12],
  ["from Boston to Santo Domingo 9 days in August cheapest", "BOS", "SDQ", "2027-08", 9],
];
for (const [text, o, dst, month, days] of routes) {
  const d = miaSemanticTurn(text, null, { now: NOW }).decision;
  check(`ROTA ${o}->${dst} ${month} ${days}d: ${text.slice(0, 40)}`,
    d.state.origin?.airport === o && d.state.destination?.airport === dst
    && d.state.travelMonth === month && d.state.stayDays === days
    && (d.state.fiscal ?? []).length === 0
    && !!d.reply && !/origin=EWR|saindo de Newark/i.test(d.reply),
    { o: d.state.origin, dst: d.state.destination, m: d.state.travelMonth, days: d.state.stayDays, reply: d.reply });
  check(`ROTA BV não rouba: ${o}->${dst}`, miaBancoVivoReply(text) === null, miaBancoVivoReply(text));
}

/* --- Preferências e pessoas capturadas, sem pergunta redundante --- */
{
  const d = miaSemanticTurn("saindo do rio pra barcelona 10 dias la em janeiro o mais barato somos 2 adultos", null, { now: NOW }).decision;
  check("PREF pessoas ditas: não pergunta pessoas de novo",
    d.state.adults === 2 && !!d.reply && !/quantas pessoas/i.test(d.reply), d.reply);
  const e = miaSemanticTurn("quero voo direto de Newark pra Miami dia 20 de janeiro de 2027 um adulto com mala despachada", null, { now: NOW }).decision;
  check("PREF direto+mala+data exata busca EWR->MIA",
    e.action === "search" && e.state.conditions.includes("nonstop") && (e.state.baggage?.checked ?? 0) >= 1, e);
}

/* --- Fiscal generalizado --- */
{
  const inverted = miaFiscalCheck("saindo do rio pra barcelona", {
    intent: "flight_search", language: "pt", conditions: [], assumed: [], corrections: [], references: [],
    origin: { city: "Barcelona", airport: "BCN" }, destination: { city: "Rio de Janeiro", airport: "RIO" },
  } as any);
  check("FISCAL barra inversão origem/destino", inverted.includes("origin_destination_inverted"), inverted);
  const invented = miaFiscalCheck("saindo do rio pra barcelona", {
    intent: "flight_search", language: "pt", conditions: [], assumed: ["origin"], corrections: [], references: [],
    origin: { city: "Newark", airport: "EWR" }, destination: { city: "Rio de Janeiro", airport: "RIO" },
  } as any);
  check("FISCAL barra origem inventada/invertida", invented.length > 0, invented);
  check("FISCAL barra recusa de produto",
    miaFiscalReplyCheck("pode ver um cruzeiro pra mim",
      "No momento, não consigo buscar ou reservar cruzeiros, pois o meu sistema é especializado em voos.").includes("product_refused"));
  const guarded = miaGuardProductRefusalOutput(
    "No momento, não consigo buscar cruzeiros, pois sou especializado em voos. Posso ajudar com avião?",
    "pode ver um cruzeiro pra mim");
  check("FISCAL saída LLM sem recusa + /cruzeiros",
    !REFUSAL.test(guarded) && guarded.includes("michelstravel.com/cruzeiros"), guarded);
}

/* --- Multi-trecho: paráfrases naturais PT/EN/ES (15/dez/2026) ---
 * Sem depender de "depois/then": segmentos encadeados, ordinais,
 * data antes da origem, destino implícito. Cada perna com a SUA data
 * no estado E no link; nunca confirmação ida/volta, nunca 25 na 2ª. */
const paraphrases = [
  "saindo de Newark para o Rio dia 25 de dezembro de 2026 e do Rio para Curitiba dia 27 de dezembro de 2026, só ida, 1 adulto",
  "quero voo de Newark para o Rio dia 25 de dezembro e depois do Rio para Curitiba dia 27 de dezembro, só ida, um adulto",
  "Newark to Rio on December 25 2026 and Rio to Curitiba on December 27 2026, one way, 1 adult",
  "de Newark a Río el 25 de diciembre de 2026 y de Río a Curitiba el 27 de diciembre de 2026, solo ida, 1 adulto",
  "dia 25 de dezembro saindo de Newark para o Rio, dia 27 de dezembro do Rio para Curitiba, só ida um adulto",
  "voo Newark Rio 25 de dezembro, depois Rio Curitiba 27 de dezembro, só ida, 1 adulto",
  "primeiro Newark para o Rio dia 25 de dezembro, segundo Rio para Curitiba dia 27 de dezembro, só ida, 1 adulto",
  "quero ir de Newark pro Rio dia 25 de dezembro e depois vou pra Curitiba dia 27 de dezembro só ida um adulto",
  "saindo de Newark para o Rio dia 25 de dezembro e Curitiba dia 27 de dezembro, só ida, 1 adulto",
  "Newark para o Rio dia 25 de dezembro, Rio para Curitiba dia 27 de dezembro, 1 adulto",
];
for (const text of paraphrases) {
  const d = miaSemanticTurn(text, null, { now: NOW }).decision;
  const s = d.state;
  check(`MULTI paráfrase: ${text.slice(0, 44)}`,
    d.action === "search" && s.tripType === "one-way" && !s.returnDate
    && s.legs?.length === 2
    && s.legs[0].origin.airport === "EWR" && s.legs[0].destination.airport === "RIO" && s.legs[0].date === "2026-12-25"
    && s.legs[1].origin.airport === "RIO" && s.legs[1].destination.airport === "CWB" && s.legs[1].date === "2026-12-27"
    && (s.fiscal ?? []).length === 0
    && !!d.reply && d.reply.includes("destination=RIO&date=2026-12-25")
    && d.reply.includes("destination=CWB&date=2026-12-27")
    && !d.reply.includes("destination=CWB&date=2026-12-25"),
    { action: d.action, legs: s.legs, fiscal: s.fiscal, reply: d.reply });
}
/* Regressão 17/dez/2026: "no dia" colado no destino da 1ª perna
 * invertia as datas e caía na confirmação ida/volta. Variantes de
 * introdutor de data (PT/EN/ES) seguem a mesma regra ampla. */
const noDia = [
  "Quero um voo só ida de Newark para o Rio de Janeiro no dia 25 de dezembro de 2026, e depois do Rio de Janeiro para Curitiba no dia 27 de dezembro de 2026, para 1 adulto.",
  "quero voo só ida de Newark para o Rio em 25 de dezembro de 2026 e depois do Rio para Curitiba em 27 de dezembro de 2026, 1 adulto",
  "quero voo só ida de Newark para o Rio na data de 25 de dezembro de 2026 e depois do Rio para Curitiba na data de 27 de dezembro de 2026, 1 adulto",
  "one way flight from Newark to Rio on December 25 2026 and then Rio to Curitiba on December 27 2026, 1 adult",
  "vuelo solo ida de Newark a Río el día 25 de diciembre de 2026 y luego de Río a Curitiba el día 27 de diciembre de 2026, 1 adulto",
];
for (const text of noDia) {
  const d = miaSemanticTurn(text, null, { now: NOW }).decision;
  const s = d.state;
  check(`MULTI no-dia: ${text.slice(0, 44)}`,
    d.action === "search" && s.tripType === "one-way" && !s.returnDate
    && s.legs?.length === 2
    && s.legs[0].origin.airport === "EWR" && s.legs[0].destination.airport === "RIO" && s.legs[0].date === "2026-12-25"
    && s.legs[1].origin.airport === "RIO" && s.legs[1].destination.airport === "CWB" && s.legs[1].date === "2026-12-27"
    && (s.fiscal ?? []).length === 0
    && !!d.reply && d.reply.includes("destination=RIO&date=2026-12-25")
    && d.reply.includes("destination=CWB&date=2026-12-27")
    && !/somente de ida ou de ida e volta/.test(d.reply),
    { action: d.action, legs: s.legs, fiscal: s.fiscal, reply: d.reply });
}
/* Bagagem dita aparece no resumo (rótulos existentes), multi e simples. */
{
  const d = miaSemanticTurn("Quero um voo só ida de Newark para o Rio de Janeiro no dia 25 de dezembro de 2026, e depois do Rio de Janeiro para Curitiba no dia 27 de dezembro de 2026, para 1 adulto com 1 mala despachada.", null, { now: NOW }).decision;
  check("MULTI bagagem no resumo", d.action === "search" && !!d.reply && d.reply.includes("1 mala despachada"), d.reply);
  const e = miaSemanticTurn("quero voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto com 2 malas despachadas", null, { now: NOW }).decision;
  check("SIMPLES bagagem no resumo", e.action === "search" && !!e.reply && e.reply.includes("2 malas despachadas"), e.reply);
  const f = miaSemanticTurn("quero voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto só mala de mão", null, { now: NOW }).decision;
  check("SIMPLES só mala de mão no resumo", f.action === "search" && !!f.reply && f.reply.includes("só mala de mão"), f.reply);
}
/* Controles negativos: o que NÃO é multi-trecho continua igual. */
{
  const rt = miaSemanticTurn("saindo de Newark para o Rio dia 25 de dezembro e volta dia 30 de dezembro, ida e volta, 1 adulto", null, { now: NOW }).decision;
  check("MULTI controle ida-e-volta segue round-trip sem pernas",
    rt.state.tripType === "round-trip" && !rt.state.legs?.length && rt.state.returnDate === "2026-12-30", rt.state);
  const cmp = miaSemanticTurn("quero voo de Newark para o Rio ou de São Paulo para Curitiba dia 25 de dezembro, só ida, 1 adulto", null, { now: NOW }).decision;
  check("MULTI controle comparação não inventa pernas encadeadas",
    !cmp.state.legs?.length, cmp.state.legs);
  const volta = miaSemanticTurn("saindo de Newark para o Rio dia 25 de dezembro e do Rio para Curitiba dia 27 de dezembro e volta para Newark dia 30 de dezembro, 1 adulto", null, { now: NOW }).decision;
  check("MULTI controle volta marcada clarifica, não busca",
    volta.action === "clarify", { action: volta.action, fiscal: volta.state.fiscal, reply: volta.reply });
  const semData = miaSemanticTurn("saindo de Newark para o Rio dia 25 de dezembro e do Rio para Curitiba, só ida, 1 adulto", null, { now: NOW }).decision;
  check("MULTI controle perna sem data pergunta, sem link com data emprestada",
    semData.action === "clarify" && !!semData.reply && !semData.reply.includes("destination=CWB&date="),
    { action: semData.action, legs: semData.state.legs, reply: semData.reply });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

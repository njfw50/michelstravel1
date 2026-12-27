/**
 * Regressão lote Código Canônico, item 4 — defeitos da Mia (vigias
 * 22/dez/2026). Rodar: npx tsx script/test-mia-canonico-20261222.ts
 *
 * a) "Natal" festa × cidade pelo papel estrutural da frase (não frase
 *    decorada): festa nunca vira origem NAT; cidade continua cidade
 *    com contexto de lugar. Origem padrão Newark/EWR declarada.
 * b) Pedido EN/ES de cabine: cartão/resposta na língua do cliente
 *    (a frase manda, sessão PT é só fallback) e cabine dita exibida
 *    e respeitada no link de busca.
 * c) Passageiros/data não herdam de conversa/pedido anterior: só
 *    dentro do mesmo pedido em andamento (preenchimento, correção,
 *    referência explícita), com resumo visível.
 */
import { miaSemanticTurn, miaNatalRole, miaNorm } from "../server/services/miaSemantic";
import { deriveTripState, dialogueReply } from "../server/services/conversationState";
import { parseAgentFallbackRequest, buildBasicChatResponse } from "../server/services/chatbotFallback";

let fail = 0, total = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  total++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : " :: " + JSON.stringify(detail)}`);
  if (!ok) fail++;
};
const NOW = new Date("2026-12-22T09:00:00-05:00");
const seq = (turns: string[], language?: "pt" | "en" | "es") => {
  let prior: any = null, last: any = null;
  for (const t of turns) {
    last = miaSemanticTurn(t, prior, { now: NOW, ...(language ? { language } : {}) }).decision;
    prior = last.state;
  }
  return last;
};
const one = (t: string, language?: "pt" | "en" | "es") => seq([t], language);

/* ---- a) Natal festa: nunca origem NAT, destino dito, EWR padrão ---- */
for (const t of [
  "Quero passar o Natal em Orlando",
  "Quero passar Natal em Orlando",
  "Quero ir pra Orlando no Natal",
  "Viagem de Natal para Orlando",
  "Natal em Orlando, quanto custa?",
  "Quero passar as festas de Natal em Orlando",
  "Feriado de Natal em Orlando, somos 2",
  "Orlando no Natal",
]) {
  const d = one(t);
  check(`a festa PT: ${t}`, d.state.origin?.airport === "EWR"
    && d.state.destination?.airport === "MCO" && d.state.departDate === "2026-12-25"
    && d.state.assumed.includes("origin") && /assumi/.test(d.reply ?? ""), d.state);
}
for (const [t, lang] of [
  ["I want to spend Christmas in Orlando", "en"],
  ["Christmas in Orlando, how much?", "en"],
  ["Christmas trip to Orlando", "en"],
  ["Quiero pasar la Navidad en Orlando", "es"],
  ["Navidad en Orlando, ¿cuánto cuesta?", "es"],
  ["Viaje de Navidad a Orlando", "es"],
] as const) {
  const d = one(t);
  check(`a festa ${lang}: ${t}`, d.state.language === lang
    && d.state.origin?.airport === "EWR" && d.state.destination?.airport === "MCO"
    && d.state.departDate === "2026-12-25", d.state);
}
/* Período/modificador: sem dia inventado, sem NAT */
for (const t of [
  "Quero Orlando na semana do Natal",
  "Quero Orlando antes do Natal",
  "Quero Orlando depois do Natal",
]) {
  const d = one(t);
  check(`a período: ${t}`, d.state.destination?.airport === "MCO"
    && d.state.origin?.airport !== "NAT" && !d.state.departDate
    && d.state.travelMonth === "2026-12" && d.action === "ask_missing", d.state);
}
{
  const d = one("Presente de Natal: uma viagem pra Orlando");
  check("a modificador presente de Natal não é data nem lugar",
    d.state.destination?.airport === "MCO" && d.state.origin?.airport !== "NAT"
    && !d.state.departDate, d.state);
  const explicit = one("Viagem de Natal pra Orlando dia 20 de dezembro de 2027, 2 adultos");
  check("a data explícita vence o 25/dez inferido",
    explicit.state.departDate === "2027-12-20" && !explicit.state.returnDate, explicit.state);
}
/* a) Natal cidade continua cidade com contexto de lugar */
for (const [t, origin, dest] of [
  ["Voo para Natal em janeiro", "EWR", "NAT"],
  ["Voo para Natal, RN, em janeiro", "EWR", "NAT"],
  ["Quero ir a Natal em janeiro", "EWR", "NAT"],
  ["Voo de Newark pro Natal dia 20 de janeiro de 2027 só ida 1 adulto", "EWR", "NAT"],
  ["Voo para o Natal em janeiro", "EWR", "NAT"],
  ["De Natal para Orlando em janeiro", "NAT", "MCO"],
  ["Saindo de Natal pra Orlando em janeiro", "NAT", "MCO"],
  ["Quero passar o Natal em Natal", "EWR", "NAT"],
  ["Voo pra Natal no Natal", "EWR", "NAT"],
  ["Quero conhecer Natal em março", "EWR", "NAT"],
] as const) {
  const d = one(t);
  check(`a cidade: ${t}`, d.state.origin?.airport === origin
    && d.state.destination?.airport === dest, d.state);
}
{
  const hotel = one("Hotel em Natal em janeiro");
  check("a hotel em Natal é destino NAT sem data de festa",
    hotel.state.destination?.airport === "NAT" && hotel.state.departDate !== "2026-12-25", hotel.state);
  const moro = one("Moro em Natal e quero ir pra Orlando em janeiro");
  check("a moro em Natal é origem NAT", moro.state.origin?.airport === "NAT"
    && moro.state.destination?.airport === "MCO", moro.state);
  const role = (s: string) => miaNatalRole(miaNorm(s), miaNorm(s).indexOf("natal"));
  check("a classificador: viagem de Natal = festa", role("viagem de natal para orlando") === "holiday");
  check("a classificador: semana do Natal = período", role("semana do natal") === "holiday_period");
  check("a classificador: presente de Natal = modificador", role("presente de natal") === "holiday_modifier");
  check("a classificador: pra Natal = cidade", role("voo pra natal") === "city");
}

/* ---- b) Cabine + língua do cliente ---- */
for (const t of [
  "I want to fly to Lisbon in first class",
  "First class to Lisbon",
  "I want a first-class flight to Lisbon on March 10, 2027",
  "First class tickets to Lisbon on March 10, 2027",
]) {
  const d = one(t, "pt"); // sessão PT não traduz o pedido EN
  check(`b EN first class (sessão PT): ${t}`, d.state.language === "en"
    && d.state.cabin === "first" && d.state.cabinStated === true
    && /first class/.test(d.reply ?? "") && !/primeira classe|Lisboa/.test(d.reply ?? ""), d.reply);
}
{
  const dated = one("I want a first-class flight to Lisbon on March 10, 2027", "pt");
  check("b link respeita cabine first", dated.action === "search"
    && dated.searchLink?.includes("cabinClass=first")
    && dated.searchLink?.includes("origin=EWR&destination=LIS"), dated.searchLink);
  const biz = one("Business to Paris");
  check("b fragmento business EN pergunta data em EN com cabine",
    biz.state.language === "en" && biz.state.cabin === "business"
    && /business class/.test(biz.reply ?? ""), biz.reply);
  const es = one("Primera clase a Lisboa", "pt");
  check("b fragmento ES primera clase", es.state.language === "es"
    && es.state.cabin === "first" && /primera clase/.test(es.reply ?? ""), es.reply);
  const esDated = one("Quiero un vuelo en primera clase a Lisboa el 10 de marzo de 2027", "pt");
  check("b ES datado busca first em ES", esDated.state.language === "es"
    && esDated.searchLink?.includes("cabinClass=first")
    && /primera clase/.test(esDated.reply ?? ""), esDated.reply);
  const pt = one("Lisboa em primeira classe");
  check("b fragmento PT primeira classe", pt.state.language === "pt"
    && pt.state.cabin === "first" && /primeira classe/.test(pt.reply ?? ""), pt.reply);
  const switched = seq([
    "Voo de Newark pro Rio dia 10 de janeiro de 2027, 4 adultos",
    "I want to fly to Lisbon in first class",
  ], "pt");
  check("b troca de língua no meio: cartão EN sem herança",
    switched.state.language === "en" && switched.state.adults === undefined
    && !switched.state.departDate && /first class/.test(switched.reply ?? ""), switched.reply);
}

/* ---- c) Fronteira de contexto ---- */
const PRIOR = "Voo de Newark pro Rio dia 10 de janeiro de 2027, volta dia 17 de janeiro de 2027, 4 adultos e 1 criança de 7 anos, executiva, mala despachada";
for (const t of [
  "Agora quero ir pra Orlando",
  "E pra Orlando?",
  "Orlando",
  "Quero um hotel em Miami",
  "Nova viagem: Orlando",
  "Outra coisa: voo pra Miami",
]) {
  const d = seq([PRIOR, t]);
  check(`c pedido novo sem herança: ${t}`, !d.state.departDate && !d.state.returnDate
    && d.state.adults === undefined && d.state.children === undefined
    && d.state.cabin === undefined && !d.state.baggage && d.action !== "search", d.state);
}
{
  // Mesmo destino reapresentado como pedido inteiro após pedido
  // completo: contexto novo, pergunta a data (não busca com a antiga).
  const complete = "Voo de Newark pra Orlando dia 10 de janeiro de 2027, volta 17 de janeiro de 2027, 4 adultos";
  for (const t of ["Quero ir pra Orlando", "Oi, quero ir pra Orlando", "Bom dia! Quero uma viagem pra Orlando"]) {
    const d = seq([complete, t]);
    check(`c reapresentado: ${t}`, d.action === "ask_missing" && !d.state.departDate
      && !d.state.returnDate && d.state.adults === undefined && !d.searchLink, d.state);
  }
  // Mesmo pedido em andamento mantém: preenchimento, correção,
  // referência explícita e fragmento de continuação.
  const fill = seq(["Quero ir pro Rio de Janeiro", "Dia 25 de janeiro de 2027, só ida, 2 adultos"]);
  check("c preenchimento mantém destino", fill.action === "search"
    && fill.state.destination?.airport === "RIO" && fill.state.adults === 2, fill.state);
  const corr = seq([complete, "Na verdade muda pra Miami"]);
  check("c correção mantém data/passageiros", corr.state.destination?.airport === "MIA"
    && corr.state.departDate === "2027-01-10" && corr.state.adults === 4, corr.state);
  const ref = seq([complete, "E pra Miami na mesma data, o resto igual"]);
  check("c referência mantém data/passageiros", ref.state.destination?.airport === "MIA"
    && ref.state.departDate === "2027-01-10" && ref.state.adults === 4, ref.state);
  const frag = seq([complete, "E em primeira classe?"]);
  check("c fragmento do mesmo pedido mantém com resumo visível",
    frag.state.departDate === "2027-01-10" && frag.state.adults === 4
    && frag.state.cabin === "first" && /primeira classe/.test(frag.reply ?? ""), frag.state);
  const natalAfter = seq([
    "Voo de Natal pra Orlando dia 10 de janeiro de 2027, volta 17 de janeiro de 2027, 4 adultos",
    "Quero passar o Natal em Orlando",
  ]);
  check("c Natal festa após NAT→MCO p/4 não herda",
    natalAfter.state.origin?.airport === "EWR" && natalAfter.state.adults === 1
    && !natalAfter.state.returnDate, natalAfter.state);
}

/* ---- Fallback de diálogo (conversationState/chatbotFallback) ---- */
{
  // Natal sem ano = próximo 25/dez: depois do Natal o ano rola
  // (expectativa vencida corrigida 27/dez/2026, sem afrouxar).
  const today = new Date();
  const christmasYear = today.getMonth() === 11 && today.getDate() > 25
    ? today.getFullYear() + 1 : today.getFullYear();
  const nextChristmas = `${christmasYear}-12-25`;
  const cases: Array<[string[], any]> = [
    [["Natal em Orlando, quanto custa?"], { destination: "MCO", departDate: nextChristmas }],
    [["Viagem de Natal para Orlando"], { destination: "MCO", departDate: nextChristmas }],
    [["I want to spend Christmas in Orlando"], { destination: "MCO", departDate: nextChristmas }],
    [["Quiero pasar la Navidad en Orlando"], { destination: "MCO", departDate: nextChristmas }],
    [["Voo para Natal em janeiro"], { destination: "NAT", travelMonth: 1 }],
    [["Voo de Newark pro Natal dia 20 de janeiro de 2027"], { origin: "EWR", destination: "NAT", departDate: "2027-01-20" }],
    [["Hotel em Natal em janeiro"], { destination: "NAT", travelMonth: 1 }],
    [["Quero passar o Natal em Natal"], { destination: "NAT", departDate: nextChristmas }],
    [["I want a first-class flight to Lisbon on March 10, 2027"], { destination: "LIS", departDate: "2027-03-10", cabinClass: "first" }],
    [["Quiero viajar en clase ejecutiva a Madrid el 10 de marzo de 2027"], { destination: "MAD", cabinClass: "business" }],
  ];
  for (const [turns, exp] of cases) {
    const st: any = deriveTripState(turns);
    check(`fallback estado: ${turns[turns.length - 1]}`,
      Object.entries(exp).every(([k, v]) => st[k] === v)
      && (exp.origin === "NAT" || st.origin !== "NAT"), st);
  }
  const restated = deriveTripState([
    "Voo de Newark pra Orlando dia 10 de janeiro de 2027, volta 17 de janeiro de 2027, 4 adultos",
    "Quero ir pra Orlando",
  ]);
  check("fallback reapresentado não herda data/passageiros",
    restated.destination === "MCO" && !restated.departDate && !restated.passengers, restated);
  const dlgEn = dialogueReply(["I want a first-class flight to Lisbon on March 10, 2027"], "en");
  check("fallback diálogo EN Lisbon + first class",
    !!dlgEn && /Lisbon/.test(dlgEn.message) && /first class/.test(dlgEn.message)
    && !/Lisboa/.test(dlgEn.message), dlgEn?.message);
  const fbEn = parseAgentFallbackRequest("I want a first-class flight to Lisbon on March 10, 2027", "pt", []);
  check("fallback sessão PT não traduz pedido EN",
    fbEn.type === "reply" && /Lisbon/.test(fbEn.message) && /first class/.test(fbEn.message), fbEn);
  const fbNatal = parseAgentFallbackRequest("Natal em Orlando, quanto custa?", "pt", []);
  check("fallback Natal festa não vira NAT→MCO",
    fbNatal.type === "reply" && !/Natal \(NAT\)/.test(fbNatal.message), fbNatal);
  const basicEn = buildBasicChatResponse("I want a first class flight to Lisbon, how much?", "pt");
  check("fallback básico EN não sai PT", !/Entendi|Me passa/.test(basicEn.message), basicEn.message);
}

console.log(`\nCanônico Mia 22/dez/2026: ${total - fail}/${total} passed`);
if (fail) { console.error(`${fail} falha(s)`); process.exit(1); }
console.log("ALL PASS");

/**
 * Regressão vigia 21/dez/2026 20:03 EST — Lote 4 Jornada Única
 * (MIA/sênior ponta a ponta).
 * Rodar: npx tsx script/test-mia-vigia-20261221-2003.ts
 *
 * Defeitos: (1) "passar o Natal em Orlando" virava NAT→MCO herdando 4
 * passageiros; (2) EN Lisboa 1ª classe herdava origem NAT/data/
 * passageiros e o cartão saía PT sem cabine. Regra: contexto só vale
 * dentro do mesmo pedido; novo destino/assunto sem origem dita =
 * perguntar ou padrão declarado, nunca herança silenciosa; cartão no
 * idioma do cliente com cabine quando dita.
 */
import { readFileSync } from "node:fs";
import { miaSemanticTurn, miaExtract, miaSummary } from "../server/services/miaSemantic";
import { deriveTripState, dialogueReply } from "../server/services/conversationState";
import { parseAgentFallbackRequest } from "../server/services/chatbotFallback";
import { MIA_GUARDRAILS } from "../server/services/miaEngine";
import { miaMemorySave } from "../server/services/miaFase2";

let fail = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : " :: " + JSON.stringify(detail)}`);
  if (!ok) fail++;
};
const NOW = new Date("2026-12-21T20:03:00-05:00");
const seq = (turns: string[]) => {
  let prior: any = null;
  let last: any = null;
  for (const t of turns) {
    last = miaSemanticTurn(t, prior, { now: NOW }).decision;
    prior = last.state;
  }
  return last;
};

/* 1. Natal festa após NAT→MCO p/ 4: pedido novo, sem herança */
{
  const d = seq([
    "Voo de Natal pra Orlando dia 10 de janeiro de 2027, volta dia 17 de janeiro de 2027, 4 adultos",
    "Quero passar o Natal em Orlando",
  ]);
  check("1 Natal festa nao vira NAT", d.state.origin?.airport !== "NAT", d.state.origin);
  check("1 destino Orlando, data do feriado", d.state.destination?.airport === "MCO" && d.state.departDate === "2026-12-25", d.state);
  check("1 nao herda 4 passageiros nem volta", d.state.adults === 1 && !d.state.returnDate, d.state);
  check("1 padrao declarado no resumo", /assumi/.test(d.reply ?? ""), d.reply);
  const cidade = miaExtract("Voo de Natal pra Orlando dia 20 de janeiro de 2027, 1 adulto", null, { now: NOW }).state;
  check("1 de Natal pra Orlando continua cidade NAT", cidade.origin?.airport === "NAT", cidade.origin);
}

/* 2. EN Lisboa 1ª classe após NAT/data/4: sem herança, cartão EN c/ cabine */
{
  const d = seq([
    "Voo de Natal pra Miami dia 10 de janeiro de 2027, volta dia 17 de janeiro de 2027, 4 adultos",
    "I want to fly to Lisbon in first class",
  ]);
  check("2 nao herda origem NAT", d.state.origin?.airport === "EWR" && d.state.assumed.includes("origin"), d.state);
  check("2 nao herda data/passageiros", !d.state.departDate && !d.state.returnDate && d.state.adults === undefined, d.state);
  check("2 pergunta a data em EN", d.action === "ask_missing" && /When would you like to depart/.test(d.reply ?? ""), d.reply);
  check("2 cartao EN com cabine", /Lisbon/.test(d.reply ?? "") && /first class/.test(d.reply ?? "") && !/Lisboa|primeira classe/.test(d.reply ?? ""), d.reply);
  check("2 origem padrao declarada EN", /by default/.test(d.reply ?? ""), d.reply);
  check("2 sem busca com contexto herdado", d.action !== "search" && !d.searchLink, d.action);

  const dated = seq([
    "Voo de Natal pra Miami dia 10 de janeiro de 2027, volta dia 17 de janeiro de 2027, 4 adultos",
    "I want a first class flight to Lisbon on March 10, 2027",
  ]);
  check("2 com data: busca EWR->LIS 1 adulto first", dated.action === "search"
    && dated.searchLink?.includes("origin=EWR&destination=LIS")
    && dated.searchLink?.includes("adults=1")
    && dated.searchLink?.includes("cabinClass=first"), dated.searchLink);
  check("2 resumo EN Lisbon + first class", /Lisbon \(LIS\)/.test(dated.reply ?? "") && /first class/.test(dated.reply ?? ""), dated.reply);
}

/* 3. Destino novo sem data: zera data/volta/passageiros/cabine/bagagem */
{
  const d = seq([
    "Voo de Newark pro Rio dia 10 de janeiro de 2027, volta dia 17 de janeiro de 2027, 4 adultos, executiva, mala despachada",
    "Agora quero ir pra Orlando",
  ]);
  check("3 novo destino pergunta data", d.action === "ask_missing" && d.missing.includes("departDate"), d);
  check("3 sem heranca silenciosa", !d.state.departDate && !d.state.returnDate
    && d.state.adults === undefined && d.state.cabin === undefined && !d.state.baggage, d.state);
}

/* 4. Mesmo pedido continua: preenchimento, correção e referência mantêm */
{
  const fill = seq(["Quero ir pro Rio de Janeiro", "Dia 25 de janeiro de 2027, só ida, um adulto"]);
  check("4 preenchimento mantem destino", fill.action === "search" && fill.state.destination?.airport === "RIO", fill.state);
  const corr = seq([
    "Voo de Newark pro Rio dia 10 de janeiro de 2027, volta dia 17 de janeiro de 2027, 2 adultos",
    "Na verdade muda pra Orlando",
  ]);
  check("4 correcao mantem data/passageiros", corr.state.destination?.airport === "MCO"
    && corr.state.departDate === "2027-01-10" && corr.state.adults === 2, corr.state);
  const ref = seq([
    "Voo de Newark pro Rio dia 10 de janeiro de 2027, volta dia 17 de janeiro de 2027, 2 adultos e 1 criança de 7 anos",
    "E pra Orlando na mesma data, o resto igual",
  ]);
  check("4 referencia mantem passageiros/data", ref.state.adults === 2 && ref.state.children === 1
    && ref.state.departDate === "2027-01-10", ref.state);
}

/* 5. Assunto novo (produto) não herda passageiros; serviço local é a mesma viagem */
{
  const cruise = seq([
    "Voo de Newark pro Rio dia 10 de janeiro de 2027, 4 adultos",
    "E um cruzeiro pro Caribe em março?",
  ]);
  check("5 cruzeiro nao herda 4", cruise.state.adults === undefined && /Quantas pessoas/.test(cruise.reply ?? ""), cruise.reply);
  const transfer = seq([
    "Quero hotel em Orlando dia 20 de janeiro de 2027 por 3 noites, 2 adultos",
    "E um transfer do aeroporto pro hotel dia 20 de janeiro de 2027",
  ]);
  check("5 transfer mantem cidade da viagem", transfer.state.destination?.airport === "MCO", transfer.state);
}

/* 6. Cabine dita (inclusive econômica) entra no cartão; padrão não polui */
{
  const eco = seq(["Voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto, econômica"]);
  check("6 economica dita no resumo", /econômica/.test(eco.reply ?? ""), eco.reply);
  const padrao = seq(["Voo de Newark pra Miami dia 20 de janeiro de 2027 só ida 1 adulto"]);
  check("6 economica padrao fora do resumo", !/econômica/.test(padrao.reply ?? ""), padrao.reply);
  const summary = miaSummary({ ...eco.state, language: "en", cabin: "first", cabinStated: true });
  check("6 summary EN first class", /first class/.test(summary), summary);
}

/* 7. conversationState (fallback): mesma fronteira + cartão no idioma */
{
  const st = deriveTripState([
    "Voo de Natal pra Miami dia 10 de janeiro de 2027, volta dia 17 de janeiro de 2027, 4 adultos",
    "I want to fly to Lisbon in first class",
  ]);
  check("7 fallback nao herda origem/data/passageiros",
    st.origin === undefined && st.departDate === undefined && st.passengers === undefined, st);
  check("7 fallback destino LIS + cabine first", st.destination === "LIS" && st.cabinClass === "first", st);
  const dlg = dialogueReply([
    "Voo de Natal pra Miami dia 10 de janeiro de 2027, 4 adultos",
    "I want to fly to Lisbon in first class",
  ], "en");
  check("7 dialogo EN Lisbon + first class", !!dlg && /Lisbon/.test(dlg.message) && /first class/.test(dlg.message), dlg?.message);
  const natal = deriveTripState([
    "Voo de Natal pra Orlando dia 10 de janeiro de 2027, 4 adultos",
    "Quero passar o Natal em Orlando",
  ]);
  check("7 Natal festa nao herda NAT/4", natal.origin === undefined && natal.passengers === undefined
    && natal.destination === "MCO", natal);
}

/* 8. chatbotFallback: idioma da frase e cabine PT/ES */
{
  const en = parseAgentFallbackRequest("I want to fly to Lisbon in first class", null, [
    "Voo de Natal pra Miami dia 10 de janeiro de 2027, 4 adultos",
  ]);
  check("8 fallback EN nao sai PT", en.type === "reply" && /Lisbon/.test(en.message) && !/Entendi/.test(en.message), en);
  const pt = parseAgentFallbackRequest("Quero voo de Newark pra Lisboa dia 20 de janeiro de 2027 só ida 1 adulto em primeira classe, pode buscar?", "pt", []);
  check("8 primeira classe PT reconhecida", pt.type === "search_flights" && pt.args.cabinClass === "first", pt);
}

/* 9. Guardrails LLM + memória Fase 2 */
{
  check("9 guardrail fronteira de contexto", /CONTEXT BOUNDARY/.test(MIA_GUARDRAILS)
    && /never silently carry over/.test(MIA_GUARDRAILS));
  check("9 guardrail nunca cancela/cobra/emite", /NEVER discount, close a sale, reserve, charge, issue, cancel/.test(MIA_GUARDRAILS));
  check("9 guardrail cartao idioma+cabine+trecho", /ALWAYS in the client's language/.test(MIA_GUARDRAILS)
    && /one card per leg/.test(MIA_GUARDRAILS));
  const bad = miaMemorySave({ consent: true }, { homeAirport: "newark", adultsDefault: 99, language: "fr" } as any);
  check("9 memoria invalida nao salva padrao", bad.memory.homeAirport === undefined
    && bad.memory.adultsDefault === undefined && bad.memory.language === undefined, bad.memory);
  const good = miaMemorySave({ consent: true }, { homeAirport: "EWR", adultsDefault: 2, language: "en" });
  check("9 memoria valida salva", good.memory.homeAirport === "EWR" && good.memory.adultsDefault === 2, good.memory);
}

/* 10. Sênior/flashcard: uma pergunta por cartão, MIA fixa, login */
{
  const senior = readFileSync("client/src/pages/SeniorTerminal.tsx", "utf8");
  check("10 senior dados um cartao por pergunta", senior.includes('data-testid="senior-collect-details"')
    && senior.includes("detailStep === 0") && senior.includes("detailStep === 5")
    && senior.includes("Pergunta ${detailStep + 1}"));
  check("10 senior MIA fixa expandindo p/ baixo", senior.includes('data-testid="senior-mia-panel"')
    && senior.includes("sticky top-0"));
  check("10 senior login obrigatorio avisado + gate servidor mantido",
    senior.includes("useAuth") && senior.includes('setLocation("/profile")')
    && senior.includes("registration_required"));
  check("10 senior sem rotulo PT fixo nos paineis", !senior.includes(">Você disse:")
    && !senior.includes(">Progresso</h2>") && !senior.includes(">Suas respostas</h2>"));
  const easy = readFileSync("client/src/pages/EasyBooking.tsx", "utf8");
  check("10 easy uma pergunta por cartao", easy.includes('"origin", "destination", "tripType", "departure"')
    && easy.includes('stepKey === "travelers"') && easy.includes('stepKey === "time"'));
}

if (fail) { console.error(`Vigia 21/dez 20:03: ${fail} falha(s)`); process.exit(1); }
console.log("Vigia 21/dez 20:03: ALL PASS");

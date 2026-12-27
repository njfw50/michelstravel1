/**
 * Testes de cenário — MIA Sênior completa (13/dez/2026).
 * Rodar: npx tsx script/test-senior-assist.ts
 * Sai com código 1 se qualquer cenário falhar.
 */
import {
  extractSeniorTrip, extractAssistNeeds, spellName, parseSpelledLetters,
  tripSummary, nextMissingQuestion, separateTicketWarning, supervisionStages,
  plainCompareOffers, nameHasAccent, simplifyStep,
} from "../client/src/lib/senior-assist";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name}`, detail !== undefined ? JSON.stringify(detail) : ""); }
}

// 1. Interior, dois destinos, segundo trecho separado
const t1 = extractSeniorTrip(
  "Quero sair de Newark para São Paulo dia 10 de março, ficar 4 dias, depois ir para Ouro Preto em voo separado, porque lá mora minha irmã",
  "pt",
);
check("interior 2 destinos: 2 trechos", t1?.legs.length === 2, t1);
check("trecho1 Newark->São Paulo (IATA ambíguo, não chuta)", t1?.legs[0].originIata === "EWR" && t1?.legs[0].destCity === "São Paulo" && t1?.legs[0].destIata === null, t1?.legs[0]);
check("data trecho1 10/março", t1?.legs[0].day === 10 && t1?.legs[0].month === 3, t1?.legs[0]);
check("stopover 4 dias", t1?.legs[0].stopoverDays === 4, t1?.legs[0]);
check("trecho2 interior Ouro Preto -> CNF + nota terrestre", t1?.legs[1].destCity === "Ouro Preto" && t1?.legs[1].destIata === "CNF" && !!t1?.legs[1].groundNote?.includes("a confirmar"), t1?.legs[1]);
check("trecho2 bilhete separado", t1?.legs[1].separateTicket === true && t1?.legs[0].separateTicket === false, t1?.legs);
check("resumo Entendi + confirmação", !!t1 && tripSummary(t1, "pt").startsWith("Entendi assim") && tripSummary(t1, "pt").includes("Está certo?"), t1 && tripSummary(t1, "pt"));
check("aviso separado cita mala + atraso sem proteção", /pegar a mala/.test(separateTicketWarning("pt")) && /não é obrigada a esperar/.test(separateTicketWarning("pt")));
check("pergunta só o que falta (aeroporto SP)", !!t1 && /mais de um aeroporto/.test(nextMissingQuestion(t1, "pt") || ""), t1 && nextMissingQuestion(t1, "pt"));

// 2. Multi-cidade 3 trechos
const t2 = extractSeniorTrip(
  "Saio de Newark para Lisboa dia 5 de abril, depois para Porto dia 9 de abril e depois volto para Newark dia 15 de abril",
  "pt",
);
check("multi-cidade 3 trechos", t2?.legs.length === 3 && t2.multiCity, t2);
check("datas por trecho", t2?.legs.map((l) => l.day).join(",") === "5,9,15", t2?.legs);
check("IATAs LIS/OPO/EWR", t2?.legs[0].destIata === "LIS" && t2?.legs[1].destIata === "OPO" && t2?.legs[2].destIata === "EWR", t2?.legs);
check("nada falta", !!t2 && nextMissingQuestion(t2, "pt") === null, t2 && nextMissingQuestion(t2, "pt"));

// 3. Cadeira de rodas + soletração
const needs = extractAssistNeeds(
  "Preciso de cadeira de rodas até o portão, assento no corredor perto do banheiro, tomo remédio de pressão e enxergo mal",
  "pt",
);
const kinds = needs.map((n) => n.kind);
check("cadeira até o portão (não genérica)", kinds.includes("wheelchair_gate") && !kinds.includes("wheelchair_airport"), kinds);
check("corredor + banheiro + remédio + visão", ["seat_aisle", "seat_bathroom", "medication", "visual"].every((k) => kinds.includes(k as never)), kinds);
check("negação não registra cadeira", !extractAssistNeeds("Não preciso de cadeira de rodas, ando bem", "pt").some((n) => n.kind.startsWith("wheelchair")));
check("soletração PT M de Maria, A de amor", spellName("MARIA", "pt") === "M de Maria, A de amor, R de rio, I de igreja, A de amor", spellName("MARIA", "pt"));
check("soletração EN", spellName("MARY", "en").startsWith("M as in Mary"), spellName("MARY", "en"));
check("soletração ES", spellName("MARIA", "es").startsWith("M de María"), spellName("MARIA", "es"));
check("captura letras soletradas", parseSpelledLetters("Meu nome soletrando: M-A-R-I-A") === "MARIA");
check("acento detectado", nameHasAccent("João") && !nameHasAccent("Joao"));

// 4. Correção muda o trecho
const t4 = extractSeniorTrip("Na verdade não é Ouro Preto, é Gramado", "pt", t1);
check("correção vence: destino vira Gramado/POA", t4?.legs[1].destCity === "Gramado" && t4?.legs[1].destIata === "POA", t4?.legs[1]);
check("correção mantém resto da viagem", t4?.legs[0].destCity === "São Paulo" && t4?.legs[1].separateTicket === true, t4?.legs);

// 5. EN / ES
const t5 = extractSeniorTrip("I want to go from Newark to Lisbon on April 5, stay 3 days, then to Porto on a separate flight. I need a wheelchair to my seat", "en");
check("EN 2 legs + separate", t5?.legs.length === 2 && t5.legs[1].separateTicket, t5);
check("EN wheelchair to seat", extractAssistNeeds("I need a wheelchair to my seat and a special meal", "en").map((n) => n.kind).join(",").includes("wheelchair_seat"));
const t6 = extractSeniorTrip("Quiero ir desde Newark hasta Lisboa el 5 de abril y después a Porto en vuelo separado, necesito silla de ruedas y asiento en el pasillo", "es");
check("ES 2 tramos + separado", t6?.legs.length === 2 && t6.legs[1].separateTicket, t6);
check("ES necesidades", extractAssistNeeds("necesito silla de ruedas y asiento en el pasillo", "es").length === 2);

// 6. Supervisão + comparar + simplificar
const stages = supervisionStages({ tripUnderstood: true, namesConfirmed: false, assistanceReviewed: false, searching: false, optionsReady: false, chosen: false, passengerDataDone: false, paymentDone: false, confirmed: false });
check("supervisão 9 etapas, 1 atual", stages.length === 9 && stages.filter((s) => s.status === "current").length === 1 && stages[0].status === "done" && stages[1].status === "current", stages);
const cmp = plainCompareOffers([
  { priceTotal: 749, currency: "US$", stops: 1, longestWaitMinutes: 120, arrivalTime: "18:40", checkedBag: true },
  { priceTotal: 899, currency: "US$", stops: 0, longestWaitMinutes: null, arrivalTime: "16:05", checkedBag: false },
], "pt");
check("comparar palavras simples", /Opção 1: US\$ 749\.00 no total, 1 parada, maior espera de 2h, chega às 18:40, mala despachada incluída/.test(cmp) && /voo direto/.test(cmp), cmp);
check("não entendi simplifica", simplifyStep("understand", "pt").includes("para onde você quer ir"));

console.log(`\n${passed} ok, ${failed} FAIL`);
process.exit(failed ? 1 : 0);

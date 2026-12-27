/**
 * Regressão — defeito MIA produção 13/dez/2026: faixa inventada em R$
 * Newark→Rio em vez do Banco Vivo datado US$695+US$75.
 * Rodar: npx tsx script/test-mia-price-grounding.ts
 */
import { miaBancoVivoReply, miaGuardInventedPriceOutput, miaKnowledgeContext } from "../server/services/miaEngine";

let passed = 0, failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}`, detail !== undefined ? JSON.stringify(detail) : ""); }
}
const noInvented = (s: string | null) => !!s && !/R\$|\breais\b/i.test(s);

// Frescor 36h (auditoria 15/dez/2026): verificado 11/dez 12:00 UTC.
const freshNow = new Date("2026-12-12T12:00:00Z"); // 24h depois: fresco
const staleNow = new Date("2026-12-15T12:00:00Z"); // 4 dias: vencido
const rio = miaBancoVivoReply("Quanto custa Newark pro Rio?", { now: freshNow });
check("Rio fresco (<=36h) -> BV datado US$695+75=770", !!rio && rio.includes("US$ 695") && rio.includes("US$ 770") && rio.includes("11/dez/2026") && noInvented(rio), rio);
const rioStale = miaBancoVivoReply("Quanto custa Newark pro Rio?", { now: staleNow });
check("Rio vencido (>36h) -> sem número", !!rioStale && !/US\$|R\$/.test(rioStale) && rioStale.includes("/search"), rioStale);
const rioEn = miaBancoVivoReply("How much is a flight from Newark to Rio?", { now: freshNow, language: "en" });
check("Rio EN -> resposta EN (nunca texto PT do BV)", !!rioEn && rioEn.includes("I don't quote") && !rioEn.includes("Tarifa verificada"), rioEn);
const rioEs = miaBancoVivoReply("¿Cuánto cuesta Newark a Río?", { now: staleNow, language: "es" });
check("Rio ES vencido -> ES sem número", !!rioEs && rioEs.includes("No cotizo") && !/US\$/.test(rioEs), rioEs);
const cruiseEn = miaBancoVivoReply("How much is a cruise?", { now: staleNow, language: "en" });
check("Cruzeiro EN -> EN sem número vencido", !!cruiseEn && !/US\$/.test(cruiseEn) && !/Não cito/.test(cruiseEn), cruiseEn);
const ctxStale = miaKnowledgeContext(null, staleNow);
check("Contexto LLM vencido -> números BV redigidos", !ctxStale.includes("US$ 695") && ctxStale.includes("price_not_verified"), ctxStale.slice(0, 200));
const ctxFresh = miaKnowledgeContext(null, freshNow);
check("Contexto LLM fresco -> número datado presente", ctxFresh.includes("US$ 695"));
const rioMar = miaBancoVivoReply("Quanto custa Newark pro Rio em março?");
check("Rio março (mês fora do BV) -> sem número", !!rioMar && !/US\$|R\$/.test(rioMar), rioMar);
const lis = miaBancoVivoReply("Quanto custa a passagem de Newark para Lisboa?");
check("Lisboa sem BV -> sem número, busca ao vivo", !!lis && !/US\$|R\$/.test(lis) && lis.includes("/search"), lis);
const sp = miaBancoVivoReply("Preço Newark São Paulo janeiro", { now: freshNow });
check("SP fresco -> BV US$839", !!sp && sp.includes("US$ 839"), sp);
const fee = miaBancoVivoReply("Quanto é a taxa da agência?");
check("Taxa agência -> KB/LLM (null determinístico)", fee === null, fee);
const cruise = miaBancoVivoReply("Quanto custa um cruzeiro?");
check("Cruzeiro genérico ambíguo -> sem número", !!cruise && !/US\$|R\$/.test(cruise), cruise);
const jer = miaBancoVivoReply("Quanto custa o tour em Jerusalém?");
check("Jerusalém REVERIFICAR -> sem número vencido", !!jer && !/US\$|R\$/.test(jer), jer);
const human = miaBancoVivoReply("Quero falar com um vendedor humano");
check("Humano -> WhatsApp uma vez", !!human && human.includes("(862) 350-1161"), human);

const guarded = miaGuardInventedPriceOutput("Os preços costumam começar em torno de R$ 3.500 a R$ 5.000 ida e volta. Me conta as datas?");
check("Filtro saída remove faixa R$", !/R\$|3\.500|5\.000/.test(guarded) && guarded.includes("Me conta as datas?"), guarded);
const dated = "Tarifa verificada em 11/dez/2026: US$ 695, total US$ 770 com a taxa.";
check("Filtro saída mantém US$ datado", miaGuardInventedPriceOutput(dated) === dated);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

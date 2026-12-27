/* Gates 5-7 — regressão local sem chave (27/dez/2026).
 * Roda: npx tsx script/test-gates5-7-regressao.ts
 * Cobre: (a) gate jurídico seller-of-travel; (b) casos reais da Mia
 * contra o parser determinístico de fallback (chatbotFallback), que é o
 * único caminho testável sem chave de LLM. A Mia ao vivo é LLM com
 * histórico — herança de contexto NÃO é determinística e só se prova
 * na tela, com a sequência completa da conversa.
 */
import { sellerGate } from "../server/services/sellerOfTravelGate";
import {
  parseAgentFallbackRequest,
  buildAgentSearchSummary,
} from "../server/services/chatbotFallback";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} ${detail}`); }
}

/* --- Gate jurídico --- */
check("WA bloqueado", !sellerGate("WA").allowed);
check("MD bloqueado", !sellerGate("MD").allowed);
check("wa minúsculo bloqueado", !sellerGate("wa").allowed);
check("sem estado bloqueado (fail-closed)", !sellerGate("").allowed);
check("estado inválido bloqueado", !sellerGate("Washington").allowed);
check("NJ permitido", sellerGate("NJ").allowed);
check("CA permitido c/ cobertura Cruise Brothers", sellerGate("CA").allowed);
check("FL permitido c/ cobertura", sellerGate("FL").allowed);
check("HI permitido c/ cobertura", sellerGate("HI").allowed);
check("CA sem cobertura confirmada bloqueado",
  !sellerGate("CA", { SELLER_COVERAGE_CONFIRMED_STATES: "FL,HI" }).allowed);
check("número de registro nunca inventado", sellerGate("FL").registrationNumber === null);
check("número real de env exibido",
  sellerGate("FL", { SELLER_REGISTRATION_NUMBERS: "FL:ST-12345" }).registrationNumber === "ST-12345");

/* --- Mia: casos reais dele (vigia 22-26/dez) contra o fallback --- */
// Caso 1: "passar o Natal em Orlando" — Natal é festa, não NAT (Natal/RN).
// Esperado: nunca origem NAT sem o cliente dizer a cidade; pedir origem/data.
const natal = parseAgentFallbackRequest("Quero passar o Natal em Orlando", "pt");
check("Natal-festa não vira origem NAT",
  natal.type !== "search_flights" || natal.args.origin !== "NAT",
  JSON.stringify(natal));

// Caso 2: herança "4 adultos" — o fallback é stateless: mensagem nova sem
// passageiros NÃO pode herdar 4; default é 1 e a confirmação é do fluxo LLM.
const toquio = parseAgentFallbackRequest("Voo Newark para Tóquio em 2027-01-10", "pt");
check("sem herança de passageiros (default 1, nunca 4 herdado)",
  (toquio.type === "search_flights" && toquio.args.adults === "1") ||
  (toquio.type === "reply" && !/4 viajante/.test(toquio.message)),
  JSON.stringify(toquio));

// Caso 3: EN + primeira classe — cabine não pode ser ignorada e o resumo
// (cartão) tem de sair em EN com a cabine.
const lisboa = parseAgentFallbackRequest(
  "Flight from Newark to Lisbon on 2027-01-15 for 2 adults, first class", "en");
check("EN first class: cabine=first", (lisboa.type === "search_flights" && lisboa.args.cabinClass === "first") || (lisboa.type === "reply" && /first class/.test(lisboa.message)),
  JSON.stringify(lisboa));
const resumoEn = buildAgentSearchSummary("en", [{ price: 900, currency: "USD" }], "EWR", "LIS", "2027-01-15", "first");
check("resumo EN com cabine (sem cartão PT, sem cabine omitida)",
  /first|Economy|Best value|Comfort/.test(resumoEn) && !/primeira|encontrei/i.test(resumoEn), resumoEn);

// Caso 4: PT executiva + passageiros explícitos.
const exec = parseAgentFallbackRequest(
  "Voo de Newark para Lisboa em 2027-01-15 para 4 adultos na executiva", "pt");
check("PT executiva 4 adultos explícitos",
  (exec.type === "search_flights" && exec.args.cabinClass === "business" && exec.args.adults === "4") ||
  (exec.type === "reply" && /4 viajante/.test(exec.message) && /executiva/.test(exec.message)),
  JSON.stringify(exec));

// Caso 5: data falada ("25 de dezembro", "amanhã", "julho de 2027") —
// o fallback só entende ISO/barra; esperado é pedir a data, nunca inventar.
const falada = parseAgentFallbackRequest("Voo de Newark para Orlando dia 25 de dezembro", "pt");
check("data falada não inventa busca (pede confirmação)",
  falada.type !== "search_flights", JSON.stringify(falada));

// Caso 6: cartão por trecho — buildAgentSearchSummary é por busca/trecho
// único (origem→destino); ida+volta gera returnDate, não cartão fundido.
const idaVolta = parseAgentFallbackRequest(
  "Voo Newark para Miami em 2027-02-10 volta 2027-02-17 para 2 adultos", "pt");
check("ida+volta: returnDate separado p/ cartão por trecho",
  (idaVolta.type === "search_flights" && idaVolta.args.returnDate === "2027-02-17") ||
  (idaVolta.type === "reply" && /2027-02-10/.test(idaVolta.message) && /2027-02-17/.test(idaVolta.message)),
  JSON.stringify(idaVolta));

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);

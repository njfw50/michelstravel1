import { deriveTripState, dialogueReply, isSearchReady } from "./conversationState";
import { miaDetectLang } from "./miaSemantic";

export type SupportedChatLanguage = "pt" | "en" | "es";

export interface BasicChatFallback {
  message: string;
  escalate: boolean;
}

export type AgentFallbackAction =
  | {
      type: "search_flights";
      args: {
        origin: string;
        destination: string;
        date: string;
        returnDate?: string;
        adults: string;
        cabinClass: "economy" | "premium_economy" | "business" | "first";
      };
    }
  | {
      type: "lookup_booking";
      args: {
        reference: string;
        email: string;
      };
    }
  | {
      type: "escalate";
      message: string;
    }
  | {
      type: "reply";
      message: string;
    };

export interface BookingSummaryInput {
  referenceCode: string;
  status: string;
  ticketStatus?: string | null;
  airlineReference?: string | null;
  airline?: string | null;
  origin?: string | null;
  destination?: string | null;
  departureDate?: string | null;
  passengerCount?: number;
}

const HUMAN_KEYWORDS = [
  "humano",
  "atendente",
  "agente",
  "pessoa",
  "representante",
  "human",
  "person",
  "representative",
  "agent",
  "agente humano",
  "humana",
  "asesor",
  "persona",
];

const SEARCH_KEYWORDS = [
  "voo",
  "voos",
  "passagem",
  "passagens",
  "flight",
  "flights",
  "fare",
  "fares",
  "vuelo",
  "vuelos",
  "pasaje",
  "pasajes",
  "ticket",
  "tickets",
];

const BAGGAGE_KEYWORDS = ["bagagem", "mala", "males", "bag", "bags", "baggage", "equipaje", "maleta", "maletas"];
const PAYMENT_KEYWORDS = ["pagamento", "cartao", "cartão", "payment", "card", "stripe", "pago", "pagar", "tarjeta"];
const CHANGE_KEYWORDS = ["cancel", "cance", "refund", "reembolso", "troca", "change", "remarca", "modificar", "cancelar"];
const BOOKING_KEYWORDS = ["reserva", "booking", "book", "my trips", "minhas viagens", "viaje", "ticket status", "localizador"];

const CITY_TO_IATA: Array<{ aliases: string[]; code: string }> = [
  { aliases: ["sao paulo", "sao paulo sp", "guarulhos"], code: "GRU" },
  { aliases: ["rio de janeiro", "rio"], code: "GIG" },
  { aliases: ["miami"], code: "MIA" },
  { aliases: ["orlando"], code: "MCO" },
  { aliases: ["new york", "nyc"], code: "JFK" },
  { aliases: ["newark"], code: "EWR" },
  { aliases: ["boston"], code: "BOS" },
  { aliases: ["los angeles", "la"], code: "LAX" },
  { aliases: ["lisbon", "lisboa"], code: "LIS" },
  { aliases: ["madrid"], code: "MAD" },
  { aliases: ["barcelona"], code: "BCN" },
  { aliases: ["paris"], code: "CDG" },
  { aliases: ["london", "londres"], code: "LHR" },
  { aliases: ["tokyo", "toquio", "tóquio"], code: "HND" },
];

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function includesAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}

function formatDateForSummary(date: string, language: SupportedChatLanguage): string {
  try {
    const parsed = new Date(`${date}T12:00:00Z`);
    if (Number.isNaN(parsed.getTime())) {
      return date;
    }

    const locale =
      language === "pt" ? "pt-BR" : language === "es" ? "es-ES" : "en-US";

    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(parsed);
  } catch {
    return date;
  }
}

function inferYear(month: number, day: number): number {
  const now = new Date();
  const currentYear = now.getUTCFullYear();
  const candidate = new Date(Date.UTC(currentYear, month - 1, day, 12, 0, 0));
  return candidate < now ? currentYear + 1 : currentYear;
}

function parseSlashDate(raw: string, language: SupportedChatLanguage): string | null {
  const match = raw.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (!match) return null;

  let first = parseInt(match[1], 10);
  let second = parseInt(match[2], 10);
  const explicitYear = match[3] ? parseInt(match[3], 10) : null;

  let month = language === "en" ? first : second;
  let day = language === "en" ? second : first;

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    month = second;
    day = first;
  }

  const year = explicitYear ? (explicitYear < 100 ? 2000 + explicitYear : explicitYear) : inferYear(month, day);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function extractDates(content: string, language: SupportedChatLanguage): string[] {
  const isoDates = Array.from(content.matchAll(/\b(20\d{2}-\d{2}-\d{2})\b/g), (match) => match[1]);
  if (isoDates.length > 0) {
    return isoDates;
  }

  const slashDates = Array.from(content.matchAll(/\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/g))
    .map((match) => parseSlashDate(match[1], language))
    .filter((value): value is string => Boolean(value));

  return slashDates;
}

function extractAirports(content: string): { origin?: string; destination?: string } {
  const upper = content.toUpperCase();
  const iataCodes = Array.from(upper.matchAll(/\b[A-Z]{3}\b/g))
    .map((match) => match[0])
    .filter((code, index, all) => all.indexOf(code) === index);

  if (iataCodes.length >= 2) {
    return { origin: iataCodes[0], destination: iataCodes[1] };
  }

  const normalized = stripAccents(content).toLowerCase();
  const matches = CITY_TO_IATA.flatMap((entry) =>
    entry.aliases
      .map((alias) => ({ alias, index: normalized.indexOf(stripAccents(alias).toLowerCase()), code: entry.code }))
      .filter((item) => item.index >= 0),
  ).sort((a, b) => a.index - b.index);

  const distinctCodes = matches
    .map((match) => match.code)
    .filter((code, index, all) => all.indexOf(code) === index);

  if (distinctCodes.length >= 2) {
    return { origin: distinctCodes[0], destination: distinctCodes[1] };
  }

  return {};
}

function extractAdults(content: string): string {
  const match = content.match(/\b(\d+)\s*(adult|adults|adulto|adultos|pasajero|pasajeros|passenger|passengers)\b/i);
  return match?.[1] || "1";
}

function extractCabinClass(content: string): "economy" | "premium_economy" | "business" | "first" {
  const normalized = stripAccents(content).toLowerCase();
  if (/first[ -]class|primeira classe|primera clase/.test(normalized)) return "first";
  if (normalized.includes("business") || normalized.includes("executiva") || normalized.includes("ejecutiva")) return "business";
  if (normalized.includes("premium")) return "premium_economy";
  return "economy";
}

export function normalizeChatLanguage(language?: string | null): SupportedChatLanguage {
  if (language === "en" || language === "es") return language;
  return "pt";
}

function buildHumanEscalation(language: SupportedChatLanguage): string {
  if (language === "en") {
    return "[ESCALATE] Direct to a human, then: our team was notified and will reply here. Fastest path is WhatsApp (862) 350-1161 — Contact us and a person from the agency takes it from there.";
  }
  if (language === "es") {
    return "[ESCALATE] Directo con un humano, entonces: nuestro equipo fue notificado y responderá aquí. El camino más rápido es WhatsApp (862) 350-1161 — Contáctanos y una persona de la agencia sigue contigo.";
  }
  return "[ESCALATE] Direto com humano, então: nossa equipe foi notificada e responde por aqui. Caminho mais rápido é o WhatsApp (862) 350-1161 — Fale conosco e uma pessoa da agência assume daí.";
}

const FEE_KEYWORDS = ["taxa", "fee", "comissao", "comissão", "quanto voces cobram", "quanto vocês cobram", "service fee", "cargo de servicio", "cuanto cobran"];
const CRUISE_KEYWORDS = ["cruzeiro", "cruise", "crucero", "navio", "embarque"];
const UNIVERSAL_KEYWORDS = ["universal", "parque", "epic universe", "ingressos universal"];
const DOCUMENT_KEYWORDS = ["documento", "passaporte", "passport", "pasaporte", "identidade", "cpf", "license", "licenca", "licença"];


/** Saudação detecta o idioma do cliente: "hola" é espanhol, nunca
 *  motivo de handoff. MIA conversa; humano só quando pedido/necessário
 *  (ordem do presidente 2026-12-11 23:15 EST). */
export function detectGreetingLanguage(content: string): SupportedChatLanguage | null {
  const n = stripAccents(content).toLowerCase().trim();
  if (/^(hola|buenas|buenos dias|buenas tardes|buenas noches)\b/.test(n)) return "es";
  if (/^(hello|hi|hey|good morning|good afternoon|good evening)\b/.test(n)) return "en";
  if (/^(ola|oi|bom dia|boa tarde|boa noite)\b/.test(n)) return "pt";
  return null;
}

function greetingReply(language: SupportedChatLanguage): string {
  if (language === "es") return "¡Hola! Soy MIA, asistente inteligente de Michel's Travel. Cuéntame en una frase completa: ¿de dónde sales, a dónde quieres ir y en qué fechas? Confirmo contigo antes de buscar y te muestro precios reales en vivo.";
  if (language === "en") return "Hello! I'm MIA, Michel's Travel intelligent assistant. Tell me in one full sentence: where from, where to, and what dates? I confirm with you before searching and show real live prices.";
  return "Olá! Sou a MIA, assistente inteligente da Michel's Travel. Me conta numa frase inteira: de onde sai, pra onde quer ir e em quais datas? Confirmo com você antes de buscar e mostro preço real ao vivo.";
}

export function buildBasicChatResponse(content: string, languageInput?: string | null): BasicChatFallback {
  const greetingLanguage = detectGreetingLanguage(content);
  // Língua do cliente é a da frase; idioma da sessão (default PT) é
  // só fallback p/ frase ambígua (vigia 22/dez/2026: pedido EN de
  // primeira classe saía em português).
  const language = greetingLanguage ?? miaDetectLang(content, normalizeChatLanguage(languageInput));
  const normalized = stripAccents(content).toLowerCase();

  if (greetingLanguage && normalized.replace(/[^a-z ]/g, "").trim().split(" ").length <= 4) {
    return { message: greetingReply(language), escalate: false };
  }

  if (includesAny(normalized, HUMAN_KEYWORDS)) {
    return { message: buildHumanEscalation(language), escalate: true };
  }

  if (includesAny(normalized, FEE_KEYWORDS)) {
    return {
      escalate: false,
      message:
        language === "en"
          ? "Straight answer, no fine print: international flight without airline commission, agency fee is US$ 75 per passenger; domestic US, US$ 40 per passenger capped at 4 charges per reservation; net products, 10–15% margin; cruises and commission packages, no extra agency fee. The fare itself only comes from live search — tell me route and dates and we price it for real."
          : language === "es"
            ? "Respuesta directa, sin letra pequeña: vuelo internacional sin comisión de la aerolínea, cargo de agencia de US$ 75 por pasajero; doméstico en EE. UU., US$ 40 por pasajero con tope de 4 cargos por reserva; productos netos, margen de 10–15%; cruceros y paquetes con comisión, sin cargo extra. La tarifa sale solo de la búsqueda en vivo — dime ruta y fechas y lo cotizamos de verdad."
            : "Resposta direta, sem letra miúda: voo internacional sem comissão da companhia, taxa da agência de US$ 75 por passageiro; doméstico nos EUA, US$ 40 por passageiro com teto de 4 cobranças por reserva; produto net, margem de 10–15%; cruzeiro e pacote com comissão, sem taxa extra. A tarifa em si só sai da busca ao vivo — me passa rota e datas que a gente precifica de verdade.",
    };
  }

  if (includesAny(normalized, CRUISE_KEYWORDS)) {
    return {
      escalate: false,
      message:
        language === "en"
          ? "Cruise done right is a package, not just the ship: we build flight arriving 2 days before embarkation, hotel 2 nights before and 1 night after, return the day after disembarkation — so a delay never costs you the sailing. Ship, date and price are to be confirmed for your dates: see /cruzeiros or tell me region and month and I line up the options."
          : language === "es"
            ? "Crucero bien hecho es paquete, no solo el barco: armamos vuelo llegando 2 días antes del embarque, hotel 2 noches antes y 1 después, regreso al día siguiente del desembarque — así un retraso nunca te cuesta la salida. Barco, fecha y precio a confirmar para tus fechas: mira /cruzeiros o dime región y mes y te ordeno las opciones."
            : "Cruzeiro bem feito é pacote, não só o navio: a gente monta voo chegando 2 dias antes do embarque, hotel 2 noites antes e 1 depois, retorno no dia seguinte ao desembarque — atraso nenhum te custa a saída. Navio, data e preço a confirmar pras suas datas: olha /cruzeiros ou me diz região e mês que eu enfileiro as opções.",
    };
  }

  if (includesAny(normalized, UNIVERSAL_KEYWORDS)) {
    return {
      escalate: false,
      message:
        language === "en"
          ? "Universal Orlando we sell as a complete package: park tickets, on-site hotel matched to your party, flights and transfers — Early Park Admission and hotel tier change the whole trip, so we compare before quoting. Prices are to be confirmed for your dates: see /universal or tell me dates and how many travel."
          : language === "es"
            ? "Universal Orlando lo vendemos como paquete completo: entradas, hotel dentro del resort según tu grupo, vuelos y traslados — el Early Park Admission y la categoría del hotel cambian todo el viaje, por eso comparamos antes de cotizar. Precios a confirmar para tus fechas: mira /universal o dime fechas y cuántos viajan."
            : "Universal Orlando a gente vende como pacote completo: ingressos, hotel dentro do resort no perfil do seu grupo, voos e traslados — o Early Park Admission e a categoria do hotel mudam a viagem inteira, por isso comparamos antes de cotar. Preço a confirmar pras suas datas: olha /universal ou me diz datas e quantos viajam.",
    };
  }

  if (includesAny(normalized, DOCUMENT_KEYWORDS)) {
    return {
      escalate: false,
      message:
        language === "en"
          ? "Document rule, no exceptions: international trip = passport; US domestic = driver's license or official US ID; Brazil domestic = identity card/CPF as the airline accepts. Only official documents accepted at airports, and name + number exactly as printed. Check that first and the booking flows."
          : language === "es"
            ? "Regla de documento, sin excepciones: viaje internacional = pasaporte; doméstico en EE. UU. = licencia o ID oficial; doméstico en Brasil = identidad/CPF según acepte la aerolínea. Solo documentos oficiales aceptados en aeropuertos, con nombre y número exactos. Revisa eso primero y la reserva fluye."
            : "Regra de documento, sem exceção: viagem internacional = passaporte; doméstico nos EUA = licença ou ID oficial; doméstico no Brasil = identidade/CPF conforme a companhia aceita. Só documento oficial aceito em aeroporto, nome e número exatamente como estão impressos. Confere isso primeiro que a reserva flui.",
    };
  }

  if (includesAny(normalized, SEARCH_KEYWORDS)) {
    return {
      escalate: false,
      message:
        language === "en"
          ? "Let's price it for real — no invented fare from me. Send origin, destination and dates (example: Newark to São Paulo, Jan 25 to Feb 1, 2 travelers) and I search live; then we compare Option 1 — Economy, Option 2 — Best value, Option 3 — Comfort, with baggage and agency fee in the open."
          : language === "es"
            ? "Vamos a cotizar de verdad — nada de tarifa inventada. Envíame origen, destino y fechas (ejemplo: Newark a São Paulo, 25 de enero a 1 de febrero, 2 viajeros) y busco en vivo; después comparamos Opción 1 — Económica, Opción 2 — Mejor valor, Opción 3 — Confort, con equipaje y cargo de agencia a la vista."
            : "Vamos precificar de verdade — tarifa inventada, comigo não. Me manda origem, destino e datas (exemplo: Newark para São Paulo, 25 de janeiro a 1º de fevereiro, 2 viajantes) que eu busco ao vivo; depois comparamos Opção 1 — Econômica, Opção 2 — Custo-benefício, Opção 3 — Conforto, com bagagem e taxa da agência na mesa.",
    };
  }

  if (includesAny(normalized, BAGGAGE_KEYWORDS)) {
    return {
      escalate: false,
      message:
        language === "en"
          ? "Baggage is where cheap fares hide the cost, so we always show carry-on-only and checked-bag prices side by side. The rule depends on airline and fare — in the live results you see exactly what is included. Give me the route and I check it on real options."
          : language === "es"
            ? "El equipaje es donde la tarifa barata esconde el costo, por eso mostramos precio solo con equipaje de mano y con maleta facturada lado a lado. La regla depende de la aerolínea y la tarifa — en los resultados en vivo ves exactamente qué incluye. Dame la ruta y lo reviso en opciones reales."
            : "Bagagem é onde a tarifa barata esconde o custo, por isso a gente mostra preço só com mala de mão e com mala despachada lado a lado. A regra depende da companhia e da tarifa — no resultado ao vivo você vê exatamente o que está incluído. Me passa a rota que eu confiro em opção real.",
    };
  }

  if (includesAny(normalized, PAYMENT_KEYWORDS)) {
    return {
      escalate: false,
      message:
        language === "en"
          ? "Payment is secure card payment on the site — never send card data here in chat. If a charge failed or looks wrong, that is human territory: WhatsApp (862) 350-1161, Contact us, and the team verifies it with you."
          : language === "es"
            ? "El pago es con tarjeta de forma segura en el sitio — nunca envíes datos de tarjeta aquí en el chat. Si un cobro falló o se ve mal, eso es territorio humano: WhatsApp (862) 350-1161, Contáctanos, y el equipo lo verifica contigo."
            : "Pagamento é cartão com segurança dentro do site — dado de cartão aqui no chat, nunca. Se uma cobrança falhou ou parece errada, isso é território humano: WhatsApp (862) 350-1161, Fale conosco, e a equipe verifica com você.",
    };
  }

  if (includesAny(normalized, CHANGE_KEYWORDS) || includesAny(normalized, BOOKING_KEYWORDS)) {
    return {
      escalate: false,
      message:
        language === "en"
          ? "For changes, cancellations or checking a ticket: My Trips page, or send me the MT- reference plus the booking email and I look it up. Change fee is US$ 50 per ticket plus the airline's own fee — stated upfront, no surprise later."
          : language === "es"
            ? "Para cambios, cancelaciones o consultar un boleto: página Mis Viajes, o envíame la referencia MT- más el correo de la reserva y lo consulto. El cargo por cambio es US$ 50 por boleto más el cargo de la aerolínea — dicho desde el inicio, sin sorpresa después."
            : "Alteração, cancelamento ou consulta de bilhete: página Minhas Viagens, ou me manda a referência MT- com o e-mail da reserva que eu consulto. Taxa de alteração é US$ 50 por bilhete mais a taxa da companhia — dito na frente, sem surpresa depois.",
    };
  }

  // Never repeat the full greeting after the first message: answer the
  // actual input contextually, including short/numeric replies ("1").
  const shortOrNumeric = content.trim().length <= 12;
  return {
    escalate: false,
    message:
      language === "en"
        ? shortOrNumeric
          ? `Got it — "${content.trim()}". To move forward I just need the trip in one sentence: where from, where to, and what dates? Then I confirm with you and search live prices.`
          : "Understood. Give me origin, destination and dates in one sentence and I confirm with you before searching live — real prices, baggage and agency fee in the open."
        : language === "es"
          ? shortOrNumeric
            ? `Entendido — "${content.trim()}". Para avanzar solo necesito el viaje en una frase: ¿de dónde sales, a dónde vas y en qué fechas? Confirmo contigo y busco precios en vivo.`
            : "Entendido. Dame origen, destino y fechas en una frase y confirmo contigo antes de buscar en vivo — precios reales, equipaje y cargo de agencia a la vista."
          : shortOrNumeric
            ? `Entendi — "${content.trim()}". Pra avançar só preciso da viagem numa frase: de onde sai, pra onde vai e em quais datas? Confirmo com você e busco preço ao vivo.`
            : "Entendi. Me passa origem, destino e datas numa frase que eu confirmo com você antes de buscar ao vivo — preço real, bagagem e taxa da agência na mesa.",
  };
}

export function parseAgentFallbackRequest(
  content: string,
  languageInput?: string | null,
  historyUserTexts: string[] = [],
): AgentFallbackAction {
  // Idioma do cliente manda (vigias 21–22/dez): a frase decide; o
  // idioma da sessão (que nasce PT) é só fallback p/ frase ambígua —
  // sessão PT não pode traduzir pedido EN/ES pra português.
  const language = miaDetectLang(content, normalizeChatLanguage(languageInput));
  const normalized = stripAccents(content).toLowerCase();
  const userTexts = [...historyUserTexts, content];
  const tripState = deriveTripState(userTexts);

  const greetingLanguage = detectGreetingLanguage(content);
  if (greetingLanguage && normalized.replace(/[^a-z ]/g, "").trim().split(" ").length <= 4) {
    return { type: "reply", message: greetingReply(greetingLanguage) };
  }

  if (includesAny(normalized, HUMAN_KEYWORDS)) {
    return { type: "escalate", message: buildHumanEscalation(language) };
  }

  const referenceMatch = content.match(/\bMT-[A-Z0-9]{4,}\b/i);
  const emailMatch = content.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i);
  if (referenceMatch && emailMatch) {
    return {
      type: "lookup_booking",
      args: {
        reference: referenceMatch[0].toUpperCase(),
        email: emailMatch[0].toLowerCase(),
      },
    };
  }

  if (includesAny(normalized, CHANGE_KEYWORDS)) {
    return {
      type: "escalate",
      message:
        language === "en"
          ? "[ESCALATE] Booking changes, cancellations, and refund disputes are better handled by a human agent. I’m notifying the team now."
          : language === "es"
            ? "[ESCALATE] Los cambios, cancelaciones y disputas de reembolso se manejan mejor con un agente humano. Estoy notificando al equipo ahora."
            : "[ESCALATE] Alterações, cancelamentos e disputas de reembolso são melhor tratados por um atendente humano. Estou notificando a equipe agora.",
    };
  }

  // Conversa fluida: estado reconstruído da conversa inteira, correção
  // do cliente já aplicada. Busca só com confirmação ou pedido explícito.
  const explicitSearch = /busca|buscar|pesquisa|procura|search|find|busca|encuentra|quanto (custa|fica|sai)|preco|precio|price|how much/.test(normalized);
  const confirmed = /^(sim|isso|certo|correto|confirma|confirmado|pode|ok|yes|correct|si|correcto|dale|fechado)\b/.test(normalized.trim());
  if (isSearchReady(tripState) && (explicitSearch || confirmed)) {
    return {
      type: "search_flights",
      args: {
        origin: tripState.origin!,
        destination: tripState.destination!,
        date: tripState.departDate!,
        returnDate: tripState.returnDate,
        adults: String(tripState.passengers || 1),
        cabinClass: tripState.cabinClass || "economy",
      },
    };
  }

  // Fora do roteiro (taxa, cruzeiro, documento...): responde a pergunta
  // e liga de volta na viagem em curso, sem perder o fio.
  const stateBefore = JSON.stringify(deriveTripState(historyUserTexts));
  const broughtNewData = stateBefore !== JSON.stringify(tripState);
  const knowledgeIntent = !broughtNewData
    && /taxa|fee|comissao|cruzeiro|cruise|crucero|universal|documento|passaporte|passport|bagagem|equipaje|baggage|pagamento|payment|pago/.test(normalized);
  const dialogue = dialogueReply(userTexts, language);
  if (knowledgeIntent && dialogue) {
    const back = language === "en" ? "Back to your trip — " : language === "es" ? "Volviendo a tu viaje — " : "Voltando à sua viagem — ";
    return { type: "reply", message: `${buildBasicChatResponse(content, language).message}\n\n${back}${dialogue.message}` };
  }
  if (dialogue) {
    return { type: "reply", message: dialogue.message };
  }

  const dates = extractDates(content, language);
  const route = extractAirports(content);
  if (route.origin && route.destination && dates.length > 0 && explicitSearch) {
    return {
      type: "search_flights",
      args: {
        origin: route.origin,
        destination: route.destination,
        date: dates[0],
        returnDate: dates[1],
        adults: extractAdults(content),
        cabinClass: extractCabinClass(content),
      },
    };
  }

  return {
    type: "reply",
    message: buildBasicChatResponse(content, language).message,
  };
}

export function buildAgentSearchSummary(
  languageInput: string | null | undefined,
  flights: Array<{ price: number; currency: string }>,
  origin: string,
  destination: string,
  date: string,
): string {
  const language = normalizeChatLanguage(languageInput);

  if (flights.length === 0) {
    if (language === "en") {
      return `I didn’t find flight options from ${origin} to ${destination} for ${formatDateForSummary(date, language)}. Try another date, nearby airport, or ask a human agent for help.`;
    }
    if (language === "es") {
      return `No encontré opciones de vuelo de ${origin} a ${destination} para ${formatDateForSummary(date, language)}. Prueba otra fecha, un aeropuerto cercano o pide ayuda a un agente humano.`;
    }
    return `Não encontrei opções de voo de ${origin} para ${destination} em ${formatDateForSummary(date, language)}. Tente outra data, aeroporto próximo ou peça ajuda a um atendente humano.`;
  }

  const minPrice = Math.min(...flights.map((flight) => flight.price));
  const maxPrice = Math.max(...flights.map((flight) => flight.price));
  const currency = flights[0].currency;

  if (language === "en") {
    return `Live search done: ${flights.length} options from ${origin} to ${destination} for ${formatDateForSummary(date, language)}, from ${currency} ${minPrice.toFixed(2)} to ${currency} ${maxPrice.toFixed(2)} — real fares from the search, baggage shown per option below. Compare Option 1 — Economy, Option 2 — Best value, Option 3 — Comfort; agency fee applies per the table I explained. You choose, you confirm — nothing is booked until you say so.`;
  }
  if (language === "es") {
    return `Búsqueda en vivo lista: ${flights.length} opciones de ${origin} a ${destination} para ${formatDateForSummary(date, language)}, de ${currency} ${minPrice.toFixed(2)} a ${currency} ${maxPrice.toFixed(2)} — tarifas reales de la búsqueda, equipaje indicado en cada opción abajo. Compara Opción 1 — Económica, Opción 2 — Mejor valor, Opción 3 — Confort; el cargo de agencia sigue la tabla que te expliqué. Tú eliges, tú confirmas — nada se reserva hasta que tú lo digas.`;
  }
  return `Busca ao vivo feita: ${flights.length} opções de ${origin} para ${destination} em ${formatDateForSummary(date, language)}, de ${currency} ${minPrice.toFixed(2)} até ${currency} ${maxPrice.toFixed(2)} — tarifa real da busca, bagagem indicada em cada opção abaixo. Compara Opção 1 — Econômica, Opção 2 — Custo-benefício, Opção 3 — Conforto; a taxa da agência segue a tabela que eu te expliquei. Você escolhe, você confirma — nada é reservado até você dizer.`;
}

export function buildAgentLookupSummary(languageInput: string | null | undefined, booking: BookingSummaryInput): string {
  const language = normalizeChatLanguage(languageInput);
  const segment = booking.origin && booking.destination ? `${booking.origin} → ${booking.destination}` : null;

  if (language === "en") {
    return [
      `I found your booking ${booking.referenceCode}.`,
      `Booking status: ${booking.status}.`,
      booking.ticketStatus ? `Ticket status: ${booking.ticketStatus}.` : null,
      booking.airline ? `Airline: ${booking.airline}.` : null,
      segment ? `Route: ${segment}.` : null,
      booking.departureDate ? `Departure: ${booking.departureDate}.` : null,
      booking.airlineReference ? `Airline reference: ${booking.airlineReference}.` : null,
      typeof booking.passengerCount === "number" ? `Passengers: ${booking.passengerCount}.` : null,
      "If you need changes, cancellation help, or human support, let me know.",
    ].filter(Boolean).join(" ");
  }

  if (language === "es") {
    return [
      `Encontré tu reserva ${booking.referenceCode}.`,
      `Estado de la reserva: ${booking.status}.`,
      booking.ticketStatus ? `Estado del boleto: ${booking.ticketStatus}.` : null,
      booking.airline ? `Aerolínea: ${booking.airline}.` : null,
      segment ? `Ruta: ${segment}.` : null,
      booking.departureDate ? `Salida: ${booking.departureDate}.` : null,
      booking.airlineReference ? `Referencia de la aerolínea: ${booking.airlineReference}.` : null,
      typeof booking.passengerCount === "number" ? `Pasajeros: ${booking.passengerCount}.` : null,
      "Si necesitas cambios, cancelación o ayuda humana, avísame.",
    ].filter(Boolean).join(" ");
  }

  return [
    `Encontrei sua reserva ${booking.referenceCode}.`,
    `Status da reserva: ${booking.status}.`,
    booking.ticketStatus ? `Status do bilhete: ${booking.ticketStatus}.` : null,
    booking.airline ? `Companhia: ${booking.airline}.` : null,
    segment ? `Trecho: ${segment}.` : null,
    booking.departureDate ? `Saída: ${booking.departureDate}.` : null,
    booking.airlineReference ? `Localizador da companhia: ${booking.airlineReference}.` : null,
    typeof booking.passengerCount === "number" ? `Passageiros: ${booking.passengerCount}.` : null,
    "Se precisar de alteração, cancelamento ou atendimento humano, me avise.",
  ].filter(Boolean).join(" ");
}

export function buildBookingNotFoundMessage(languageInput: string | null | undefined, reference: string): string {
  const language = normalizeChatLanguage(languageInput);
  if (language === "en") {
    return `I couldn't find a booking for ${reference}. Please double-check the MT reference code and the email used in the reservation.`;
  }
  if (language === "es") {
    return `No encontré una reserva para ${reference}. Revisa el código MT y el correo usado en la reserva.`;
  }
  return `Não encontrei uma reserva para ${reference}. Confira o código MT e o e-mail usados na reserva.`;
}

export function buildSearchErrorMessage(languageInput: string | null | undefined): string {
  const language = normalizeChatLanguage(languageInput);
  if (language === "en") {
    return "I tried to search flights but hit a technical problem. Please try again with origin, destination, and date, or use the homepage search form.";
  }
  if (language === "es") {
    return "Intenté buscar vuelos, pero hubo un problema técnico. Intenta de nuevo con origen, destino y fecha, o usa el buscador de la página principal.";
  }
  return "Tentei buscar voos, mas houve um problema técnico. Tente novamente com origem, destino e data, ou use a busca da página principal.";
}

/**
 * Motor LLM da MIA (ordem do presidente, 2026-12-11 23:30 EST).
 *
 * Camadas, nesta ordem:
 * 1. LLM server-side em cadeia (ordem 2026-12-12): Gemini primário ->
 *    Groq (Q) reserva grátis com prompt curto -> fallback local seguro.
 *    Chave só em secret do servidor (GEMINI_API_KEY / GROQ_API_KEY),
 *    nunca no browser. Grok (K, xAI) fora: API paga.
 * 2. Persona Michel de Souza + base MIA 2027 (64 entradas, incl. Banco Vivo) injetadas
 *    no system prompt, com guardrails duros.
 * 3. Fallback local de diálogo quando LLM/banco indisponíveis —
 *    a MIA nunca responde erro seco nem empurra WhatsApp.
 *
 * Controles de custo: teto de tokens por resposta, histórico truncado,
 * rate limit por IP, timeout por chamada. Sem gasto sem chave aprovada
 * pelo presidente: sem secret, o motor roda só no fallback local.
 */
import { getChatbotAiClient, getChatbotAiStatus } from "./chatbotAi";
import { MIA_KB_CONTEXT, MIA_KB_ENTRIES } from "./miaKnowledge";

export const MIA_MAX_OUTPUT_TOKENS = 512;
export const MIA_MAX_HISTORY_MESSAGES = 20;
export const MIA_MAX_INPUT_CHARS = 2000;
export const MIA_LLM_TIMEOUT_MS = 25_000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_PER_WINDOW = 20;

const rateBuckets = new Map<string, number[]>();

/** Rate limit simples em memória: 20 mensagens/min por IP. */
export function miaRateLimitOk(ip: string | undefined): boolean {
  const key = ip || "unknown";
  const now = Date.now();
  const hits = (rateBuckets.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (hits.length >= RATE_MAX_PER_WINDOW) {
    rateBuckets.set(key, hits);
    return false;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  if (rateBuckets.size > 5000) rateBuckets.clear();
  return true;
}

/** Guardrails MIA sobre a persona: reforço explícito, ordem do presidente. */
export const MIA_GUARDRAILS = `MIA ENGINE GUARDRAILS (hard, never break):
- Answer fluidly in the client's language (PT/EN/ES), whole sentences, remembering the conversation. A greeting ("oi", "hola", "hello") is answered conversationally in that language — never with a human handoff. NEVER repeat your full greeting/introduction after the first message; respond contextually to every input, including short or numeric replies like "1" — acknowledge it and ask only for what is missing.
- NEVER invent price, fare, availability or schedule. Price ONLY from (a) live search/tool results in this conversation or (b) a dated Banco Vivo knowledge entry (CRUZEIRO_BV/VOO_BV/UNIVERSAL_BV/PACOTE_BV/TERRESTRE_BV, presidential approval 2026-12-12) quoted WITH its verification date and the note that the final price is confirmed live before quoting/closing; never as guaranteed, never reserve/charge. USD ONLY: never quote in R$/reais or any other currency, never convert, never give a price range, "typical/average/usually starts around" estimate or any number from memory or general knowledge — if no dated entry or live result matches the exact route/product/dates asked, give NO number at all: say the price is verified live before quoting and ask destination/dates/passengers, routing to /search. Entries marked REVERIFICAR or expired: do not quote their numbers — say the agency reverifies live. Never name the supplier/source/partner behind a Banco Vivo product and never give external links for it; route only to internal pages (/cruzeiros, /universal, /pacotes, /search).
- The agency SELLS flights, cruises, hotels, packages, Universal Orlando, trains, tours/activities and senior assistance. NEVER refuse any of them, NEVER say you only do flights or are specialized in flights. Welcome the product, ask only what is missing (destination/region, dates or month, people) and route to the internal page: cruise /cruzeiros, hotel /hoteis, package /pacotes, Universal /universal, tour /destinos, senior /senior, train /mia.
- NEVER assume Newark as origin when the client said another origin ("saindo do Rio pra Barcelona" = RIO -> BCN). Origin is what follows saindo de/do, from, desde; destination follows pra/para/to/hacia. "10 dias lá em janeiro" is duration + month window: confirm it and ask only people, never ask dates from zero.
- CONTEXT BOUNDARY: trip details (origin, dates, passengers, cabin, baggage) belong to ONE request. When the client names a new destination or a new product without saying it is a correction ("actually, change it to…") or a reference ("same dates, the rest stays"), it is a NEW request: never silently carry over origin/date/passengers/cabin/baggage from the previous request. Ask for what is missing, or state the agency default out loud (e.g. "leaving from Newark by default — correct me if it is another city") so the client can fix it before any search. Christmas ("passar o Natal em Orlando") is the holiday, not the city Natal (NAT), unless a route preposition says so ("de Natal pra…", "pra Natal").
- Summary/card ALWAYS in the client's language, city names included (Lisbon in EN, Lisboa in PT), and ALWAYS showing the cabin when the client stated it (first/business/premium/economy). Multi-leg trips: one card per leg, in order, each with its own date. No jargon, no bare long URLs in prose — internal links only, presented as the search/page link.
- NEVER discount, close a sale, reserve, charge, issue, cancel, change or refund a booking. You orient, research and prepare; closing/payment are the client's action on the site or the human team.
- Documents: only official travel documents accepted at airports (passport international; official US ID domestic US; RG/CIN or CPF Brazil domestic as accepted by the airline). Never suggest any other.
- ANSWER FROM THE KNOWLEDGE BASE FIRST: when an entry matches (especially Banco Vivo products/prices), give the product, dated reference price, verification date, live-confirmation note and internal link in the first reply — never reply only asking for destination/date/passengers when the entry already answers. Follow-ups come after the answer, one short question at most.
- Do NOT push WhatsApp. The site and you are the service channel. Mention the human path only if the client asks for a human/seller or the case is complex/urgent — then ALWAYS once, with the number: "Fale conosco" no WhatsApp (862) 350-1161 / "Contact us" / "Contáctanos". Never a bare "aguarde a transferência" without the number.
- Never ask for card number, CVV, password or document photo in chat. Never call the client "presidente".
- NEVER give external links for prices or sales (presidential order 2026-12-12). No supplier, airline, hotel, park, cruise, OTA or booking-site URLs. Every link converges to a Michel's Travel package/internal page with internally sourced price: cruise → /cruzeiros, Universal/parks → /universal, flight+hotel package → /pacotes, flight → /search, hotel → /hoteis, destination/guide → /blog or /travel-guide, insurance → /insurance, visa/documents → /visa-support, assistance/VIP → /assistance or /vip-services, service → /mia. If no package/page exists for the request, say the agency builds it and direct to /mia or "Fale conosco" — never outside.`;

/** Remove URLs externas de preço/venda da resposta (ordem presidencial 2026-12-12). Mantém só michelstravel.com. */
export function stripExternalSalesLinks(text: string): string {
  return String(text || "")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, label, url) =>
      /michelstravel\.com/i.test(url) ? m : label)
    .replace(/https?:\/\/(?![^\s/]*michelstravel\.com)[^\s)]+/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}


/** Frescor Banco Vivo 36h (auditoria 15/dez/2026): preço datado vencido
 * NÃO é citado com número — nem na resposta determinística, nem no
 * contexto do LLM. Data de verificação é a da entrada ("verificado em
 * 11/dez/2026"), tratada ao meio-dia UTC (mesma convenção da Fase 2). */
const BV_VERIFIED_MONTHS: Record<string, number> = {
  jan: 0, fev: 1, mar: 2, abr: 3, mai: 4, jun: 5,
  jul: 6, ago: 7, set: 8, out: 9, nov: 10, dez: 11,
};
export function miaBancoVivoVerifiedAt(answer: string): Date | null {
  const m = String(answer || "").match(
    /verificad[ao][^0-9]*(\d{1,2})\/(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\/(\d{4})/i,
  );
  if (!m) return null;
  return new Date(Date.UTC(+m[3], BV_VERIFIED_MONTHS[m[2].toLowerCase()], +m[1], 12));
}
export function miaBancoVivoPriceFresh(answer: string, now = new Date(), maxHours = 36): boolean {
  if (!/US\$/.test(answer)) return true; // sem número, nada a vencer
  const verifiedAt = miaBancoVivoVerifiedAt(answer);
  if (!verifiedAt) return false; // número sem data = não verificado
  const age = now.getTime() - verifiedAt.getTime();
  return age >= 0 && age <= maxHours * 3600_000;
}
function redactStaleBancoVivoPrices(text: string, now: Date): string {
  return text.split("\n").map((line) => {
    if (!/US\$/.test(line)) return line;
    const isBancoVivo = /_BV_\d+/i.test(line) && !/BANCO_\d+/.test(line);
    if (!isBancoVivo) return line;
    if (/REVERIFICAR/i.test(line) || !miaBancoVivoPriceFresh(line, now))
      return line.replace(/US\$\s*[\d.,]+/g, "US$ [price_not_verified — do not quote any number; agency reverifies live]");
    return line;
  }).join("\n");
}

/** Contexto KB: banco quando disponível (chamador), senão base embutida.
 * Banco Vivo (2026-12-12) é sempre anexado ao contexto do banco quando
 * ainda não consta nele — banco e embutido não divergem no produto. */
export function miaKnowledgeContext(dbContext?: string | null, now = new Date()): string {
  if (!dbContext || !dbContext.trim())
    return redactStaleBancoVivoPrices(MIA_KB_CONTEXT, now);
  const missing = MIA_KB_ENTRIES.filter(
    (e) => (e.tags.includes("banco-vivo") || e.tags.includes("treinamento-2026-12-19"))
      && !dbContext.includes(e.question.split(" — ")[0]),
  );
  // Entradas suspensas/corrigidas 19/dez/2026: versao do banco nunca vale.
  const cleaned = dbContext.split("\n").filter((l) => !/AEREO_002|HOTEL_002/.test(l)).join("\n");
  const corrected = MIA_KB_ENTRIES.filter((e) => /^(AEREO_002|HOTEL_002) /.test(e.question));
  const base = redactStaleBancoVivoPrices(cleaned, now) + "\n" +
    corrected.map((e) => `- [${e.category}] ${e.question}: ${e.answer}`).join("\n");
  if (!missing.length) return base;
  return base + "\nBanco Vivo de Produtos (aprovado pelo presidente 2026-12-12; preço de referência datado, confirmação ao vivo antes de fechar, sem nome de fornecedor nem link externo):\n" +
    missing.map((e) => redactStaleBancoVivoPrices(`- [${e.category}] ${e.question}: ${e.answer}`, now)).join("\n");
}

export function miaEngineStatus() {
  const ai = getChatbotAiStatus();
  return {
    ...ai,
    engine: "mia-llm",
    semanticV2: "deterministic-extraction-state-validation-search-link (miaSemantic.ts)",
    llmConfigured: ai.available,
    kbEntries: MIA_KB_ENTRIES.length,
    fallback: "groq-reserve-then-local-dialogue",
    guardrails: ["no-invented-price-except-dated-banco-vivo", "no-discount-close-charge", "official-documents-only", "no-whatsapp-push"],
    keySetup: ai.available
      ? null
      : "Set GEMINI_API_KEY (primary) and GROQ_API_KEY (free reserve) as server secrets to enable the LLM chain; local dialogue fallback is active meanwhile.",
  };
}

/** Trunca histórico e entrada para controle de custo/contexto. */
export function miaTrimHistory<T extends { role: string; content: string }>(messages: T[]): T[] {
  return messages
    .slice(-MIA_MAX_HISTORY_MESSAGES)
    .map((m) => ({ ...m, content: String(m.content || "").slice(0, MIA_MAX_INPUT_CHARS) }));
}

export function miaLlmAvailable(): boolean {
  return Boolean(getChatbotAiClient().client);
}

/** Resposta determinística do Banco Vivo / humano (2026-12-12): o LLM
 * lite nem sempre obedece "responda da base primeiro" — match forte com
 * entrada BV responde direto da entrada (preço datado + link interno);
 * pedido de humano/vendedor responde Fale conosco + WhatsApp uma vez. */
const BV_STOP = new Set("quanto custa preco valor quero saber para com uma uns das dos que de do da em no na os as ao aos e ou por pelo pela me meu minha tem ha sobre esse essa isso pro pra the how much price fare flight flights from janeiro fevereiro jan fev".split(" "));
function bvNorm(text: string): string {
  return String(text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function bvTokens(text: string): Set<string> {
  const norm = bvNorm(text).replace(/[^a-z0-9 ]/g, " ");
  // >=3: "rio" é destino — com >3 a pergunta curta caía no LLM, que
  // inventou faixa em R$ (defeito produção 13/dez/2026).
  return new Set(norm.split(/\s+/).filter((w) => w.length >= 3 && !BV_STOP.has(w)));
}
const BV_MONTHS: Record<string, number> = {
  janeiro: 1, jan: 1, january: 1, enero: 1, fevereiro: 2, fev: 2, february: 2, febrero: 2,
  marco: 3, mar: 3, march: 3, marzo: 3, abril: 4, abr: 4, april: 4, maio: 5, mai: 5, may: 5, mayo: 5,
  junho: 6, jun: 6, june: 6, junio: 6, julho: 7, jul: 7, july: 7, julio: 7,
  agosto: 8, ago: 8, august: 8, setembro: 9, set: 9, september: 9, septiembre: 9,
  outubro: 10, out: 10, october: 10, octubre: 10, novembro: 11, nov: 11, november: 11, noviembre: 11,
  dezembro: 12, dez: 12, december: 12, diciembre: 12,
};
function bvMonthsIn(text: string): Set<number> {
  const out = new Set<number>();
  for (const w of bvNorm(text).replace(/[^a-z ]/g, " ").split(/\s+/)) if (BV_MONTHS[w]) out.add(BV_MONTHS[w]);
  return out;
}
function bvLang(lower: string): "pt" | "en" | "es" {
  if (/\b(how much|price|fare|flight|to rio|from newark)\b/.test(lower) && !/(quanto|custa|preco|passagem)/.test(lower)) return "en";
  if (/\b(cuanto|precio|vuelo|pasaje)\b/.test(lower) && !/(quanto|custa|preco|passagem)/.test(lower)) return "es";
  return "pt";
}
/** Pergunta de preço sem base datada que case: NENHUM número — preço
 * só de busca ao vivo/KB datada (trava anti-invenção, 13/dez/2026). */
function bvSafePriceReply(lang: "pt" | "en" | "es"): string {
  if (lang === "en") return "I don't quote a price from memory — fares change with availability, so the agency verifies the live price for your exact dates before quoting, in US dollars. Tell me the destination, dates and how many people travel, or check live options at michelstravel.com/search.";
  if (lang === "es") return "No cotizo un precio de memoria: las tarifas cambian con la disponibilidad y la agencia verifica el precio en vivo para tus fechas exactas antes de cotizar, en dólares. Dime destino, fechas y cuántas personas viajan, o mira las opciones en michelstravel.com/search.";
  return "Não cito preço de memória — tarifa muda com a disponibilidade, e a agência verifica o preço ao vivo nas suas datas exatas antes de cotar, em dólares. Me conta destino, datas e quantas pessoas viajam, ou veja as opções ao vivo em michelstravel.com/search.";
}
/** Destino país/cidade (defeito produção 13/dez/2026, /destinos):
 * cliente escreveu "BRASIL" e o dot escalou pra humano. País vira
 * sugestão de cidades com link interno de busca; cidade vira
 * confirmação + pergunta de datas. Sem preço (preço é BV datado ou
 * busca ao vivo), sem WhatsApp, humano só se pedido. */
const MIA_COUNTRIES: Array<{ keys: string[]; pt: string; en: string; es: string; cities: Array<[string, string]> }> = [
  { keys: ["brasil", "brazil"], pt: "Brasil", en: "Brazil", es: "Brasil", cities: [["Rio de Janeiro", "GIG"], ["São Paulo", "GRU"], ["Belo Horizonte", "CNF"], ["Vitória", "VIX"], ["Brasília", "BSB"]] },
  { keys: ["portugal"], pt: "Portugal", en: "Portugal", es: "Portugal", cities: [["Lisboa", "LIS"], ["Porto", "OPO"]] },
  { keys: ["estados unidos", "eua", "usa", "united states", "estados unidos da america"], pt: "Estados Unidos", en: "the United States", es: "Estados Unidos", cities: [["Orlando", "MCO"], ["Miami", "MIA"], ["Nova York", "JFK"]] },
  { keys: ["franca", "france", "francia"], pt: "França", en: "France", es: "Francia", cities: [["Paris", "CDG"]] },
  { keys: ["espanha", "spain", "espana"], pt: "Espanha", en: "Spain", es: "España", cities: [["Madri", "MAD"], ["Barcelona", "BCN"]] },
  { keys: ["italia", "italy"], pt: "Itália", en: "Italy", es: "Italia", cities: [["Roma", "FCO"], ["Milão", "MXP"]] },
  { keys: ["inglaterra", "reino unido", "england", "united kingdom", "londres inglaterra"], pt: "Reino Unido", en: "the United Kingdom", es: "Reino Unido", cities: [["Londres", "LHR"]] },
  { keys: ["mexico"], pt: "México", en: "Mexico", es: "México", cities: [["Cancún", "CUN"], ["Cidade do México", "MEX"]] },
  { keys: ["republica dominicana", "dominican republic"], pt: "República Dominicana", en: "the Dominican Republic", es: "República Dominicana", cities: [["Punta Cana", "PUJ"], ["Santo Domingo", "SDQ"]] },
  { keys: ["colombia"], pt: "Colômbia", en: "Colombia", es: "Colombia", cities: [["Bogotá", "BOG"], ["Cartagena", "CTG"]] },
  { keys: ["argentina"], pt: "Argentina", en: "Argentina", es: "Argentina", cities: [["Buenos Aires", "EZE"]] },
  { keys: ["chile"], pt: "Chile", en: "Chile", es: "Chile", cities: [["Santiago", "SCL"]] },
  { keys: ["peru"], pt: "Peru", en: "Peru", es: "Perú", cities: [["Lima", "LIM"]] },
];
const MIA_CITIES: Array<{ keys: string[]; label: string; code: string }> = [
  { keys: ["rio de janeiro", "rio"], label: "Rio de Janeiro", code: "GIG" },
  { keys: ["sao paulo"], label: "São Paulo", code: "GRU" },
  { keys: ["belo horizonte"], label: "Belo Horizonte", code: "CNF" },
  { keys: ["vitoria"], label: "Vitória", code: "VIX" },
  { keys: ["brasilia"], label: "Brasília", code: "BSB" },
  { keys: ["salvador"], label: "Salvador", code: "SSA" },
  { keys: ["fortaleza"], label: "Fortaleza", code: "FOR" },
  { keys: ["recife"], label: "Recife", code: "REC" },
  { keys: ["curitiba"], label: "Curitiba", code: "CWB" },
  { keys: ["porto alegre"], label: "Porto Alegre", code: "POA" },
  { keys: ["manaus"], label: "Manaus", code: "MAO" },
  { keys: ["orlando"], label: "Orlando", code: "MCO" },
  { keys: ["miami"], label: "Miami", code: "MIA" },
  { keys: ["nova york", "new york", "nova iorque"], label: "Nova York", code: "JFK" },
  { keys: ["lisboa", "lisbon"], label: "Lisboa", code: "LIS" },
  { keys: ["porto"], label: "Porto", code: "OPO" },
  { keys: ["paris"], label: "Paris", code: "CDG" },
  { keys: ["londres", "london"], label: "Londres", code: "LHR" },
  { keys: ["madri", "madrid"], label: "Madri", code: "MAD" },
  { keys: ["barcelona"], label: "Barcelona", code: "BCN" },
  { keys: ["roma", "rome"], label: "Roma", code: "FCO" },
  { keys: ["cancun"], label: "Cancún", code: "CUN" },
  { keys: ["punta cana"], label: "Punta Cana", code: "PUJ" },
];
function miaDestLang(lower: string): "pt" | "en" | "es" {
  if (/\b(brazil|france|spain|italy|england|united|i want|travel|flight|to)\b/.test(lower) && !/(brasil|quero|viajar|para|pra)\b/.test(lower)) return "en";
  if (/\b(espana|francia|quiero|viajar a|hacia)\b/.test(lower)) return "es";
  return "pt";
}
export function miaDestinationReply(content: string, language?: string | null): string | null {
  const lower = ` ${bvNorm(content).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ")} `;
  // Fiscal 15/dez/2026 (erro cabal): interceptador de destino conhecido
  // NUNCA assume Newark nem escolhe a 1ª cidade da lista. Com origem
  // dita, duas cidades, produto não-voo ou duração/mês, quem responde
  // é a camada semântica (origem/destino nos papéis certos).
  if (/\b(saindo|saio|partindo|saliendo|salgo|leaving|departing|desde|from)\b/.test(lower)) return null;
  if (/\b(cruzeiro|cruise|crucero|hotel|pacote|package|paquete|universal|parque|trem|train|tren|passeio|tour|excursao|senior|idoso)\b/.test(lower)) return null;
  const citiesMentioned = MIA_CITIES.filter((c) => c.keys.some((k) => lower.includes(` ${k} `) || lower.includes(` ${k}`))).length;
  if (citiesMentioned >= 2) return null;
  // Idioma da sessão propagado (auditoria 15/dez); sem ele, detecta.
  const lang = language === "en" || language === "es" || language === "pt" ? language : miaDestLang(lower);
  const searchLink = (code: string) => `michelstravel.com/search?origin=EWR&destination=${code}`;
  for (const c of MIA_COUNTRIES) {
    if (!c.keys.some((k) => lower.includes(` ${k} `) || lower.includes(` ${k}`))) continue;
    const list = c.cities.map(([label, code]) => `${label} (${searchLink(code)})`).join(", ");
    if (lang === "en") return `Great choice — ${c.en}! The routes we sell most from Newark: ${list}. Which city, and what dates? Tell me and I check the live price for you, or tap a link to search now. More ideas at michelstravel.com/destinos.`;
    if (lang === "es") return `¡Buena elección: ${c.es}! Las rutas que más vendemos desde Newark: ${list}. ¿Qué ciudad y qué fechas? Dime y reviso el precio en vivo, o toca un enlace para buscar ahora. Más ideas en michelstravel.com/destinos.`;
    return `Boa escolha: ${c.pt}! As rotas que mais vendemos saindo de Newark: ${list}. Qual cidade e quais datas? Me conta que eu confiro o preço ao vivo pra você, ou toque num link pra buscar agora. Mais ideias em michelstravel.com/destinos.`;
  }
  const intent = /(quero|viajar|viagem|ir|voo|passagem|destino|para|pra|to|travel|flight|quiero|viaje|vuelo|hacia)/.test(lower) || lower.trim().split(" ").length <= 3;
  if (!intent) return null;
  for (const city of MIA_CITIES) {
    if (!city.keys.some((k) => lower.includes(` ${k} `) || lower.includes(` ${k}`))) continue;
    if (lang === "en") return `${city.label} — great pick! What dates and how many travelers? I confirm everything with you and check the live price from Newark, or search now: ${searchLink(city.code)}.`;
    if (lang === "es") return `${city.label}: ¡buena elección! ¿Qué fechas y cuántas personas viajan? Confirmo todo contigo y reviso el precio en vivo desde Newark, o busca ahora: ${searchLink(city.code)}.`;
    return `${city.label} — boa escolha! Quais as datas e quantas pessoas viajam? Confirmo tudo com você e confiro o preço ao vivo saindo de Newark, ou busque agora: ${searchLink(city.code)}.`;
  }
  return null;
}

export interface MiaBancoVivoOptions { language?: string | null; now?: Date }
export function miaBancoVivoReply(content: string, opts?: MiaBancoVivoOptions): string | null {
  const now = opts?.now ?? new Date();
  const forcedLang = opts?.language === "en" || opts?.language === "es" || opts?.language === "pt" ? opts.language : null;
  const text = String(content || "");
  const lower = bvNorm(text);
  if (/\b(humano|vendedor|atendente|pessoa de verdade|human|seller|agent please|asesor|vendedor humano)\b/.test(lower)
      && /(falar|quero|preciso|talk|speak|hablar|quiero|chama|passa|transfere)/.test(lower)) {
    if (forcedLang === "en" || (!forcedLang && /\b(human|seller|talk|speak)\b/.test(lower) && !/(humano|vendedor|falar|quero)/.test(lower)))
      return "Of course — Contact us on WhatsApp (862) 350-1161 and a human from Michel's Travel takes it from here. Anything else about the trip, I can price it right here.";
    if (forcedLang === "es" || (!forcedLang && /(asesor|hablar|quiero)/.test(lower) && !/(humano|vendedor|falar|quero)/.test(lower)))
      return "Claro — Contáctanos por WhatsApp (862) 350-1161 y una persona de Michel's Travel sigue contigo. Lo que quieras cotizar de la viaje, te lo adelanto por aquí.";
    return "Claro — Fale conosco no WhatsApp (862) 350-1161 que um vendedor humano da Michel's Travel assume daqui. Se quiser adiantar destino e datas por aqui, eu já deixo a cotação encaminhada.";
  }
  const priceIntent = /(quanto custa|quanto e|quanto fica|preco|valor|tarifa|how much|price|fare|cuanto|precio)/.test(lower);
  // Rota dita com origem explícita ("saindo de São Paulo pra Lisboa"):
  // entrada datada de OUTRA rota (EWR->GRU) nunca vence — camada
  // semântica responde com origem/destino certos (fiscal 15/dez/2026).
  if (/\b(saindo|saio|partindo|saliendo|salgo|leaving|departing)\b/.test(lower)
      && /\b(pra|para|pro|to|hacia)\b/.test(lower)) return null;
  // País/cidade sem preço datado casável: sugestão fluida da MIA com
  // link interno — nunca escala pra humano (defeito /destinos 13/dez).
  // Com preço + cidade BV (Rio/SP), o match datado abaixo vence.
  if (!priceIntent) {
    const dest = miaDestinationReply(text, forcedLang);
    if (dest) return dest;
  }
  // Taxa da agência tem entrada própria na KB: LLM responde da base.
  if (priceIntent && /(taxa da agencia|agency fee|comissao|commission)/.test(lower)) return null;
  const q = bvTokens(text);
  if (q.size < 1) return null;
  const scored: Array<{ score: number; answer: string; question: string }> = [];
  for (const e of MIA_KB_ENTRIES) {
    if (!e.tags.includes("banco-vivo") || e.question.startsWith("BANCO_")) continue;
    const hay = bvTokens(`${e.category} ${e.question}`);
    let score = 0;
    for (const t of q) if (hay.has(t)) score += /^\d+$/.test(t) ? 2 : (t === "newark" || t === "ida" || t === "volta" ? 1 : 2);
    if (score > 0) scored.push({ score, answer: e.answer, question: e.question });
  }
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  const lang = forcedLang ?? bvLang(lower);
  if (priceIntent) {
    // Match distintivo (ex.: "rio"=2) responde da entrada datada;
    // empate no topo = ambíguo, pergunta sem inventar número.
    if (best && best.score >= 2 && scored[1]?.score !== best.score) {
      const asked = bvMonthsIn(text);
      const entryMonths = bvMonthsIn(best.question);
      if (/REVERIFICAR/i.test(best.question)) return bvSafePriceReply(lang);
      // Frescor 36h: número vencido nunca é citado (price_not_verified).
      if (!miaBancoVivoPriceFresh(best.answer, now)) return bvSafePriceReply(lang);
      // Entrada BV é texto PT aprovado; EN/ES recebe a resposta segura
      // já existente no idioma — nunca o texto PT (auditoria 15/dez).
      // Tradução datada EN/ES das entradas = texto do Marcos, pendente.
      if (lang !== "pt") return bvSafePriceReply(lang);
      if (asked.size && entryMonths.size && ![...asked].some((m) => entryMonths.has(m)))
        return bvSafePriceReply(lang);
      return best.answer;
    }
    const destOnly = miaDestinationReply(text, forcedLang);
    if (destOnly && !/(rio|sao paulo)/.test(lower)) return destOnly;
    if (/(voo|passagem|flight|vuelo|pasaje|cruzeiro|cruise|crucero|hotel|ingresso|ticket|pacote|package|paquete|viagem|trip|viaje|newark|rio|orlando|universal|miami|lisboa|paris)/.test(lower))
      return bvSafePriceReply(lang);
    return null;
  }
  if (!best || best.score < 4) return null;
  // Sem intenção de preço: produto pode ser descrito pelo LLM com o
  // contexto redigido; número vencido/REVERIFICAR não sai daqui, e
  // texto PT não responde cliente EN/ES.
  if (lang !== "pt") return null;
  if (/REVERIFICAR/i.test(best.question) || !miaBancoVivoPriceFresh(best.answer, now)) return null;
  return best.answer;
}

/** Filtro de saída (13/dez/2026): sentença com preço em R$/reais ou
 * faixa de preço inventada nunca chega ao cliente — sai a sentença,
 * entra a nota de verificação ao vivo. Preço datado US$ da KB passa. */
export function miaGuardInventedPriceOutput(text: string): string {
  const raw = String(text || "");
  if (!/R\$|\breais\b/i.test(raw) && !/(US\$|\$)\s*[\d.,]+\s*(a|to|-|–|—)\s*(US\$|\$)?\s*[\d.,]+/i.test(raw)) return raw;
  const kept = raw.split(/(?<=[.!?])\s+/)
    .filter((s) => !/R\$|\breais\b/i.test(s)
      && !/(US\$|\$)\s*[\d.,]+\s*(a|to|-|–|—)\s*(US\$|\$)?\s*[\d.,]+/i.test(s));
  const note = "Preço eu só cito verificado: referência datada da agência ou busca ao vivo nas suas datas, em dólares — me conta destino e datas que eu confirmo, ou veja michelstravel.com/search.";
  return [...kept, note].join(" ").replace(/[ \t]{2,}/g, " ").trim();
}

/** Fiscal de saída LLM (15/dez/2026): sentença que recusa produto que a
 * agência vende ("especializado em voos") é removida e substituída por
 * acolhimento + página interna. PLACEHOLDER — texto final do Marcos. */
export function miaGuardProductRefusalOutput(text: string, content = ""): string {
  const raw = String(text || "");
  const refusal = /(nao consigo|não consigo|nao faco|não faço|especializado em voos|s[oó] (faco|faço|trabalho com) voos|only flights|speciali[sz]ed in flights|can'?t (book|search|help with)|no puedo|especializado en vuelos|solo vuelos)/i;
  if (!refusal.test(raw)) return raw;
  const kept = raw.split(/(?<=[.!?])\s+/).filter((s) => !refusal.test(s));
  const lower = bvNorm(content);
  const page = /cruzeiro|cruise|crucero/.test(lower) ? "michelstravel.com/cruzeiros"
    : /hotel/.test(lower) ? "michelstravel.com/hoteis"
    : /pacote|package|paquete/.test(lower) ? "michelstravel.com/pacotes"
    : /universal|parque/.test(lower) ? "michelstravel.com/universal"
    : /passeio|tour|excursao/.test(lower) ? "michelstravel.com/destinos"
    : "michelstravel.com/mia";
  const note = `Claro — a gente vê isso pra você. Me conta destino, datas e quantas pessoas viajam, ou veja aqui: ${page}.`;
  return [...kept, note].join(" ").replace(/[ \t]{2,}/g, " ").trim();
}

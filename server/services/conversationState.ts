/**
 * Motor de diálogo fluido da IA do site (ordem do presidente 2026-12-11:
 * conversa de verdade, frase inteira — não roteiro de escritório).
 *
 * Como funciona, com ou sem LLM:
 * - Cada mensagem do cliente é lida como frase inteira e dela saem os
 *   dados da viagem (origem, destino, datas, viajantes, classe,
 *   necessidades, orçamento).
 * - O estado da conversa é reconstruído relendo as mensagens do cliente
 *   em ordem: o que foi dito depois vence (correção natural — "não, é
 *   março", "somos três agora"), negação retira necessidade ("sem mala
 *   despachada"). Sem estado escondido: sobrevive a restart.
 * - Com LLM configurado, este estado entra no prompt como contexto e o
 *   modelo conversa livre com histórico. Sem LLM (preview hoje), o
 *   gerente de diálogo abaixo responde ligando nas respostas anteriores,
 *   pergunta só o que falta e confirma antes de buscar:
 *   "Entendi: ... Está certo?"
 * - Guardrails intactos: preço só da busca ao vivo, cliente confirma,
 *   nunca fecha/reserva/cobra.
 */

import { miaHolidayWordRole, miaNatalRole } from "./miaSemantic";

export type ChatLang = "pt" | "en" | "es";

export interface TripState {
  origin?: string; // IATA
  originLabel?: string;
  destination?: string;
  destinationLabel?: string;
  departDate?: string; // YYYY-MM-DD
  returnDate?: string;
  travelMonth?: number; // mês sem dia — dia a confirmar
  passengers?: number;
  cabinClass?: "economy" | "premium_economy" | "business" | "first";
  tripType?: "one-way" | "round-trip";
  needs: string[];
  budgetUsd?: number;
}

const CITIES: Array<{ names: string[]; code: string; label: string }> = [
  { names: ["newark"], code: "EWR", label: "Newark (EWR)" },
  { names: ["nova york", "new york", "nyc", "nueva york"], code: "JFK", label: "Nova York (JFK)" },
  { names: ["sao paulo", "guarulhos"], code: "GRU", label: "São Paulo (GRU)" },
  { names: ["rio de janeiro", "rio"], code: "GIG", label: "Rio de Janeiro (GIG)" },
  { names: ["belo horizonte"], code: "CNF", label: "Belo Horizonte (CNF)" },
  { names: ["vitoria", "vitória"], code: "VIX", label: "Vitória (VIX)" },
  { names: ["brasilia"], code: "BSB", label: "Brasília (BSB)" },
  { names: ["salvador"], code: "SSA", label: "Salvador (SSA)" },
  { names: ["recife"], code: "REC", label: "Recife (REC)" },
  { names: ["fortaleza"], code: "FOR", label: "Fortaleza (FOR)" },
  { names: ["manaus"], code: "MAO", label: "Manaus (MAO)" },
  { names: ["miami"], code: "MIA", label: "Miami (MIA)" },
  { names: ["orlando"], code: "MCO", label: "Orlando (MCO)" },
  { names: ["boston"], code: "BOS", label: "Boston (BOS)" },
  { names: ["los angeles"], code: "LAX", label: "Los Angeles (LAX)" },
  { names: ["chicago"], code: "ORD", label: "Chicago (ORD)" },
  { names: ["houston"], code: "IAH", label: "Houston (IAH)" },
  { names: ["atlanta"], code: "ATL", label: "Atlanta (ATL)" },
  { names: ["lisboa", "lisbon"], code: "LIS", label: "Lisboa (LIS)" },
  { names: ["madrid", "madri"], code: "MAD", label: "Madrid (MAD)" },
  { names: ["barcelona"], code: "BCN", label: "Barcelona (BCN)" },
  { names: ["paris"], code: "CDG", label: "Paris (CDG)" },
  { names: ["londres", "london"], code: "LHR", label: "Londres (LHR)" },
  { names: ["santo domingo"], code: "SDQ", label: "Santo Domingo (SDQ)" },
  { names: ["cancun"], code: "CUN", label: "Cancún (CUN)" },
  { names: ["punta cana"], code: "PUJ", label: "Punta Cana (PUJ)" },
  { names: ["natal"], code: "NAT", label: "Natal (NAT)" },
];

const MONTHS: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7,
  agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12,
  enero: 1, febrero: 2, marzo: 3, mayo: 5, junio: 6, julio: 7,
  septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};
const MONTH_LABEL: Record<ChatLang, string[]> = {
  pt: ["", "janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
  en: ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  es: ["", "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
};

function strip(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function inferYear(month: number, day: number): number {
  const now = new Date();
  const candidate = new Date(Date.UTC(now.getUTCFullYear(), month - 1, day, 12));
  return candidate < now ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
}

function iso(month: number, day: number, year?: number): string {
  const y = year ?? inferYear(month, day);
  return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

interface CityMention { code: string; label: string; index: number; role: "origin" | "destination" | "plain" }

function cityMentions(text: string): CityMention[] {
  const norm = strip(text);
  const mentions: CityMention[] = [];
  for (const city of CITIES) {
    for (const name of city.names) {
      // "Natal" pelo mesmo classificador estrutural do motor
      // semântico (vigias 21–22/dez/2026): festa/período/modificador
      // não é lugar, e a ocorrência-cidade pode ser a 2ª ("passar o
      // Natal em Natal", "hotel em Natal", "pro Natal em janeiro").
      let idx = -1;
      if (city.code === "NAT") {
        for (const m of norm.matchAll(/\bnatal\b/g)) {
          if (miaNatalRole(norm, m.index!) === "city") { idx = m.index!; break; }
        }
        if (idx < 0) continue;
      } else {
        idx = norm.indexOf(strip(name));
        if (idx < 0) continue;
      }
      const before = norm.slice(Math.max(0, idx - 24), idx);
      const role = /\b(saindo de|partindo de|de|from|desde|moro em|vivo em|vivo en|i live in)\s*$/.test(before)
        ? "origin"
        : /\b(para|pra|pro|to|hacia|destino|ir a|voy a|quero ir|queria ir|hotel em|hotel en|hotel in|em|en|in)\s*$/.test(before)
          ? "destination"
          : "plain";
      mentions.push({ code: city.code, label: city.label, index: idx, role });
      break;
    }
  }
  // IATA codes typed directly, in order
  for (const m of text.matchAll(/\b([A-Z]{3})\b/g)) {
    if (CITIES.some((c) => c.code === m[1]) && !mentions.some((x) => x.code === m[1])) {
      const city = CITIES.find((c) => c.code === m[1])!;
      mentions.push({ code: city.code, label: city.label, index: m.index ?? 0, role: "plain" });
    }
  }
  return mentions.sort((a, b) => a.index - b.index);
}

const NEED_RULES: Array<{ kind: string; add: RegExp; remove: RegExp }> = [
  { kind: "wheelchair", add: /cadeira de rodas|wheelchair|silla de ruedas|assistencia no aeroporto|ajuda para (andar|caminhar)/, remove: /(nao|sem|sin|not|no need)[^.]{0,24}(cadeira de rodas|wheelchair|silla de ruedas)/ },
  { kind: "aisle_seat", add: /assento no corredor|corredor|aisle|pasillo/, remove: /(nao|sem|sin|not|no need)[^.]{0,24}(corredor|aisle|pasillo)/ },
  { kind: "direct_flight", add: /voo direto|sem escala|sem parada|direct flight|nonstop|vuelo directo|sin escala/, remove: /pode ter escala|com escala (pode|tudo bem)|escala (pode|tudo bem)|stopover is fine|puede tener escala/ },
  { kind: "checked_baggage", add: /mala despachada|despachar (a )?mala|bagagem despachada|checked bag|equipaje facturado|maleta facturada/, remove: /(nao|não|sem|no|sin)[^.]{0,24}(mala despachada|despachar|checked bag|equipaje facturado)|so mala de mao|only carry|solo equipaje de mano/ },
  { kind: "companion", add: /acompanhante|companion|acompanante/, remove: /viajo sozinh|traveling alone|viajo solo/ },
  { kind: "medication_timing", add: /remedio|medicacao|insulina|medication|medicamento/, remove: /$^/ },
];

const NUMBER_WORDS: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
  uno: 1, dos: 2, cuatro: 4,
};

/** Extrai os dados de uma frase inteira e funde no estado (depois vence). */
export function applyUtterance(state: TripState, raw: string): TripState {
  const text = strip(raw);
  const mentions = cityMentions(raw);
  /* Fronteira de contexto (vigia 21/dez/2026 20:03): destino novo sem
   * correção/referência é pedido novo — origem/data/passageiros/
   * cabine do pedido anterior não herdam em silêncio. Destino igual
   * reapresentado com data após pedido completo idem ("passar o
   * Natal em Orlando" após NAT→MCO p/ 4). Necessidade da pessoa
   * (cadeira de rodas, acompanhante, remédio) atravessa. */
  const correction = /\b(na verdade|corrige|correcao|muda|mudar|troca|trocar|actually|instead|change it|en realidad|corrige|cambia)\b/.test(text);
  const reference = /\b(mesma data|mesmas datas|same dates?|misma fecha|o resto|the rest|el resto|continua igual|stays the same|fica igual)\b/.test(text);
  const explicitReset = /\b(outra viagem|nova viagem|nova busca|esquece isso|another trip|new trip|new search|start over|otro viaje|nuevo viaje|nueva busqueda)\b/.test(text);
  const destMention = mentions.filter((m) => m.role === "destination").pop()
    ?? mentions.filter((m) => m.role === "plain" && m.code !== state.origin).pop();
  // "Natal" cidade não é data; só a ocorrência-festa conta.
  const holidayMentioned = [...text.matchAll(/\bnatal\b/g)].some((m) => miaNatalRole(text, m.index!) === "holiday")
    || /\b(christmas|navidad)\b/.test(text);
  const dateMentioned = /\b\d{1,2}\s*(de\s+)?(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|january|february|march|april|may|june|july|august|september|october|november|december|enero|febrero|marzo|mayo|junio|julio|septiembre|octubre|noviembre|diciembre)\b|\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}\b|\b\d{1,2}\/\d{1,2}\b|\b20\d{2}-\d{2}-\d{2}\b/.test(text)
    || holidayMentioned;
  const priorComplete = !!(state.origin && state.destination && state.departDate);
  // Mesmo destino reapresentado como pedido inteiro após pedido
  // completo é contexto novo (vigia 22/dez/2026), igual ao motor
  // semântico; fragmento ("E Orlando?") continua o mesmo pedido.
  const restatedFullRequest = priorComplete && !!destMention
    && destMention.code === state.destination && !dateMentioned
    && (/\b(quero|queria|preciso|gostaria|voo|voos|passagem|passagens|viagem|viajar|want|need|flight|flights|trip|travel|fly|quiero|necesito|vuelo|vuelos|viaje)\b/.test(text)
      || /^(oi|ola|hello|hi|hey|hola|bom dia|boa tarde|boa noite|good morning|good afternoon|buenos dias|buenas)\b/.test(text.trim()))
    && !/\b(de novo|again|otra vez|mesmo destino|same destination|mismo destino)\b/.test(text);
  const newRequest = explicitReset || (!correction && !reference && !!state.destination && !!destMention
    && (destMention.code !== state.destination
      || (priorComplete && dateMentioned)
      || restatedFullRequest));
  const next: TripState = newRequest
    ? { needs: state.needs.filter((n) => ["wheelchair", "companion", "medication_timing"].includes(n)) }
    : { ...state, needs: [...state.needs] };

  // Cidades: marcador manda; correção ("não, Orlando") = última menção vence.
  const origins = mentions.filter((m) => m.role === "origin");
  const destinations = mentions.filter((m) => m.role === "destination");
  const plain = mentions.filter((m) => m.role === "plain");
  if (origins.length) {
    const o = origins[origins.length - 1];
    next.origin = o.code; next.originLabel = o.label;
  }
  if (destinations.length) {
    const d = destinations[destinations.length - 1];
    next.destination = d.code; next.destinationLabel = d.label;
  } else if (plain.length) {
    const candidates = plain.filter((m) => m.code !== next.origin);
    if (candidates.length && (next.destination || /quero|queria|ir|viajar|voo|passagem|flight|vuelo|destino|nao|não|corrige|muda|troca|want|need|spend|christmas|navidad|quiero|pasar|viaje|trip|travel|conhecer|conocer|hotel|first class|primera clase|primeira classe/.test(text))) {
      const d = candidates[candidates.length - 1];
      if (!next.destination || candidates.length > 1 || /(nao|não|corrige|muda|troca|na verdade)/.test(text)) {
        next.destination = d.code; next.destinationLabel = d.label;
      } else if (!next.origin && plain.length >= 2) {
        next.origin = plain[0].code; next.originLabel = plain[0].label;
        next.destination = plain[plain.length - 1].code; next.destinationLabel = plain[plain.length - 1].label;
      }
    } else if (!next.origin && plain.length >= 2) {
      next.origin = plain[0].code; next.originLabel = plain[0].label;
      next.destination = plain[plain.length - 1].code; next.destinationLabel = plain[plain.length - 1].label;
    }
  }
  if (next.origin && next.destination === next.origin) {
    next.destination = undefined; next.destinationLabel = undefined;
  }

  // Datas: "25 de janeiro", "janeiro 25", "25/01", ISO, mês sozinho, mês que vem.
  const foundDates: string[] = [];
  for (const m of text.matchAll(/\b(20\d{2})-(\d{2})-(\d{2})\b/g)) foundDates.push(`${m[1]}-${m[2]}-${m[3]}`);
  if (!foundDates.length) {
    for (const m of text.matchAll(/\b(\d{1,2})\s*(?:de\s+)?(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|january|february|march|april|may|june|july|august|september|october|november|december|enero|febrero|marzo|mayo|junio|julio|septiembre|octubre|noviembre|diciembre)\b/g)) {
      foundDates.push(iso(MONTHS[m[2]], Number(m[1])));
    }
    // EN "March 10, 2027" (mês antes do dia) — sem isso o cartão EN
    // de primeira classe saía sem data (vigia 22/dez/2026).
    if (!foundDates.length) {
      for (const m of text.matchAll(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/g)) {
        foundDates.push(iso(MONTHS[m[1]], Number(m[2]), m[3] ? Number(m[3]) : undefined));
      }
    }
    if (!foundDates.length) {
      for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g)) {
        const day = Number(m[1]); const month = Number(m[2]);
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
          foundDates.push(iso(month, day, m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : undefined));
        }
      }
    }
  }
  if (foundDates.length >= 1) {
    next.departDate = foundDates[0];
    next.travelMonth = Number(foundDates[0].slice(5, 7));
    if (foundDates.length >= 2) {
      next.returnDate = foundDates[1];
      next.tripType = "round-trip";
    }
  } else if (/\b(vespera de natal|noite de natal|christmas eve|nochebuena)\b/.test(text)) {
    next.departDate = iso(12, 24);
    next.travelMonth = 12;
  } else if (holidayMentioned) {
    // Festa como data (25/dez), nunca cidade: "passar o Natal em
    // Orlando" / "Christmas in Orlando" / "Navidad en Orlando".
    next.departDate = iso(12, 25);
    next.travelMonth = 12;
  } else {
    const monthOnly = text.match(/\b(?:em|no mes de|in|en)\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|january|february|march|april|may|june|july|august|september|october|november|december|enero|febrero|marzo|mayo|junio|julio|septiembre|octubre|noviembre|diciembre)\b/);
    if (monthOnly) {
      next.travelMonth = MONTHS[monthOnly[1]];
      next.departDate = undefined; // mês sem dia: dia a confirmar, nunca inventar
    } else if ([...text.matchAll(/\bnatal\b/g)].some((m) => miaNatalRole(text, m.index!) === "holiday_period")
        || [...text.matchAll(/\b(christmas|navidad)\b/g)].some((m) => miaHolidayWordRole(text, m.index!) === "holiday_period")) {
      // Período da festa: janela de dezembro, dia a confirmar.
      next.travelMonth = 12;
      next.departDate = undefined;
    } else if (/mes que vem|next month|mes que viene|proximo mes/.test(text)) {
      next.travelMonth = (new Date().getMonth() + 1) % 12 + 1;
      next.departDate = undefined;
    }
  }
  if (/ida e volta|com volta|round.?trip|ida y vuelta|voltando|returning|regresando/.test(text)) next.tripType = "round-trip";
  if (/so ida|apenas ida|one.?way|solo ida/.test(text)) { next.tripType = "one-way"; next.returnDate = undefined; }

  // Viajantes
  const pax = text.match(/\b(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|one|two|three|four|five|six|uno|dos|cuatro)\s+(pessoas|passageiros|viajantes|adultos|people|passengers|travelers|travellers|personas|pasajeros|viajeros)\b/)
    || text.match(/\b(?:somos|seremos|we are|we're|somos)\s+(\d+|dois|duas|tres|quatro|cinco|two|three|four|five|dos|cuatro)\b/);
  if (pax) {
    const n = NUMBER_WORDS[pax[1]] || Number(pax[1]);
    if (n >= 1 && n <= 9) next.passengers = n;
  } else if ((/\beu e (minha|meu)\b/.test(text) || /\b(con|with) (mi|my) (esposa|esposo|wife|husband)\b/.test(text)) && !next.passengers) {
    next.passengers = 2;
  } else if (/viajo sozinh|sou so eu|traveling alone|just me|viajo solo|soy solo yo/.test(text)) {
    next.passengers = 1;
  }

  // Classe (hífen incluso: "first-class"; ES "clase ejecutiva")
  if (/premium[ -]economy|economica premium|economica premium/.test(text)) next.cabinClass = "premium_economy";
  else if (/primeira classe|first[ -]class|primera clase/.test(text)) next.cabinClass = "first";
  else if (/executiva|ejecutiva|business/.test(text)) next.cabinClass = "business";
  else if (/economica|economy/.test(text)) next.cabinClass = "economy";

  // Necessidades e correções
  for (const rule of NEED_RULES) {
    if (rule.remove.test(text)) next.needs = next.needs.filter((n) => n !== rule.kind);
    else if (rule.add.test(text) && !next.needs.includes(rule.kind)) next.needs.push(rule.kind);
  }
  const budget = text.match(/(?:ate|no maximo|budget|presupuesto|maximo de)\D{0,16}(?:us\$|\$|dolares)?\s*([0-9][0-9.,]*)/);
  if (budget) next.budgetUsd = Number(budget[1].replace(/[.,](?=\d{3}\b)/g, "").replace(",", "."));

  return next;
}

export function deriveTripState(userTexts: string[]): TripState {
  return userTexts.reduce<TripState>((s, t) => applyUtterance(s, t), { needs: [] });
}

export function isSearchReady(state: TripState): boolean {
  return Boolean(state.origin && state.destination && state.departDate);
}

const NEED_LABEL: Record<ChatLang, Record<string, string>> = {
  pt: { wheelchair: "assistência/cadeira de rodas", aisle_seat: "assento no corredor", direct_flight: "voo direto", checked_baggage: "mala despachada", companion: "com acompanhante", medication_timing: "remédio em horário certo" },
  en: { wheelchair: "wheelchair assistance", aisle_seat: "aisle seat", direct_flight: "direct flight", checked_baggage: "checked bag", companion: "traveling with a companion", medication_timing: "medication on schedule" },
  es: { wheelchair: "asistencia/silla de ruedas", aisle_seat: "asiento en el pasillo", direct_flight: "vuelo directo", checked_baggage: "maleta facturada", companion: "con acompañante", medication_timing: "medicamento a horario" },
};

/** Resumo do entendimento — a frase "Entendi: ..." que liga a conversa. */
const CITY_LABEL_I18N: Record<string, { en: string; es: string }> = {
  LIS: { en: "Lisbon (LIS)", es: "Lisboa (LIS)" },
  JFK: { en: "New York (JFK)", es: "Nueva York (JFK)" },
  LHR: { en: "London (LHR)", es: "Londres (LHR)" },
  CDG: { en: "Paris (CDG)", es: "París (CDG)" },
  MAD: { en: "Madrid (MAD)", es: "Madrid (MAD)" },
  GIG: { en: "Rio de Janeiro (GIG)", es: "Río de Janeiro (GIG)" },
  GRU: { en: "São Paulo (GRU)", es: "São Paulo (GRU)" },
};
function cityLabel(code: string | undefined, label: string | undefined, lang: ChatLang): string | undefined {
  if (!label) return label;
  if (lang === "pt" || !code) return label;
  return CITY_LABEL_I18N[code]?.[lang] ?? label;
}

export function summarizeState(state: TripState, lang: ChatLang): string {
  const parts: string[] = [];
  const originLabel = cityLabel(state.origin, state.originLabel, lang);
  const destinationLabel = cityLabel(state.destination, state.destinationLabel, lang);
  if (originLabel && destinationLabel) parts.push(`${originLabel} → ${destinationLabel}`);
  else if (destinationLabel) parts.push(lang === "en" ? `to ${destinationLabel}` : lang === "es" ? `hacia ${destinationLabel}` : `para ${destinationLabel}`);
  else if (originLabel) parts.push(lang === "en" ? `from ${originLabel}` : lang === "es" ? `desde ${originLabel}` : `saindo de ${originLabel}`);
  if (state.departDate) parts.push(state.returnDate ? `${state.departDate} → ${state.returnDate}` : state.departDate);
  else if (state.travelMonth) {
    const m = MONTH_LABEL[lang][state.travelMonth];
    parts.push(lang === "en" ? `in ${m} (day to confirm)` : lang === "es" ? `en ${m} (día a confirmar)` : `em ${m} (dia a confirmar)`);
  }
  if (state.passengers) parts.push(lang === "en" ? `${state.passengers} traveler(s)` : lang === "es" ? `${state.passengers} viajero(s)` : `${state.passengers} viajante(s)`);
  if (state.cabinClass) {
    // Cabine no idioma do cliente (vigia 21/dez 20:03: cartão EN sem
    // cabine / em PT). Econômica dita também aparece.
    const cabinLabel: Record<ChatLang, Record<string, string>> = {
      pt: { economy: "econômica", premium_economy: "econômica premium", business: "classe executiva", first: "primeira classe" },
      en: { economy: "economy", premium_economy: "premium economy", business: "business class", first: "first class" },
      es: { economy: "económica", premium_economy: "económica premium", business: "clase ejecutiva", first: "primera clase" },
    };
    parts.push(cabinLabel[lang][state.cabinClass]);
  }
  for (const need of state.needs) if (NEED_LABEL[lang][need]) parts.push(NEED_LABEL[lang][need]);
  if (state.budgetUsd) parts.push(lang === "en" ? `budget up to US$ ${state.budgetUsd}` : lang === "es" ? `presupuesto hasta US$ ${state.budgetUsd}` : `orçamento até US$ ${state.budgetUsd}`);
  return parts.join(", ");
}

/** Próxima pergunta — só o que falta, ligada ao que já foi dito. */
export function nextQuestion(state: TripState, lang: ChatLang): string {
  if (!state.destination) {
    return lang === "en" ? "Where do you want to go?" : lang === "es" ? "¿A dónde quieres ir?" : "Pra onde você quer ir?";
  }
  if (!state.origin) {
    const dest = cityLabel(state.destination, state.destinationLabel, lang);
    return lang === "en"
      ? `And you leave from where to ${dest}?`
      : lang === "es"
        ? `¿Y sales desde dónde hacia ${dest}?`
        : `E você sai de onde pra ${dest}?`;
  }
  if (!state.departDate) {
    if (state.travelMonth) {
      const m = MONTH_LABEL[lang][state.travelMonth];
      return lang === "en"
        ? `In ${m}, which day do you want to leave — or is the day flexible? Flexible days usually price better.`
        : lang === "es"
          ? `En ${m}, ¿qué día quieres salir — o el día es flexible? Día flexible suele cotizar mejor.`
          : `Em ${m}, que dia você quer sair — ou o dia é flexível? Dia flexível costuma precificar melhor.`;
    }
    return lang === "en"
      ? "Which dates — departure, and return if round trip?"
      : lang === "es"
        ? "¿Qué fechas — salida, y regreso si es ida y vuelta?"
        : "Quais as datas — ida, e volta se for ida e volta?";
  }
  if (!state.passengers) {
    return lang === "en" ? "How many travelers?" : lang === "es" ? "¿Cuántos viajan?" : "Quantos viajam?";
  }
  return lang === "en"
    ? "Shall I search live now and rank Option 1 — Economy, Option 2 — Best value, Option 3 — Comfort?"
    : lang === "es"
      ? "¿Busco en vivo ahora y ordeno Opción 1 — Económica, Opción 2 — Mejor valor, Opción 3 — Confort?"
      : "Busco ao vivo agora e ordeno Opção 1 — Econômica, Opção 2 — Custo-benefício, Opção 3 — Conforto?";
}

/**
 * Resposta do gerente de diálogo (sem LLM): confirma o entendimento,
 * pergunta o que falta. Retorna null quando a frase não traz dado de
 * viagem nem estado prévio — aí quem responde é o conhecimento da casa.
 */
export function dialogueReply(
  userTexts: string[],
  lang: ChatLang,
): { message: string; state: TripState; ready: boolean } | null {
  const state = deriveTripState(userTexts);
  const summary = summarizeState(state, lang);
  if (!summary) return null;
  const ready = isSearchReady(state);
  const understood = lang === "en" ? "Got it" : lang === "es" ? "Entendido" : "Entendi";
  const right = lang === "en" ? "Is that right?" : lang === "es" ? "¿Está correcto?" : "Está certo?";
  return {
    state,
    ready,
    message: `${understood}: ${summary}. ${right} ${nextQuestion(state, lang)}`,
  };
}

/** Contexto estruturado para o prompt do LLM — conversa livre, estado firme. */
export function stateContextForPrompt(state: TripState): string | null {
  const summary = summarizeState(state, "en");
  if (!summary) return null;
  return `CONVERSATION STATE (extracted from the client's own words; later corrections already applied): ${summary}. Missing: ${[
    !state.destination && "destination",
    !state.origin && "origin",
    !state.departDate && "departure date",
    !state.passengers && "traveler count",
  ].filter(Boolean).join(", ") || "nothing — ready to search when the client confirms"}. Link your reply to what the client already said. If a knowledge-base/Banco Vivo entry answers the question (product, dated reference price, internal page), answer from it directly first and ask at most one short follow-up — do NOT restate-and-confirm or interrogate for missing details before that answer. Restate your understanding ("Entendi: ... Está certo?") only before a live search or filling a form.`;
}

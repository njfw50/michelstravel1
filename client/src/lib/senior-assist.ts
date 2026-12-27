import { CURATED_AIRPORTS, normalizeSearchText } from "./airports";

/**
 * MIA Sênior completa (ordem do presidente, 2026-12-13 00:43).
 * Textos: Marcos (mia-senior-completa-textos-marcos-2026-12-13.md).
 * Aplicação: Marina. Design: Léo.
 *
 * Modelo de viagem em trechos (legs) p/ idoso que vai a cidades do
 * interior, dois destinos, segundo trecho em voo separado, multi-cidade,
 * volta de outra cidade e paradas de dias. Extração determinística da
 * fala livre PT/EN/ES (a IA do /api/senior/chat propõe o mesmo formato;
 * este intérprete local é o fallback honesto e a base dos testes).
 * Nada aqui inventa preço, data ou aeroporto: cidade sem aeroporto vira
 * aeroporto de referência + nota de trecho terrestre "a confirmar";
 * assistência é registrada, nunca prometida confirmada.
 */

export type SeniorLang3 = "pt" | "en" | "es";

export interface TripLeg {
  originCity: string;
  originIata: string | null;
  destCity: string;
  destIata: string | null;
  /** cidade do interior sem aeroporto comercial */
  destInterior?: boolean;
  /** aeroporto de referência + nota terrestre honesta */
  groundNote?: string;
  /** mês/dia ditos pelo cliente; ano nunca inventado */
  month: number | null;
  day: number | null;
  /** dias de parada na cidade de destino antes do próximo trecho */
  stopoverDays: number | null;
  /** reserva separada das outras (risco explicado ao cliente) */
  separateTicket: boolean;
}

export interface SeniorTrip {
  legs: TripLeg[];
  openJaw: boolean;
  multiCity: boolean;
  evidence: string;
}

export type AssistNeedKind =
  | "wheelchair_airport" | "wheelchair_gate" | "wheelchair_seat"
  | "reduced_mobility" | "visual" | "hearing" | "medication" | "oxygen"
  | "companion" | "escort" | "special_meal" | "seat_aisle" | "seat_bathroom"
  | "extra_time" | "direct_flight" | "checked_baggage" | "budget";

export interface AssistNeed { kind: AssistNeedKind; label: string; evidence: string }

/** Cidades do interior sem aeroporto comercial -> aeroporto de referência.
 *  Distância é "cerca de", sempre com "a confirmar" na fala da MIA. */
export const INTERIOR_CITIES: Array<{ city: string; aliases?: string[]; airportCity: string; iata: string; km: number }> = [
  { city: "Ouro Preto", airportCity: "Belo Horizonte (Confins)", iata: "CNF", km: 110 },
  { city: "Tiradentes", airportCity: "Belo Horizonte (Confins)", iata: "CNF", km: 190 },
  { city: "Paraty", airportCity: "Rio de Janeiro", iata: "GIG", km: 240 },
  { city: "Búzios", aliases: ["Armação dos Búzios", "Buzios"], airportCity: "Rio de Janeiro", iata: "GIG", km: 170 },
  { city: "Aparecida", airportCity: "São Paulo (Guarulhos)", iata: "GRU", km: 170 },
  { city: "Campos do Jordão", aliases: ["Campos do Jordao"], airportCity: "São Paulo (Guarulhos)", iata: "GRU", km: 170 },
  { city: "Gramado", airportCity: "Porto Alegre", iata: "POA", km: 115 },
  { city: "Canela", airportCity: "Porto Alegre", iata: "POA", km: 120 },
  { city: "Bonito", airportCity: "Campo Grande", iata: "CGR", km: 300 },
  { city: "Pirenópolis", aliases: ["Pirenopolis"], airportCity: "Goiânia", iata: "GYN", km: 120 },
  { city: "Lençóis", aliases: ["Lencois"], airportCity: "Salvador", iata: "SSA", km: 420 },
  { city: "Trancoso", airportCity: "Porto Seguro", iata: "BPS", km: 75 },
  { city: "Itacaré", aliases: ["Itacare"], airportCity: "Ilhéus", iata: "IOS", km: 75 },
  { city: "Holambra", airportCity: "Campinas (Viracopos)", iata: "VCP", km: 45 },
  { city: "Socorro", airportCity: "Campinas (Viracopos)", iata: "VCP", km: 110 },
];

interface CityHit { city: string; iata: string | null; interior: boolean; groundNote?: string; index: number; end: number }

function groundNoteFor(c: (typeof INTERIOR_CITIES)[number], lang: SeniorLang3): string {
  if (lang === "en") return `${c.city} has no commercial airport. The flight lands in ${c.airportCity} (${c.iata}) and from there it is a ground trip of about ${c.km} km, to be confirmed.`;
  if (lang === "es") return `${c.city} no tiene aeropuerto comercial. El vuelo llega a ${c.airportCity} (${c.iata}) y desde allí es un tramo por tierra de unos ${c.km} km, a confirmar.`;
  return `${c.city} não tem aeroporto de voos comerciais. O voo chega em ${c.airportCity} (${c.iata}) e de lá é um trecho por terra, cerca de ${c.km} km, a confirmar.`;
}

function findCities(text: string, lang: SeniorLang3): CityHit[] {
  const norm = normalizeSearchText(text);
  const hits: CityHit[] = [];
  const push = (name: string, make: (index: number) => CityHit) => {
    const key = normalizeSearchText(name);
    if (key.length < 3) return;
    let from = 0;
    for (;;) {
      const i = norm.indexOf(key, from);
      if (i < 0) break;
      const before = i === 0 ? " " : norm[i - 1];
      const after = norm[i + key.length] || " ";
      if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) hits.push(make(i));
      from = i + key.length;
    }
  };
  for (const c of INTERIOR_CITIES) {
    for (const name of [c.city, ...(c.aliases || [])]) {
      push(name, (index) => ({ city: c.city, iata: c.iata, interior: true, groundNote: groundNoteFor(c, lang), index, end: index + normalizeSearchText(name).length }));
    }
  }
  // Aeroportos curados: cidade pode ter vários (São Paulo GRU/CGH) — IATA
  // só quando único; ambíguo fica null e a MIA pergunta (nunca chuta).
  const byCity = new Map<string, string[]>();
  for (const a of CURATED_AIRPORTS) {
    const arr = byCity.get(a.city) || [];
    arr.push(a.iata);
    byCity.set(a.city, arr);
  }
  for (const a of CURATED_AIRPORTS) {
    const codes = byCity.get(a.city) || [a.iata];
    const names = [a.city, ...(a.aliases || [])];
    for (const name of names) {
      push(name, (index) => ({
        city: a.city,
        iata: codes.length === 1 ? a.iata : null,
        interior: false,
        index,
        end: index + normalizeSearchText(name).length,
      }));
    }
  }
  // Sem sobreposição e sem repetir a mesma cidade colada; ordem da fala.
  hits.sort((x, y) => x.index - y.index || (y.end - y.index) - (x.end - x.index));
  const out: CityHit[] = [];
  for (const h of hits) {
    if (out.some((o) => h.index < o.end && o.index < h.end)) continue;
    if (out.length && out[out.length - 1].city === h.city && h.index - out[out.length - 1].end < 12) continue;
    out.push(h);
  }
  return out;
}

const MONTHS: Record<string, number> = {
  janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7,
  agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12,
  enero: 1, febrero: 2, marzo: 3, mayo: 5, junio: 6, julio: 7, septiembre: 9,
  octubre: 10, noviembre: 11, diciembre: 12,
};
export const MONTH_LABEL: Record<SeniorLang3, string[]> = {
  pt: ["", "janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
  en: ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  es: ["", "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
};

function findDates(text: string): Array<{ month: number; day: number | null; index: number }> {
  const norm = normalizeSearchText(text);
  const hits: Array<{ month: number; day: number | null; index: number }> = [];
  for (const [name, month] of Object.entries(MONTHS)) {
    const re = new RegExp(`(?:dia\\s+|day\\s+)?(\\d{1,2})?\\s*(?:de\\s+|of\\s+)?${name}\\b`, "g");
    for (const m of norm.matchAll(re)) {
      hits.push({ month, day: m[1] ? Number(m[1]) : null, index: m.index || 0 });
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}

const SEPARATE_RE = /voo separado|bilhete separado|passagem separada|outra passagem|outra reserva|reserva separada|separate (ticket|flight|booking)|vuelo separado|boleto separado|otra reserva|otro boleto/i;
const RETURN_RE = /voltar|volta|retornar|retorno|return|volver|vuelta|regresar/i;

/**
 * Extrai os trechos da fala livre. Cidades na ordem em que foram ditas
 * viram trechos encadeados (A→B, B→C…); "voltar para A" fecha o retorno;
 * correção ("na verdade não é X, é Y" / "corrige: …") troca o último
 * destino. Datas ditas são distribuídas aos trechos na ordem.
 */
export function extractSeniorTrip(raw: string, lang: SeniorLang3 = "pt", previous?: SeniorTrip | null): SeniorTrip | null {
  const text = raw.trim();
  if (!text) return previous || null;
  const norm = normalizeSearchText(text);
  const isCorrection = /na verdade|corrige|corrigindo|muda para|troca para|actually|en realidad|no es .* es /.test(norm);
  const cities = findCities(text, lang);

  // Correção de um trecho já entendido: a última cidade dita vence como
  // destino do último trecho (ou do trecho citado: "segundo trecho").
  if (isCorrection && previous && previous.legs.length && cities.length) {
    const target = /segundo trecho|second leg|segundo tramo/.test(norm) && previous.legs.length > 1
      ? 1
      : previous.legs.length - 1;
    const replacement = cities[cities.length - 1];
    const legs = previous.legs.map((l, i) =>
      i === target
        ? { ...l, destCity: replacement.city, destIata: replacement.iata, destInterior: replacement.interior, groundNote: replacement.groundNote }
        : l,
    );
    // Trecho seguinte sai da cidade corrigida.
    if (legs[target + 1]) legs[target + 1] = { ...legs[target + 1], originCity: replacement.city, originIata: replacement.iata };
    const dates = findDates(text);
    if (dates.length) legs[target] = { ...legs[target], month: dates[dates.length - 1].month, day: dates[dates.length - 1].day };
    return { ...previous, legs, evidence: text };
  }

  if (cities.length < 2) return previous || null;

  const separate = SEPARATE_RE.test(text);
  const dates = findDates(text);
  const legs: TripLeg[] = [];
  for (let i = 0; i < cities.length - 1; i += 1) {
    const from = cities[i];
    const to = cities[i + 1];
    if (from.city === to.city) continue;
    const stop = norm.match(new RegExp(`(\\d{1,2})\\s*(dias|days|dias)\\s+(em|in|en)\\s+${normalizeSearchText(to.city)}`))
      || norm.match(new RegExp(`(?:ficar|passar|stay|quedar(?:me)?)\\s+(\\d{1,2})\\s*(dias|days)`));
    legs.push({
      originCity: from.city,
      originIata: from.iata,
      destCity: to.city,
      destIata: to.iata,
      destInterior: to.interior,
      groundNote: to.groundNote,
      month: dates[i]?.month ?? null,
      day: dates[i]?.day ?? null,
      stopoverDays: stop && i === 0 ? Number(stop[1]) : null,
      separateTicket: separate && i >= 1,
    });
  }
  if (!legs.length) return previous || null;
  // Stopover genérico ("ficar 4 dias") cai no primeiro destino.
  const genericStop = norm.match(/(?:ficar|passar|stay(?:ing)?|quedar(?:me)?)\s+(\d{1,2})\s*(dias|days)/);
  if (genericStop && legs[0].stopoverDays === null) legs[0].stopoverDays = Number(genericStop[1]);

  const last = legs[legs.length - 1];
  const openJaw = legs.length >= 2 && RETURN_RE.test(text) && last.destCity === legs[0].originCity
    ? legs[legs.length - 2].destCity !== legs[0].destCity
    : legs.length >= 2 && /volto de outra cidade|volta de outra cidade|return from another|vuelvo desde otra/.test(norm);
  return { legs, openJaw, multiCity: legs.length >= 2, evidence: text };
}

/** Resumo "Entendi…" que a MIA lê antes de qualquer busca. */
export function tripSummary(trip: SeniorTrip, lang: SeniorLang3): string {
  const L = {
    pt: { head: "Entendi assim", leg: "trecho", from: "de", to: "para", stay: (d: number) => `ficando ${d} ${d === 1 ? "dia" : "dias"}`, sep: "em reserva separada", ok: "Está certo? Se algo estiver errado, me corrige que eu arrumo na hora." },
    en: { head: "Here is what I understood", leg: "leg", from: "from", to: "to", stay: (d: number) => `staying ${d} ${d === 1 ? "day" : "days"}`, sep: "on a separate booking", ok: "Is that right? If anything is wrong, tell me and I will fix it right away." },
    es: { head: "Entendí así", leg: "tramo", from: "desde", to: "hasta", stay: (d: number) => `quedándose ${d} ${d === 1 ? "día" : "días"}`, sep: "en una reserva separada", ok: "¿Está bien? Si algo está mal, me corrige y lo arreglo enseguida." },
  }[lang];
  const parts = trip.legs.map((leg, i) => {
    const date = leg.month ? `, ${leg.day ? `${leg.day} ` : ""}${lang === "en" ? "in" : "em"} ${MONTH_LABEL[lang][leg.month]}` : "";
    const stay = leg.stopoverDays ? `, ${L.stay(leg.stopoverDays)}` : "";
    const sep = leg.separateTicket ? `, ${L.sep}` : "";
    return `${L.leg} ${i + 1}: ${L.from} ${leg.originCity} ${L.to} ${leg.destCity}${date}${stay}${sep}`;
  });
  return `${L.head}: ${parts.join("; ")}. ${L.ok}`;
}

/** Só a próxima pergunta que falta — uma de cada vez. */
export function nextMissingQuestion(trip: SeniorTrip | null, lang: SeniorLang3): string | null {
  const Q = {
    pt: {
      route: "Me conta de onde você sai e para onde quer ir — pode ser mais de uma cidade, eu organizo os trechos.",
      date: (l: TripLeg) => `Só falta uma coisa: em que dia você quer ir de ${l.originCity} para ${l.destCity}?`,
      airport: (city: string) => `${city} tem mais de um aeroporto. Qual você prefere, ou quer que a agência indique o mais tranquilo?`,
    },
    en: {
      route: "Tell me where you leave from and where you want to go — it can be more than one city, I will organize the legs.",
      date: (l: TripLeg) => `Just one thing missing: what day do you want to go from ${l.originCity} to ${l.destCity}?`,
      airport: (city: string) => `${city} has more than one airport. Which do you prefer, or shall the agency suggest the calmest one?`,
    },
    es: {
      route: "Dígame desde dónde sale y a dónde quiere ir — pueden ser varias ciudades, yo organizo los tramos.",
      date: (l: TripLeg) => `Solo falta una cosa: ¿qué día quiere ir desde ${l.originCity} hasta ${l.destCity}?`,
      airport: (city: string) => `${city} tiene más de un aeropuerto. ¿Cuál prefiere, o la agencia le indica el más tranquilo?`,
    },
  }[lang];
  if (!trip || !trip.legs.length) return Q.route;
  for (const leg of trip.legs) {
    if (!leg.originIata) return Q.airport(leg.originCity);
    if (!leg.destIata) return Q.airport(leg.destCity);
    if (!leg.month || !leg.day) return Q.date(leg);
  }
  return null;
}

export function separateTicketWarning(lang: SeniorLang3): string {
  if (lang === "en") return "Please listen calmly: this leg is a separate booking from the other one. That means: 1) two different tickets; 2) when changing planes you may need to collect your bag and check it in again; 3) if the first flight is late, the other airline does not have to wait or rebook you for free. That is why we leave a generous gap between flights. Shall I build it this way, or do you prefer everything on one booking if available?";
  if (lang === "es") return "Escuche con calma: este tramo es una reserva separada de la otra. Eso significa: 1) dos boletos diferentes; 2) al cambiar de avión puede tener que recoger la maleta y facturarla de nuevo; 3) si el primer vuelo se retrasa, la otra aerolínea no está obligada a esperar ni a cambiarle el vuelo sin costo. Por eso dejamos un margen amplio entre vuelos. ¿Lo armo así, o prefiere todo en una sola reserva si existe?";
  return "Atenção, com calma: esse trecho é uma reserva separada da outra. Isso quer dizer: 1) são dois bilhetes diferentes; 2) ao trocar de voo, pode precisar pegar a mala e despachar de novo; 3) se o primeiro voo atrasar, a outra companhia não é obrigada a esperar nem remarcar sem custo. Por isso a gente deixa uma folga grande entre os voos. Quer que eu monte assim mesmo, ou prefere tudo numa reserva só, se houver?";
}

/* ---------------- Assistência ---------------- */

const NEED_DEFS: Array<{ kind: AssistNeedKind; label: Record<SeniorLang3, string>; patterns: RegExp[]; negated?: RegExp }> = [
  { kind: "wheelchair_seat", label: { pt: "Cadeira de rodas até o assento do avião", en: "Wheelchair to the airplane seat", es: "Silla de ruedas hasta el asiento del avión" },
    patterns: [/cadeira.*(at[ée] o assento|dentro do avi[ãa]o|at[ée] o avi[ãa]o)/i, /wheelchair.*(to (my|the) seat|onto the plane)/i, /silla.*hasta el asiento/i] },
  { kind: "wheelchair_gate", label: { pt: "Cadeira de rodas até o portão de embarque", en: "Wheelchair to the boarding gate", es: "Silla de ruedas hasta la puerta de embarque" },
    patterns: [/cadeira.*(port[ãa]o|embarque)/i, /wheelchair.*(gate|boarding)/i, /silla.*(puerta|embarque)/i] },
  { kind: "wheelchair_airport", label: { pt: "Cadeira de rodas / assistência no aeroporto", en: "Wheelchair / airport assistance", es: "Silla de ruedas / asistencia en el aeropuerto" },
    patterns: [/cadeira de rodas/i, /wheelchair/i, /silla de ruedas/i, /assist[êe]ncia no aeroporto/i, /airport assistance/i, /asistencia en el aeropuerto/i],
    negated: /(n[ãa]o|sem|sin|don'?t|do not)\b[^.]{0,24}(cadeira de rodas|wheelchair|silla de ruedas)|\bno\s+(wheelchair|silla)/i },
  { kind: "reduced_mobility", label: { pt: "Mobilidade reduzida — ajuda para andar", en: "Reduced mobility — help walking", es: "Movilidad reducida — ayuda para caminar" },
    patterns: [/mobilidade reduzida/i, /dificuldade para andar/i, /ajuda para (andar|caminhar)/i, /reduced mobility/i, /trouble walking/i, /movilidad reducida/i, /dificultad para caminar/i, /uso bengala/i, /walking stick|cane/i, /bast[óo]n/i] },
  { kind: "visual", label: { pt: "Dificuldade de visão — ajuda no embarque e avisos", en: "Low vision — help boarding and with announcements", es: "Dificultad de visión — ayuda al embarcar y con los avisos" },
    patterns: [/n[ãa]o enxergo/i, /enxergo (mal|pouco)/i, /baixa vis[ãa]o/i, /cego|cega/i, /low vision|visually impaired|blind/i, /no veo bien|baja visi[óo]n/i] },
  { kind: "hearing", label: { pt: "Dificuldade de audição — avisos por escrito", en: "Hard of hearing — written announcements", es: "Dificultad de audición — avisos por escrito" },
    patterns: [/n[ãa]o ou[çc]o/i, /ou[çc]o (mal|pouco)/i, /aparelho auditivo/i, /hard of hearing|hearing aid|deaf/i, /no oigo|aud[íi]fono/i] },
  { kind: "oxygen", label: { pt: "Oxigênio — autorização da companhia com antecedência", en: "Oxygen — airline authorization in advance", es: "Oxígeno — autorización de la aerolínea con anticipación" },
    patterns: [/oxig[êe]nio/i, /\boxygen\b/i, /ox[íi]geno/i] },
  { kind: "medication", label: { pt: "Remédio em horário certo — vai na bagagem de mão", en: "Medication on schedule — in carry-on bag", es: "Medicamento a horario — en el equipaje de mano" },
    patterns: [/rem[ée]dio/i, /medica[cç][aã]o/i, /insulina/i, /medication|medicine|insulin/i, /medicamento|medicina/i] },
  { kind: "escort", label: { pt: "Acompanhamento da companhia (viaja desacompanhado)", en: "Airline escort service (traveling unaccompanied)", es: "Acompañamiento de la aerolínea (viaja sin acompañante)" },
    patterns: [/desacompanhad/i, /menor desacompanhado/i, /unaccompanied/i, /sin acompa[ñn]ante/i, /preciso de acompanhamento/i] },
  { kind: "companion", label: { pt: "Viaja com acompanhante", en: "Traveling with a companion", es: "Viaja con acompañante" },
    patterns: [/acompanhante/i, /com meu (marido|filho|neto)/i, /com minha (esposa|filha|neta)/i, /\bcompanion\b/i, /acompa[ñn]ante/i],
    negated: /viajo sozinh|traveling alone|viajo solo|desacompanhad/i },
  { kind: "special_meal", label: { pt: "Refeição especial", en: "Special meal", es: "Comida especial" },
    patterns: [/refei[cç][aã]o especial/i, /comida (especial|sem sal|diab[ée]tic)/i, /special meal|diabetic meal|low.sodium/i, /comida especial|sin sal/i] },
  { kind: "seat_bathroom", label: { pt: "Assento perto do banheiro", en: "Seat near the bathroom", es: "Asiento cerca del baño" },
    patterns: [/perto do banheiro/i, /near the (bathroom|restroom|toilet)/i, /cerca del ba[ñn]o/i] },
  { kind: "seat_aisle", label: { pt: "Assento no corredor", en: "Aisle seat", es: "Asiento en el pasillo" },
    patterns: [/\bcorredor\b/i, /\baisle\b/i, /\bpasillo\b/i],
    negated: /(n[ãa]o|sem|sin|not)\b[^.]{0,20}(corredor|aisle|pasillo)|\bno\s+(aisle|pasillo)/i },
  { kind: "extra_time", label: { pt: "Mais tempo nas conexões, sem correria", en: "Extra time for connections, no rushing", es: "Más tiempo en las conexiones, sin prisa" },
    patterns: [/mais tempo (na|para a) conex/i, /conex[ãa]o (longa|tranquila|com folga)/i, /sem correria/i, /extra time|longer connection|no rushing/i, /m[áa]s tiempo en la conexi/i, /sin prisa/i] },
  { kind: "direct_flight", label: { pt: "Prefere voo direto, sem escala", en: "Prefers a direct flight, no stops", es: "Prefiere vuelo directo, sin escalas" },
    patterns: [/voo direto/i, /sem escala/i, /direct flight|nonstop/i, /vuelo directo|sin escala/i] },
  { kind: "checked_baggage", label: { pt: "Vai despachar mala", en: "Will check a bag", es: "Va a facturar maleta" },
    patterns: [/mala despachada/i, /despachar (a )?mala/i, /checked bag/i, /maleta facturada|equipaje facturado/i],
    negated: /(n[ãa]o|sem|sin|not)\b[^.]{0,24}(mala despachada|despachar|checked bag)|\bno\s+checked bag|s[óo] mala de m[ãa]o|only carry|solo equipaje de mano/i },
];

export function extractAssistNeeds(raw: string, lang: SeniorLang3 = "pt"): AssistNeed[] {
  const text = raw.trim();
  if (!text) return [];
  const out: AssistNeed[] = [];
  const seen = new Set<AssistNeedKind>();
  for (const def of NEED_DEFS) {
    if (def.negated?.test(text)) continue;
    for (const pattern of def.patterns) {
      const m = text.match(pattern);
      if (!m) continue;
      // Cadeira até assento/portão absorve a genérica de aeroporto.
      if (def.kind === "wheelchair_airport" && (seen.has("wheelchair_seat") || seen.has("wheelchair_gate"))) break;
      if (!seen.has(def.kind)) {
        seen.add(def.kind);
        out.push({ kind: def.kind, label: def.label[lang], evidence: `“${text.slice(Math.max(0, (m.index || 0) - 24), (m.index || 0) + m[0].length + 24).trim()}”` });
      }
      break;
    }
  }
  return out;
}

/** Frase honesta que acompanha toda assistência registrada. */
export function assistanceHonestNote(lang: SeniorLang3): string {
  if (lang === "en") return "Noted in your summary. This is not confirmed yet: after the booking, the agency requests it from the airline and confirms it with you. If the airline does not confirm, we tell you before the trip.";
  if (lang === "es") return "Anotado en su resumen. Todavía no está confirmado: después de la reserva, la agencia lo solicita a la aerolínea y se lo confirma a usted. Si la aerolínea no lo confirma, le avisamos antes del viaje.";
  return "Anotei no seu resumo. Isso ainda não está confirmado: depois da reserva, a agência solicita à companhia aérea e confirma com você. Se a companhia não confirmar, a gente avisa antes da viagem.";
}

/* ---------------- Nome soletrado ---------------- */

const SPELL_WORDS: Record<SeniorLang3, Record<string, string>> = {
  pt: { A: "amor", B: "bola", C: "casa", D: "dado", E: "elefante", F: "faca", G: "gato", H: "hotel", I: "igreja", J: "janela", K: "kilo", L: "lua", M: "Maria", N: "navio", O: "ovo", P: "pato", Q: "queijo", R: "rio", S: "sol", T: "teto", U: "uva", V: "vaca", W: "Wagner", X: "xícara", Y: "Yara", Z: "zebra" },
  en: { A: "Apple", B: "Ball", C: "Cat", D: "Dog", E: "Elephant", F: "Fish", G: "Goat", H: "House", I: "Ice", J: "Juice", K: "Kite", L: "Lion", M: "Mary", N: "Nose", O: "Orange", P: "Pig", Q: "Queen", R: "River", S: "Sun", T: "Table", U: "Umbrella", V: "Van", W: "Water", X: "Box", Y: "Yellow", Z: "Zebra" },
  es: { A: "amor", B: "bola", C: "casa", D: "dedo", E: "elefante", F: "foca", G: "gato", H: "hotel", I: "isla", J: "jardín", K: "kilo", L: "luna", M: "María", N: "nube", O: "oso", P: "pato", Q: "queso", R: "río", S: "sol", T: "taza", U: "uva", V: "vaca", W: "Walter", X: "xilófono", Y: "yoyo", Z: "zapato" },
};

/** "MARIA" -> "M de Maria, A de amor, R de rio, I de igreja, A de amor" */
export function spellName(name: string, lang: SeniorLang3 = "pt"): string {
  const joiner = lang === "en" ? " as in " : " de ";
  return name
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      word.split("").map((ch) => {
        if (ch === "-") return lang === "en" ? "hyphen" : lang === "es" ? "guion" : "hífen";
        if (ch === "'") return lang === "en" ? "apostrophe" : lang === "es" ? "apóstrofo" : "apóstrofo";
        const w = SPELL_WORDS[lang][ch];
        return w ? `${ch}${joiner}${w}` : ch;
      }).join(", "),
    )
    .join(" — ");
}

export function nameHasAccent(name: string): boolean {
  return /[À-ÖØ-öø-ÿ]/.test(name);
}

export function accentWarning(lang: SeniorLang3): string {
  if (lang === "en") return "Your name has an accent on the document. On the ticket, many airlines write it without the accent — what matters is that the letters are the same. The agency checks this with you before issuing.";
  if (lang === "es") return "Su nombre tiene acento en el documento. En el boleto, muchas aerolíneas lo escriben sin acento — lo importante es que las letras sean las mismas. La agencia lo verifica con usted antes de emitir.";
  return "Seu nome tem acento no documento. No bilhete, muitas companhias escrevem sem acento — o importante é as letras serem as mesmas. A agência confere isso com você antes de emitir.";
}

/** Captura nome soletrado: "M-A-R-I-A" / "m a r i a" após soletrando/spelling. */
export function parseSpelledLetters(raw: string): string | null {
  const m = raw.match(/(?:soletrando|soletra|spelling|deletreando)[:\s]*([A-Za-zÀ-ÿ](?:[\s\-.,]+[A-Za-zÀ-ÿ]){1,})/i)
    || raw.match(/\b([A-Z](?:-[A-Z]){2,})\b/);
  if (!m) return null;
  const letters = m[1].replace(/[\s\-.,]+/g, "").toUpperCase();
  return letters.length >= 2 ? letters : null;
}

/* ---------------- Supervisão ---------------- */

export type SupervisionStage =
  | "understand" | "names_documents" | "assistance" | "search"
  | "choose" | "passenger_data" | "payment" | "confirmation" | "before_flight";

export const SUPERVISION_LABELS: Record<SeniorLang3, Record<SupervisionStage, string>> = {
  pt: { understand: "Entender a viagem", names_documents: "Confirmar nomes e documentos", assistance: "Assistência", search: "Buscar opções", choose: "Escolher com calma", passenger_data: "Dados dos passageiros", payment: "Pagamento oficial no site", confirmation: "Confirmação da reserva", before_flight: "Antes do voo" },
  en: { understand: "Understand the trip", names_documents: "Confirm names and documents", assistance: "Assistance", search: "Search options", choose: "Choose calmly", passenger_data: "Passenger details", payment: "Official payment on the site", confirmation: "Booking confirmation", before_flight: "Before the flight" },
  es: { understand: "Entender el viaje", names_documents: "Confirmar nombres y documentos", assistance: "Asistencia", search: "Buscar opciones", choose: "Elegir con calma", passenger_data: "Datos de los pasajeros", payment: "Pago oficial en el sitio", confirmation: "Confirmación de la reserva", before_flight: "Antes del vuelo" },
};

export interface SupervisionState {
  tripUnderstood: boolean;
  namesConfirmed: boolean;
  assistanceReviewed: boolean;
  searching: boolean;
  optionsReady: boolean;
  chosen: boolean;
  passengerDataDone: boolean;
  paymentDone: boolean;
  confirmed: boolean;
}

export function supervisionStages(s: SupervisionState): Array<{ stage: SupervisionStage; status: "done" | "current" | "pending" }> {
  const order: SupervisionStage[] = ["understand", "names_documents", "assistance", "search", "choose", "passenger_data", "payment", "confirmation", "before_flight"];
  const done: Record<SupervisionStage, boolean> = {
    understand: s.tripUnderstood,
    names_documents: s.namesConfirmed,
    assistance: s.assistanceReviewed,
    search: s.optionsReady || s.chosen,
    choose: s.chosen,
    passenger_data: s.passengerDataDone,
    payment: s.paymentDone,
    confirmation: s.confirmed,
    before_flight: false,
  };
  let currentAssigned = false;
  return order.map((stage) => {
    if (done[stage]) return { stage, status: "done" as const };
    if (!currentAssigned) { currentAssigned = true; return { stage, status: "current" as const }; }
    return { stage, status: "pending" as const };
  });
}

export function beforeFlightChecklist(lang: SeniorLang3): string {
  if (lang === "en") return "Before leaving home: document in hand, medication in your carry-on bag, arrive early at the airport and, if you requested a wheelchair, tell the airline counter when you arrive.";
  if (lang === "es") return "Antes de salir de casa: documento en la mano, medicamentos en el equipaje de mano, llegar temprano al aeropuerto y, si pidió silla de ruedas, avisar en el mostrador de la aerolínea al llegar.";
  return "Antes de sair de casa: documento na mão, remédios na bagagem de mão, chegar cedo ao aeroporto e, se pediu cadeira de rodas, avisar no balcão da companhia ao chegar.";
}

/* ---------------- Comparar em palavras simples + conexão ---------------- */

export interface PlainOffer {
  priceTotal: number | null;
  currency: string;
  stops: number;
  longestWaitMinutes: number | null;
  arrivalTime: string | null;
  checkedBag: boolean | null;
}

export function plainCompareOffers(offers: PlainOffer[], lang: SeniorLang3): string {
  const fmtWait = (min: number | null) => {
    if (min === null) return lang === "en" ? "wait to be confirmed" : lang === "es" ? "espera a confirmar" : "espera a confirmar";
    const h = Math.floor(min / 60); const m = min % 60;
    return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`;
  };
  const lines = offers.slice(0, 3).map((o, i) => {
    const price = o.priceTotal !== null ? `${o.currency} ${o.priceTotal.toFixed(2)}` : (lang === "en" ? "price to be confirmed" : "preço a confirmar");
    if (lang === "en") return `Option ${i + 1}: ${price} total, ${o.stops === 0 ? "direct flight, no stops" : `${o.stops} stop${o.stops > 1 ? "s" : ""}, longest wait ${fmtWait(o.longestWaitMinutes)}`}${o.arrivalTime ? `, arrives at ${o.arrivalTime}` : ""}, ${o.checkedBag === null ? "baggage to be confirmed" : o.checkedBag ? "checked bag included" : "no checked bag included"}.`;
    if (lang === "es") return `Opción ${i + 1}: ${price} en total, ${o.stops === 0 ? "vuelo directo, sin escalas" : `${o.stops} escala${o.stops > 1 ? "s" : ""}, espera mayor de ${fmtWait(o.longestWaitMinutes)}`}${o.arrivalTime ? `, llega a las ${o.arrivalTime}` : ""}, ${o.checkedBag === null ? "equipaje a confirmar" : o.checkedBag ? "maleta facturada incluida" : "sin maleta facturada incluida"}.`;
    return `Opção ${i + 1}: ${price} no total, ${o.stops === 0 ? "voo direto, sem parada" : `${o.stops} ${o.stops > 1 ? "paradas" : "parada"}, maior espera de ${fmtWait(o.longestWaitMinutes)}`}${o.arrivalTime ? `, chega às ${o.arrivalTime}` : ""}, ${o.checkedBag === null ? "bagagem a confirmar" : o.checkedBag ? "mala despachada incluída" : "sem mala despachada incluída"}.`;
  });
  const tail = lang === "en" ? "Which one do you prefer? I can repeat it slowly." : lang === "es" ? "¿Cuál prefiere? Puedo repetirlo despacio." : "Qual você prefere? Posso repetir devagar.";
  return [...lines, tail].join(" ");
}

export function connectionExplainer(lang: SeniorLang3, wheelchair: boolean): string {
  const base = lang === "en"
    ? "At the connection: you get off the plane, follow the signs for connecting flights, go through security if asked, and wait at the gate of the next flight."
    : lang === "es"
      ? "En la conexión: usted baja del avión, sigue las señales de vuelos de conexión, pasa por seguridad si se lo piden, y espera en la puerta del próximo vuelo."
      : "Na conexão: você desce do avião, segue as placas de voos de conexão, passa pela segurança se pedirem, e espera no portão do próximo voo.";
  if (!wheelchair) return base;
  return base + (lang === "en"
    ? " With a wheelchair requested, the airport team accompanies you on that path."
    : lang === "es"
      ? " Con la silla de ruedas solicitada, el equipo del aeropuerto le acompaña en ese camino."
      : " Com a cadeira de rodas solicitada, a equipe do aeroporto acompanha você nesse caminho.");
}

/** "Não entendi" — versão simples da etapa atual, uma ideia só. */
export function simplifyStep(stage: SupervisionStage, lang: SeniorLang3): string {
  const S: Record<SeniorLang3, Record<SupervisionStage, string>> = {
    pt: {
      understand: "Sem problema, bem simples: me diz só para onde você quer ir.",
      names_documents: "Bem simples: seu nome tem que ser igual ao do documento, letra por letra. Eu leio de volta para você conferir.",
      assistance: "Bem simples: se você precisa de ajuda no aeroporto, como cadeira de rodas, me diz que eu anoto.",
      search: "Bem simples: eu procuro os voos para você e mostro as opções com preço total.",
      choose: "Bem simples: eu explico cada opção em palavras fáceis e você escolhe sem pressa.",
      passenger_data: "Bem simples: eu preencho seus dados com o que você me disse; você só confere.",
      payment: "Bem simples: o pagamento é feito aqui no site, de forma oficial. Eu nunca peço número de cartão na conversa.",
      confirmation: "Bem simples: depois do pagamento, você recebe a confirmação da reserva para guardar.",
      before_flight: "Bem simples: documento na mão, remédios na bolsa de mão e chegar cedo ao aeroporto.",
    },
    en: {
      understand: "No problem, very simple: just tell me where you want to go.",
      names_documents: "Very simple: your name must match your document, letter by letter. I read it back for you to check.",
      assistance: "Very simple: if you need help at the airport, like a wheelchair, tell me and I note it down.",
      search: "Very simple: I search the flights for you and show the options with the total price.",
      choose: "Very simple: I explain each option in easy words and you choose with no hurry.",
      passenger_data: "Very simple: I fill in your details from what you told me; you just check them.",
      payment: "Very simple: payment happens here on the site, officially. I never ask for a card number in chat.",
      confirmation: "Very simple: after payment, you receive the booking confirmation to keep.",
      before_flight: "Very simple: document in hand, medication in your carry-on, and arrive early at the airport.",
    },
    es: {
      understand: "Sin problema, muy simple: dígame solo a dónde quiere ir.",
      names_documents: "Muy simple: su nombre debe ser igual al del documento, letra por letra. Yo lo leo de vuelta para que lo verifique.",
      assistance: "Muy simple: si necesita ayuda en el aeropuerto, como silla de ruedas, dígame y lo anoto.",
      search: "Muy simple: yo busco los vuelos para usted y muestro las opciones con el precio total.",
      choose: "Muy simple: explico cada opción en palabras fáciles y usted elige sin prisa.",
      passenger_data: "Muy simple: completo sus datos con lo que me dijo; usted solo los verifica.",
      payment: "Muy simple: el pago se hace aquí en el sitio, de forma oficial. Nunca pido número de tarjeta en la conversación.",
      confirmation: "Muy simple: después del pago, usted recibe la confirmación de la reserva para guardarla.",
      before_flight: "Muy simple: documento en la mano, medicamentos en el bolso de mano y llegar temprano al aeropuerto.",
    },
  };
  return S[lang][stage];
}

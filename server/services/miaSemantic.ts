/**
 * MIA 2027 v2 — camada de extração semântica determinística (2026-12-13).
 *
 * Problema que resolve: o cliente diz a viagem inteira numa frase
 * ("Saio de Newark NJ e vou pro Rio de Janeiro. Dia 25 de dezembro de 26
 * só ida um adulto") e a MIA não pode responder pedindo o que já foi dito
 * nem inventar tarifa. Esta camada extrai estrutura (intenção, origem/
 * destino cidade+aeroporto, datas naturais PT/EN/ES incl. ano abreviado,
 * só-ida/ida-e-volta com negação, passageiros por extenso, crianças/bebês,
 * bagagem, condições, correções e referências), atualiza o estado da
 * conversa de forma seletiva, valida deterministicamente, pergunta SÓ o
 * que falta (zero redundância) e, com a viagem completa, seleciona a
 * ferramenta de busca com link interno funcional /search parametrizado.
 *
 * Rodada P0 (matriz de 1.000 casos, 2026-12-13): cidade seguida de
 * pontuação, cidade multi-aeroporto sem aeroporto nomeado vira código
 * metro (NYC/SAO/RIO/WAS/LON/PAR — nunca inventa aeroporto específico),
 * aeroporto nomeado (Galeão/Congonhas/Santos Dumont/Viracopos/LaGuardia…)
 * vence a cidade, datas relativas (dia da semana, feriado, N noites,
 * N dias depois, começo/fim de mês), data numérica EN mm/dd, orçamento e
 * datas flexíveis por extenso, correções com lugar/data negados ou
 * substituídos, adicionar cônjuge, conflitos (só-ida + volta, múltiplos
 * destinos) clarificam sem buscar, trava de segurança antes de responder
 * (injection/PII de terceiro/pagamento no chat/desconto imposto/link
 * externo/fornecedor), operação não autorizada (cancelar/emitir/cobrar/
 * estornar) recusa e escala, e estado do provedor conhecido pelo sistema
 * (timeout/429/vazio/parcial/tarifa velha) divulga sem buscar nem cotar.
 *
 * Provedores: Gemini primário -> Groq reserva -> fallback local
 * determinístico, preservando o estado em qualquer troca. Guarda
 * anti-alucinação: nenhum preço sai daqui (preço é busca ao vivo, tarifa
 * do provedor passada pelo chamador ou Banco Vivo datado); link é
 * validado antes de sair. Log interno sem conteúdo da mensagem.
 */
import { getChatbotAiChain } from "./chatbotAi";

export type MiaLang = "pt" | "en" | "es";
export type MiaIntent =
  | "flight_search" | "price_question" | "hotel" | "cruise"
  | "package" | "universal" | "train" | "tour" | "senior" | "car"
  | "transfer" | "insurance" | "disney"
  | "human" | "greeting" | "unknown";
/** Produtos que a agência VENDE (15/dez/2026, erro cabal): nenhum pode
 * ser recusado como "não faço / só voo". Cada um acolhe e conduz à
 * página interna. Fiscal barra recusa de qualquer um deles. */
export const MIA_AGENCY_PRODUCTS: MiaIntent[] = [
  "flight_search", "cruise", "hotel", "package", "universal", "train", "tour", "senior", "car",
  "transfer", "insurance", "disney",
];
export type MiaTripType = "one-way" | "round-trip";
export type MiaCabin = "economy" | "premium_economy" | "business" | "first";
export type MiaProviderState =
  | "ok" | "timeout" | "provider_error_500" | "rate_limited_429"
  | "empty_results" | "partial_results" | "stale_fare";

export interface MiaPlace { city: string; airport: string; }
export interface MiaBaggage { checked?: number; carryOnOnly?: boolean; none?: boolean; carryOn?: number; backpack?: boolean; }
export interface MiaLeg { origin: MiaPlace; destination: MiaPlace; date?: string; }

export interface MiaTripState {
  intent: MiaIntent;
  language: MiaLang;
  origin?: MiaPlace;
  destination?: MiaPlace;
  departDate?: string; // ISO yyyy-mm-dd
  returnDate?: string;
  tripType?: MiaTripType;
  adults?: number;
  children?: number;
  infants?: number;
  childAges?: number[];
  baggage?: MiaBaggage;
  /** Duração dita sem data exata: "10 dias lá" (não é data de volta). */
  stayDays?: number;
  /** Mês sem dia: "em janeiro" -> "2027-01" (janela, não data inventada). */
  travelMonth?: string;
  /** Região de cruzeiro/passeio dita sem cidade-aeroporto (Caribe...). */
  productRegion?: string;
  cabin?: MiaCabin;
  /** Cabine DITA pelo cliente (≠ padrão econômica): entra no cartão. */
  cabinStated?: boolean;
  /** Quartos de hotel ditos ("2 quartos"/"2 rooms"). */
  rooms?: number;
  budgetUsd?: number;
  flexibleDates?: boolean;
  /** Janela de flexibilidade dita ("flexível 3 dias", "±3 days"). */
  flexibleDays?: number;
  /** Companhia dita ("pela United") / recusada ("não quero Spirit"). */
  airline?: string;
  avoidAirline?: string;
  /** Cidade de escala dita ("escala em Atlanta"). */
  layoverCity?: string;
  /** Horário dito ("saindo depois das 18h", "chegando antes do meio-dia"). */
  departAfter?: string;
  arriveBefore?: string;
  /** Criança viajando sozinha: nunca inventar adulto acompanhante. */
  unaccompaniedMinor?: boolean;
  conditions: string[];
  /** Campos assumidos por padrão da agência (confirmados no resumo). */
  assumed: string[];
  corrections: string[];
  references: string[];
  /** Conflitos vivos que exigem clarificação (ex.: multiple_destinations). */
  conflicts?: string[];
  destinationOptions?: MiaPlace[];
  /** Multi-trecho: pernas em ordem; origin/destination = 1ª perna. */
  legs?: MiaLeg[];
  /** Fiscal: veredito da supervisão deste turno (log, não cliente). */
  fiscal?: string[];
  /** Sinais DESTE turno (limpos a cada turno; não persistem). */
  securityRefusal?: string;
  unauthorizedOp?: boolean;
  unauthorizedOpKind?: "cancel" | "issue" | "charge" | "refund" | "change";
  paymentInfoQuestion?: boolean;
  memoryRecall?: boolean;
}

export interface MiaExtraction {
  state: MiaTripState;
  /** Campos efetivamente ditos NESTA mensagem (update seletivo). */
  mentioned: string[];
  isCorrection: boolean;
}

export type MiaMissingField = "origin" | "destination" | "departDate" | "returnDate" | "passengers" | "tripType";
export interface MiaValidationError { code: string; field: string; }

export type MiaAction =
  | "search" | "ask_missing" | "clarify" | "internal_page" | "handoff" | "pass_through"
  | "search_hotels" | "refuse_and_redirect" | "refuse_unauthorized_and_escalate"
  | "answer_from_memory" | "answer_safely"
  | "disclose_and_offer_retry" | "disclose_and_offer_retry_later"
  | "disclose_no_results_offer_alternatives" | "present_partial_with_caveat"
  | "disclose_stale_and_recheck" | "present_provider_fare";

export interface MiaDecision {
  action: MiaAction;
  tool: "search_flights" | "search_hotels" | "ask_missing" | "open_internal_page" | "handoff_human" | null;
  missing: MiaMissingField[];
  errors: MiaValidationError[];
  searchLink: string | null;
  internalLink: string | null;
  question: string | null;
  reply: string | null;
  /** Tarifa do provedor efetivamente apresentada (null = nenhuma cotada). */
  fareQuotedUsd: number | null;
  state: MiaTripState;
}

export interface MiaTurnOpts {
  now?: Date;
  language?: MiaLang;
  /** Estado do provedor conhecido pelo SISTEMA (não é texto do usuário). */
  providerState?: MiaProviderState;
  /** Tarifa real devolvida pelo provedor; só ela pode ser apresentada. */
  providerFareUsd?: number;
  fareAgeHours?: number;
}

export function emptyMiaState(language: MiaLang = "pt"): MiaTripState {
  return { intent: "unknown", language, conditions: [], assumed: [], corrections: [], references: [] };
}

/* ------------------------------------------------------------------ */
/* Normalização / idioma                                               */
/* ------------------------------------------------------------------ */

export function miaNorm(text: string): string {
  return String(text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** "mala(s) despachada(s)" / "bag(s)" / "huésped(es)" -> forma plural simples. */
function depluralize(text: string): string {
  return text.replace(/\((e?s)\)/g, "$1");
}

export function miaDetectLang(text: string, fallback: MiaLang = "pt"): MiaLang {
  const t = ` ${miaNorm(text).replace(/[^a-z ]/g, " ")} `;
  const score = (re: RegExp) => (t.match(re) ?? []).length;
  // Meses COMPLETOS nos 3 idiomas (vigia 17/dez 18h: só dez–abr estavam
  // na lista; "Newark to Bergen June 10" e "Kathmandu October 3"
  // respondiam em português porque june/october não pontuavam).
  // Cabine/festa também são língua (vigia 22/dez/2026): "First class
  // to Lisbon", "Christmas in Orlando, how much?", "Primera clase a
  // Lisboa" e "Feriado de Natal…, somos 2" saíam no idioma errado
  // porque first/business/christmas/navidad/natal não pontuavam e
  // "somos" só contava como espanhol.
  const en = score(/\b(the|from|flight|flights|one way|round trip|adults?|children|child|infants?|january|february|march|april|may|june|july|august|september|october|november|december|i want|i need|want|need|looking|leaving|departing|cruise|can you|for me|look at|tour|train|package|returning|going|tickets?|economy|checked|budget|please|tomorrow|next|staying|nights?|guests?|hotel in|on|and|with|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|back|following|this|christmas|how much|first class|business class|business|first|premium economy|spend|spending|trip|travel|fly|flying)\b/g);
  const es = score(/\b(desde|hasta|vuelos?|boletos?|solo ida|ida y vuelta|ninos?|bebes?|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|quiero|necesito|salgo|saliendo|salida|regreso|vuelta|volver|vuelvo|volvemos|economica|presupuesto|maletas?|huespedes|hotel en|manana|proximo|noches|gracias|busco|cuanto|cuesta|agrega|esposa|crucero|puedes|para mi|tren|paquete|lunes|martes|miercoles|jueves|viernes|sabado|domingo|fin de semana|silla de ruedas|somos|parejas?|matrimonio|esposos|gemelos|novios|navidad|primera clase|clase ejecutiva|ejecutiva|viaje|viajar|pasar|conocer)\b/g);
  const pt = score(/\b(para|pra|pro|voos?|so ida|ida e volta|criancas?|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|quero|preciso|saio|saindo|saida|volta|retornando|passagem|passagens|economica|orcamento|malas?|hospedes|hotel em|amanha|proxima|noites|obrigado|procuro|quanto|custa|adiciona|esposa|ficando|pesquisar|cruzeiro|pra mim|pode ver|pacote|trem|passeio|segunda|terca|quarta|quinta|sexta|sabado|domingo|fim de semana|volto|cadeira de rodas|natal|feriado|festas?|primeira classe|classe executiva|executiva|viagem|viajar|passar|conhecer|somos)\b/g);
  if (en > pt && en > es) return "en";
  if (es > pt && es > en) return "es";
  if (pt > 0) return "pt";
  if (en > 0) return "en";
  if (es > 0) return "es";
  return fallback;
}

/* ------------------------------------------------------------------ */
/* "Natal": cidade (NAT) × festa — papel pela ESTRUTURA da frase,     */
/* nunca pela palavra solta (vigias 21–22/dez/2026). Um classificador */
/* só, usado pelo motor semântico, pelas datas e pelo fallback de     */
/* diálogo: três cópias divergentes foi o que deixou o defeito vivo.  */
/*  - city: contexto de lugar — "pra/para/pro/de/a Natal", "Natal,    */
/*    RN", "hotel em Natal", "conhecer Natal", "Natal em março"       */
/*    (mês ≠ dezembro), 2ª ocorrência em "passar o Natal em Natal".  */
/*  - holiday: a festa como data — "passar o Natal em Orlando",       */
/*    "no Natal", "viagem/festas/feriado de Natal", "Natal em        */
/*    Orlando" (tópico no início da frase).                           */
/*  - holiday_period: período em volta da festa, sem dia exato —      */
/*    "semana do Natal", "antes/depois do Natal": janela de dezembro, */
/*    nunca 25/dez inventado como dia de ida.                         */
/*  - holiday_modifier: "presente/promoção de Natal" qualifica outra  */
/*    coisa; não é lugar nem data de viagem.                          */
/* Entrada: texto normalizado por miaNorm (índices alinhados).        */
/* ------------------------------------------------------------------ */
export type MiaNatalRole = "city" | "holiday" | "holiday_period" | "holiday_modifier";

const NON_DEC_MONTH_RE = /\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|january|february|march|april|may|june|july|august|september|october|november|enero|febrero|marzo|mayo|junio|julio|septiembre|setiembre|octubre|noviembre)\b/;

export function miaNatalRole(norm: string, index: number): MiaNatalRole {
  const before = norm.slice(Math.max(0, index - 56), index);
  const after = norm.slice(index + "natal".length, index + "natal".length + 56);
  // Qualificador explícito de cidade vence tudo: "Natal, RN", "Natal (NAT)".
  if (/^\s*[,(\-–—]?\s*(rn|rio grande do norte|nat)\b/.test(after)) return "city";
  const monthAfter = NON_DEC_MONTH_RE.test(after.slice(0, 40));
  // Nome governante + "de Natal": o papel é do nome, não da preposição
  // ("viagem de Natal" não é origem NAT; "presente de Natal" não é data).
  if (/\b(presentes?|promocoes|promocao|especial|clima|magia|arvore|ceia|jantar|almoco|papai|cartao|mensagem|decoracao|luzes|feira|mercado|shopping)\s+(de|do|da)\s+$/.test(before))
    return "holiday_modifier";
  if (/\b(semana|periodo|epoca|tempo|ferias|recesso|pacote|antes|depois|despues|durante)\s+(de|do|da|del|o)?\s*$/.test(before)
      || /\b(antes|depois)\s+$/.test(before))
    return "holiday_period";
  if (/\b(viagem|viaje|festas?|fiestas?|feriado|dia|noite|vespera|noche)\s+(de|do|da|del)\s+$/.test(before))
    return "holiday";
  // Verbo da festa governando: "passar/celebrar (o) Natal".
  if (/\b(passar|passando|celebrar|celebrando|comemorar|comemorando|festejar|festejando)\s+(o\s+|a\s+)?$/.test(before))
    return "holiday";
  // Verbo de lugar governando: "conhecer/visitar/morar (em/a) Natal".
  if (/\b(conhecer|visitar|morar|trabalhar|estudar|conocer|vivir|trabajar)\s+(a\s+|em\s+|en\s+)?$/.test(before))
    return "city";
  if (/\b(destino|destination|origem|origen|origin)\s*:?\s*$/.test(before)) return "city";
  // "no/na Natal" = em+artigo, tempo da festa; "em/en/in Natal" = lugar.
  if (/\b(no|na)\s+$/.test(before)) return "holiday";
  if (/\b(em|en|in)\s+$/.test(before)) return "city";
  // Artigo da festa: "para o Natal", "ao Natal", "o Natal" — salvo mês
  // ≠ dezembro colado, que só faz sentido pra cidade ("para o Natal
  // em janeiro").
  if (/\b(para o|pra o|ao|o|a)\s+$/.test(before)) return monthAfter ? "city" : "holiday";
  // Preposição de rota colada, sem artigo: "pra/para/pro/de/a Natal".
  if (/\b(de|para|pra|pro|a|hacia|desde|from|to)\s+$/.test(before)) return "city";
  // Tópico no início: "Natal em Orlando" é a festa; "Natal em março"
  // é a cidade no mês dito.
  if (before.trim() === "" && /^\s*(em|en|in)\s+[a-z]/.test(after))
    return monthAfter ? "city" : "holiday";
  // Nome solto (resposta "Natal", "quero Orlando e Natal"): cidade.
  return "city";
}

/** Christmas/Navidad nunca são cidade; só o modificador/período muda
 *  se aquilo é data exata de ida. */
export function miaHolidayWordRole(norm: string, index: number): "holiday" | "holiday_period" | "holiday_modifier" {
  const before = norm.slice(Math.max(0, index - 56), index);
  if (/\b(presente|regalo|gift|present|promocao|promocion|sale|especial|special|arvore|arbol|tree|ceia|cena|dinner|cartao|tarjeta|card|decoracao|decoracion|decoration)\s+(de|del|of)?\s*$/.test(before)
      || /\b(christmas|navidad)\s+(gift|present|sale|tree|card|dinner|party)\b/.test(norm.slice(index, index + 32)))
    return "holiday_modifier";
  if (/\b(semana|week|periodo|epoca|antes|depois|before|after|despues|durante|during|around|perto|cerca|ferias|vacaciones|holidays?)\s+(de|do|da|del|of|the)?\s*$/.test(before))
    return "holiday_period";
  return "holiday";
}

/* ------------------------------------------------------------------ */
/* Cidades / aeroportos                                                */
/* Cidade multi-aeroporto SEM aeroporto nomeado -> código metro.       */
/* Aeroporto nomeado ou código explícito -> aeroporto específico.      */
/* ------------------------------------------------------------------ */

interface PlaceDef { keys: string[]; city: string; airport: string; group?: string; named?: boolean; }
const PLACES: PlaceDef[] = [
  // Metro (bare city) + aeroportos nomeados do mesmo grupo
  { keys: ["nova york", "nova iorque", "new york", "nueva york", "nyc"], city: "Nova York", airport: "NYC", group: "nyc" },
  { keys: ["laguardia", "la guardia"], city: "Nova York", airport: "LGA", group: "nyc", named: true },
  { keys: ["sao paulo", "sampa"], city: "São Paulo", airport: "SAO", group: "sao" },
  { keys: ["guarulhos"], city: "São Paulo", airport: "GRU", group: "sao", named: true },
  { keys: ["congonhas"], city: "São Paulo", airport: "CGH", group: "sao", named: true },
  { keys: ["viracopos", "campinas"], city: "Campinas", airport: "VCP", group: "sao", named: true },
  { keys: ["rio de janeiro", "rio"], city: "Rio de Janeiro", airport: "RIO", group: "rio" },
  { keys: ["galeao", "tom jobim"], city: "Rio de Janeiro", airport: "GIG", group: "rio", named: true },
  { keys: ["santos dumont"], city: "Rio de Janeiro", airport: "SDU", group: "rio", named: true },
  { keys: ["washington"], city: "Washington", airport: "WAS", group: "was" },
  { keys: ["dulles"], city: "Washington", airport: "IAD", group: "was", named: true },
  { keys: ["reagan national", "reagan"], city: "Washington", airport: "DCA", group: "was", named: true },
  { keys: ["londres", "london", "londra"], city: "Londres", airport: "LON", group: "lon" },
  { keys: ["heathrow"], city: "Londres", airport: "LHR", group: "lon", named: true },
  { keys: ["gatwick"], city: "Londres", airport: "LGW", group: "lon", named: true },
  { keys: ["stansted"], city: "Londres", airport: "STN", group: "lon", named: true },
  { keys: ["paris"], city: "Paris", airport: "PAR", group: "par" },
  { keys: ["charles de gaulle", "de gaulle"], city: "Paris", airport: "CDG", group: "par", named: true },
  { keys: ["orly"], city: "Paris", airport: "ORY", group: "par", named: true },
  { keys: ["belo horizonte"], city: "Belo Horizonte", airport: "CNF", group: "bhz" },
  { keys: ["confins"], city: "Belo Horizonte", airport: "CNF", group: "bhz", named: true },
  { keys: ["chicago"], city: "Chicago", airport: "ORD", group: "chi" },
  { keys: ["o'hare", "ohare", "o hare"], city: "Chicago", airport: "ORD", group: "chi", named: true },
  { keys: ["midway"], city: "Chicago", airport: "MDW", group: "chi", named: true },
  // EUA / Canadá
  { keys: ["newark"], city: "Newark", airport: "EWR" },
  { keys: ["boston"], city: "Boston", airport: "BOS" },
  { keys: ["miami"], city: "Miami", airport: "MIA" },
  { keys: ["orlando"], city: "Orlando", airport: "MCO" },
  { keys: ["fort lauderdale"], city: "Fort Lauderdale", airport: "FLL" },
  { keys: ["tampa"], city: "Tampa", airport: "TPA" },
  { keys: ["jacksonville"], city: "Jacksonville", airport: "JAX" },
  { keys: ["atlanta"], city: "Atlanta", airport: "ATL" },
  { keys: ["charlotte"], city: "Charlotte", airport: "CLT" },
  { keys: ["raleigh"], city: "Raleigh", airport: "RDU" },
  { keys: ["filadelfia", "philadelphia"], city: "Filadélfia", airport: "PHL" },
  { keys: ["baltimore"], city: "Baltimore", airport: "BWI" },
  { keys: ["pittsburgh"], city: "Pittsburgh", airport: "PIT" },
  { keys: ["cleveland"], city: "Cleveland", airport: "CLE" },
  { keys: ["cincinnati"], city: "Cincinnati", airport: "CVG" },
  { keys: ["columbus"], city: "Columbus", airport: "CMH" },
  { keys: ["detroit"], city: "Detroit", airport: "DTW" },
  { keys: ["minneapolis"], city: "Minneapolis", airport: "MSP" },
  { keys: ["milwaukee"], city: "Milwaukee", airport: "MKE" },
  { keys: ["indianapolis"], city: "Indianapolis", airport: "IND" },
  { keys: ["nashville"], city: "Nashville", airport: "BNA" },
  { keys: ["memphis"], city: "Memphis", airport: "MEM" },
  { keys: ["new orleans", "nova orleans", "nueva orleans"], city: "New Orleans", airport: "MSY" },
  { keys: ["houston"], city: "Houston", airport: "IAH" },
  { keys: ["dallas"], city: "Dallas", airport: "DFW" },
  { keys: ["austin"], city: "Austin", airport: "AUS" },
  { keys: ["san antonio"], city: "San Antonio", airport: "SAT" },
  { keys: ["denver"], city: "Denver", airport: "DEN" },
  { keys: ["phoenix"], city: "Phoenix", airport: "PHX" },
  { keys: ["las vegas"], city: "Las Vegas", airport: "LAS" },
  { keys: ["los angeles", "los ángeles"], city: "Los Angeles", airport: "LAX" },
  { keys: ["san francisco", "sao francisco", "san francisco california"], city: "San Francisco", airport: "SFO" },
  { keys: ["san diego"], city: "San Diego", airport: "SAN" },
  { keys: ["seattle"], city: "Seattle", airport: "SEA" },
  { keys: ["portland"], city: "Portland", airport: "PDX" },
  { keys: ["salt lake city", "salt lake"], city: "Salt Lake City", airport: "SLC" },
  { keys: ["kansas city"], city: "Kansas City", airport: "MCI" },
  { keys: ["st louis", "saint louis", "st. louis"], city: "St. Louis", airport: "STL" },
  { keys: ["providence"], city: "Providence", airport: "PVD" },
  { keys: ["hartford"], city: "Hartford", airport: "BDL" },
  { keys: ["toronto"], city: "Toronto", airport: "YYZ" },
  { keys: ["montreal"], city: "Montreal", airport: "YUL" },
  { keys: ["vancouver"], city: "Vancouver", airport: "YVR" },
  { keys: ["calgary"], city: "Calgary", airport: "YYC" },
  // México / Caribe / América Central
  { keys: ["cidade do mexico", "mexico city", "ciudad de mexico", "ciudad de méxico"], city: "Cidade do México", airport: "MEX" },
  { keys: ["cancun"], city: "Cancún", airport: "CUN" },
  { keys: ["guadalajara"], city: "Guadalajara", airport: "GDL" },
  { keys: ["monterrey"], city: "Monterrey", airport: "MTY" },
  { keys: ["punta cana"], city: "Punta Cana", airport: "PUJ" },
  { keys: ["santo domingo"], city: "Santo Domingo", airport: "SDQ" },
  { keys: ["san juan", "sao joao de porto rico"], city: "San Juan", airport: "SJU" },
  { keys: ["havana", "la habana", "habana"], city: "Havana", airport: "HAV" },
  { keys: ["nassau"], city: "Nassau", airport: "NAS" },
  { keys: ["aruba"], city: "Aruba", airport: "AUA" },
  { keys: ["curacao", "curazao", "curaçao"], city: "Curaçao", airport: "CUR" },
  { keys: ["panama city", "cidade do panama", "ciudad de panama", "panama"], city: "Cidade do Panamá", airport: "PTY" },
  { keys: ["san jose de costa rica", "san jose costa rica", "sao jose da costa rica", "san jose"], city: "San José (Costa Rica)", airport: "SJO" },
  { keys: ["guatemala city", "cidade da guatemala", "ciudad de guatemala", "guatemala"], city: "Cidade da Guatemala", airport: "GUA" },
  { keys: ["san salvador"], city: "San Salvador", airport: "SAL" },
  { keys: ["tegucigalpa"], city: "Tegucigalpa", airport: "TGU" },
  { keys: ["managua"], city: "Manágua", airport: "MGA" },
  // América do Sul
  { keys: ["bogota"], city: "Bogotá", airport: "BOG" },
  { keys: ["medellin"], city: "Medellín", airport: "MDE" },
  { keys: ["cartagena"], city: "Cartagena", airport: "CTG" },
  { keys: ["cali"], city: "Cali", airport: "CLO" },
  { keys: ["quito"], city: "Quito", airport: "UIO" },
  { keys: ["guayaquil"], city: "Guayaquil", airport: "GYE" },
  { keys: ["lima"], city: "Lima", airport: "LIM" },
  { keys: ["cusco", "cuzco"], city: "Cusco", airport: "CUZ" },
  { keys: ["santiago do chile", "santiago de chile", "santiago chile", "santiago"], city: "Santiago", airport: "SCL" },
  { keys: ["buenos aires"], city: "Buenos Aires", airport: "EZE" },
  { keys: ["ezeiza"], city: "Buenos Aires", airport: "EZE", named: true },
  { keys: ["cordoba"], city: "Córdoba", airport: "COR" },
  { keys: ["rosario"], city: "Rosário", airport: "ROS" },
  { keys: ["mendoza"], city: "Mendoza", airport: "MDZ" },
  { keys: ["montevideo", "montevideu"], city: "Montevidéu", airport: "MVD" },
  { keys: ["assuncao", "asuncion"], city: "Assunção", airport: "ASU" },
  { keys: ["la paz"], city: "La Paz", airport: "LPB" },
  { keys: ["santa cruz de la sierra", "santa cruz bolivia", "santa cruz"], city: "Santa Cruz de la Sierra", airport: "VVI" },
  { keys: ["caracas"], city: "Caracas", airport: "CCS" },
  // Brasil
  { keys: ["vitoria"], city: "Vitória", airport: "VIX" },
  { keys: ["brasilia"], city: "Brasília", airport: "BSB" },
  { keys: ["salvador"], city: "Salvador", airport: "SSA" },
  { keys: ["fortaleza"], city: "Fortaleza", airport: "FOR" },
  { keys: ["recife"], city: "Recife", airport: "REC" },
  { keys: ["curitiba"], city: "Curitiba", airport: "CWB" },
  { keys: ["porto alegre"], city: "Porto Alegre", airport: "POA" },
  { keys: ["salgado filho"], city: "Porto Alegre", airport: "POA", named: true },
  { keys: ["manaus"], city: "Manaus", airport: "MAO" },
  { keys: ["belem"], city: "Belém", airport: "BEL" },
  { keys: ["goiania"], city: "Goiânia", airport: "GYN" },
  { keys: ["florianopolis", "floripa"], city: "Florianópolis", airport: "FLN" },
  { keys: ["natal"], city: "Natal", airport: "NAT" },
  { keys: ["maceio"], city: "Maceió", airport: "MCZ" },
  { keys: ["joao pessoa"], city: "João Pessoa", airport: "JPA" },
  { keys: ["aracaju"], city: "Aracaju", airport: "AJU" },
  { keys: ["teresina"], city: "Teresina", airport: "THE" },
  { keys: ["sao luis"], city: "São Luís", airport: "SLZ" },
  { keys: ["cuiaba"], city: "Cuiabá", airport: "CGB" },
  { keys: ["campo grande"], city: "Campo Grande", airport: "CGR" },
  { keys: ["foz do iguacu", "foz"], city: "Foz do Iguaçu", airport: "IGU" },
  { keys: ["porto velho"], city: "Porto Velho", airport: "PVH" },
  { keys: ["rio branco"], city: "Rio Branco", airport: "RBR" },
  { keys: ["boa vista"], city: "Boa Vista", airport: "BVB" },
  { keys: ["macapa"], city: "Macapá", airport: "MCP" },
  { keys: ["palmas"], city: "Palmas", airport: "PMW" },
  { keys: ["ribeirao preto"], city: "Ribeirão Preto", airport: "RAO" },
  { keys: ["londrina"], city: "Londrina", airport: "LDB" },
  { keys: ["maringa"], city: "Maringá", airport: "MGF" },
  { keys: ["joinville"], city: "Joinville", airport: "JOI" },
  { keys: ["navegantes"], city: "Navegantes", airport: "NVT" },
  { keys: ["porto seguro"], city: "Porto Seguro", airport: "BPS" },
  { keys: ["ilheus"], city: "Ilhéus", airport: "IOS" },
  { keys: ["fernando de noronha", "noronha"], city: "Fernando de Noronha", airport: "FEN" },
  { keys: ["cochabamba"], city: "Cochabamba", airport: "CBB" },
  { keys: ["arequipa"], city: "Arequipa", airport: "AQP" },
  { keys: ["trujillo"], city: "Trujillo", airport: "TRU" },
  { keys: ["iquitos"], city: "Iquitos", airport: "IQT" },
  { keys: ["barranquilla"], city: "Barranquilla", airport: "BAQ" },
  { keys: ["pereira"], city: "Pereira", airport: "PEI" },
  { keys: ["bucaramanga"], city: "Bucaramanga", airport: "BGA" },
  { keys: ["santa marta"], city: "Santa Marta", airport: "SMR" },
  { keys: ["san andres"], city: "San Andrés", airport: "ADZ" },
  { keys: ["punta del este"], city: "Punta del Este", airport: "PDP" },
  { keys: ["ushuaia"], city: "Ushuaia", airport: "USH" },
  { keys: ["bariloche"], city: "Bariloche", airport: "BRC" },
  { keys: ["salta"], city: "Salta", airport: "SLA" },
  { keys: ["tucuman"], city: "Tucumán", airport: "TUC" },
  { keys: ["puerto montt"], city: "Puerto Montt", airport: "PMC" },
  { keys: ["antofagasta"], city: "Antofagasta", airport: "ANF" },
  { keys: ["concepcion"], city: "Concepción", airport: "CCP" },
  { keys: ["temuco"], city: "Temuco", airport: "ZCO" },
  { keys: ["la serena"], city: "La Serena", airport: "LSC" },
  { keys: ["iquique"], city: "Iquique", airport: "IQQ" },
  { keys: ["cuenca"], city: "Cuenca", airport: "CUE" },
  { keys: ["port-au-prince"], city: "Port-au-Prince", airport: "PAP" },
  { keys: ["kingston"], city: "Kingston", airport: "KIN" },
  { keys: ["montego bay"], city: "Montego Bay", airport: "MBJ" },
  { keys: ["bridgetown"], city: "Bridgetown", airport: "BGI" },
  { keys: ["port of spain"], city: "Port of Spain", airport: "POS" },
  { keys: ["san jose del cabo"], city: "San José del Cabo", airport: "SJD" },
  { keys: ["los cabos"], city: "Los Cabos", airport: "SJD" },
  { keys: ["puerto vallarta"], city: "Puerto Vallarta", airport: "PVR" },
  { keys: ["merida"], city: "Mérida", airport: "MID" },
  { keys: ["oaxaca"], city: "Oaxaca", airport: "OAX" },
  { keys: ["tijuana"], city: "Tijuana", airport: "TIJ" },
  { keys: ["tulum"], city: "Tulum", airport: "TQO" },
  { keys: ["cozumel"], city: "Cozumel", airport: "CZM" },
  { keys: ["belize city"], city: "Belize City", airport: "BZE" },
  { keys: ["roatan"], city: "Roatán", airport: "RTB" },
  { keys: ["san pedro sula"], city: "San Pedro Sula", airport: "SAP" },
  { keys: ["queretaro"], city: "Querétaro", airport: "QRO" },
  { keys: ["chihuahua"], city: "Chihuahua", airport: "CUU" },
  { keys: ["mazatlan"], city: "Mazatlán", airport: "MZT" },
  { keys: ["acapulco"], city: "Acapulco", airport: "ACA" },
  { keys: ["veracruz"], city: "Veracruz", airport: "VER" },
  { keys: ["uberlandia"], city: "Uberlândia", airport: "UDI" },
  { keys: ["uberaba"], city: "Uberaba", airport: "UBA" },
  { keys: ["montes claros"], city: "Montes Claros", airport: "MOC" },
  { keys: ["juiz de fora"], city: "Juiz de Fora", airport: "IZA" },
  { keys: ["vitoria da conquista"], city: "Vitória da Conquista", airport: "VDC" },
  { keys: ["petrolina"], city: "Petrolina", airport: "PNZ" },
  { keys: ["juazeiro do norte"], city: "Juazeiro do Norte", airport: "JDO" },
  { keys: ["campina grande"], city: "Campina Grande", airport: "CPV" },
  { keys: ["imperatriz"], city: "Imperatriz", airport: "IMP" },
  { keys: ["maraba"], city: "Marabá", airport: "MAB" },
  { keys: ["santarem"], city: "Santarém", airport: "STM" },
  { keys: ["sinop"], city: "Sinop", airport: "OPS" },
  { keys: ["dourados"], city: "Dourados", airport: "DOU" },
  { keys: ["cascavel"], city: "Cascavel", airport: "CAC" },
  { keys: ["chapeco"], city: "Chapecó", airport: "XAP" },
  { keys: ["caxias do sul"], city: "Caxias do Sul", airport: "CXJ" },
  { keys: ["passo fundo"], city: "Passo Fundo", airport: "PFB" },
  { keys: ["pelotas"], city: "Pelotas", airport: "PET" },
  { keys: ["criciuma"], city: "Criciúma", airport: "CCM" },
  { keys: ["sao jose dos campos"], city: "São José dos Campos", airport: "SJK" },
  { keys: ["bauru"], city: "Bauru", airport: "JTC" },
  { keys: ["anchorage"], city: "Anchorage", airport: "ANC" },
  { keys: ["honolulu"], city: "Honolulu", airport: "HNL" },
  { keys: ["maui"], city: "Maui", airport: "OGG" },
  { keys: ["albuquerque"], city: "Albuquerque", airport: "ABQ" },
  { keys: ["tucson"], city: "Tucson", airport: "TUS" },
  { keys: ["el paso"], city: "El Paso", airport: "ELP" },
  { keys: ["oklahoma city"], city: "Oklahoma City", airport: "OKC" },
  { keys: ["tulsa"], city: "Tulsa", airport: "TUL" },
  { keys: ["wichita"], city: "Wichita", airport: "ICT" },
  { keys: ["omaha"], city: "Omaha", airport: "OMA" },
  { keys: ["des moines"], city: "Des Moines", airport: "DSM" },
  { keys: ["little rock"], city: "Little Rock", airport: "LIT" },
  { keys: ["birmingham"], city: "Birmingham", airport: "BHM" },
  { keys: ["louisville"], city: "Louisville", airport: "SDF" },
  { keys: ["knoxville"], city: "Knoxville", airport: "TYS" },
  { keys: ["charleston"], city: "Charleston", airport: "CHS" },
  { keys: ["savannah"], city: "Savannah", airport: "SAV" },
  { keys: ["norfolk"], city: "Norfolk", airport: "ORF" },
  { keys: ["richmond"], city: "Richmond", airport: "RIC" },
  { keys: ["buffalo"], city: "Buffalo", airport: "BUF" },
  { keys: ["rochester"], city: "Rochester", airport: "ROC" },
  { keys: ["syracuse"], city: "Syracuse", airport: "SYR" },
  { keys: ["albany"], city: "Albany", airport: "ALB" },
  { keys: ["burlington"], city: "Burlington", airport: "BTV" },
  { keys: ["boise"], city: "Boise", airport: "BOI" },
  { keys: ["spokane"], city: "Spokane", airport: "GEG" },
  { keys: ["eugene"], city: "Eugene", airport: "EUG" },
  { keys: ["reno"], city: "Reno", airport: "RNO" },
  { keys: ["fresno"], city: "Fresno", airport: "FAT" },
  { keys: ["palm springs"], city: "Palm Springs", airport: "PSP" },
  { keys: ["long beach"], city: "Long Beach", airport: "LGB" },
  { keys: ["burbank"], city: "Burbank", airport: "BUR" },
  { keys: ["oakland"], city: "Oakland", airport: "OAK" },
  { keys: ["sacramento"], city: "Sacramento", airport: "SMF" },
  { keys: ["san jose california"], city: "San Jose (Califórnia)", airport: "SJC" },
  { keys: ["alicante"], city: "Alicante", airport: "ALC" },
  { keys: ["malaga"], city: "Málaga", airport: "AGP" },
  { keys: ["sevilha"], city: "Sevilha", airport: "SVQ" },
  { keys: ["sevilla"], city: "Sevilha", airport: "SVQ" },
  { keys: ["bilbao"], city: "Bilbao", airport: "BIO" },
  { keys: ["palma de mallorca"], city: "Palma de Mallorca", airport: "PMI" },
  { keys: ["ibiza"], city: "Ibiza", airport: "IBZ" },
  { keys: ["tenerife"], city: "Tenerife", airport: "TFS" },
  { keys: ["gran canaria"], city: "Gran Canaria", airport: "LPA" },
  { keys: ["lyon"], city: "Lyon", airport: "LYS" },
  { keys: ["nice"], city: "Nice", airport: "NCE" },
  { keys: ["niza"], city: "Nice", airport: "NCE" },
  { keys: ["marseille"], city: "Marselha", airport: "MRS" },
  { keys: ["marselha"], city: "Marselha", airport: "MRS" },
  { keys: ["toulouse"], city: "Toulouse", airport: "TLS" },
  { keys: ["bordeaux"], city: "Bordeaux", airport: "BOD" },
  { keys: ["nantes"], city: "Nantes", airport: "NTE" },
  { keys: ["luxembourg"], city: "Luxemburgo", airport: "LUX" },
  { keys: ["luxemburgo"], city: "Luxemburgo", airport: "LUX" },
  { keys: ["hamburg"], city: "Hamburgo", airport: "HAM" },
  { keys: ["hamburgo"], city: "Hamburgo", airport: "HAM" },
  { keys: ["cologne"], city: "Colônia", airport: "CGN" },
  { keys: ["colonia"], city: "Colônia", airport: "CGN" },
  { keys: ["dusseldorf"], city: "Düsseldorf", airport: "DUS" },
  { keys: ["stuttgart"], city: "Stuttgart", airport: "STR" },
  { keys: ["hanover"], city: "Hanôver", airport: "HAJ" },
  { keys: ["salzburg"], city: "Salzburgo", airport: "SZG" },
  { keys: ["innsbruck"], city: "Innsbruck", airport: "INN" },
  { keys: ["basel"], city: "Basileia", airport: "BSL" },
  { keys: ["turin"], city: "Turim", airport: "TRN" },
  { keys: ["turim"], city: "Turim", airport: "TRN" },
  { keys: ["bologna"], city: "Bolonha", airport: "BLQ" },
  { keys: ["bolonha"], city: "Bolonha", airport: "BLQ" },
  { keys: ["florence"], city: "Florença", airport: "FLR" },
  { keys: ["florenca"], city: "Florença", airport: "FLR" },
  { keys: ["pisa"], city: "Pisa", airport: "PSA" },
  { keys: ["naples"], city: "Nápoles", airport: "NAP" },
  { keys: ["napoles"], city: "Nápoles", airport: "NAP" },
  { keys: ["palermo"], city: "Palermo", airport: "PMO" },
  { keys: ["catania"], city: "Catânia", airport: "CTA" },
  { keys: ["verona"], city: "Verona", airport: "VRN" },
  { keys: ["zagreb"], city: "Zagreb", airport: "ZAG" },
  { keys: ["split"], city: "Split", airport: "SPU" },
  { keys: ["dubrovnik"], city: "Dubrovnik", airport: "DBV" },
  { keys: ["budapest"], city: "Budapeste", airport: "BUD" },
  { keys: ["budapeste"], city: "Budapeste", airport: "BUD" },
  { keys: ["bucharest"], city: "Bucareste", airport: "OTP" },
  { keys: ["bucareste"], city: "Bucareste", airport: "OTP" },
  { keys: ["sofia"], city: "Sófia", airport: "SOF" },
  { keys: ["belgrade"], city: "Belgrado", airport: "BEG" },
  { keys: ["belgrado"], city: "Belgrado", airport: "BEG" },
  { keys: ["thessaloniki"], city: "Tessalônica", airport: "SKG" },
  { keys: ["santorini"], city: "Santorini", airport: "JTR" },
  { keys: ["mykonos"], city: "Mykonos", airport: "JMK" },
  { keys: ["larnaca"], city: "Larnaca", airport: "LCA" },
  { keys: ["malta"], city: "Malta", airport: "MLA" },
  { keys: ["reykjavik"], city: "Reykjavik", airport: "KEF" },
  { keys: ["oslo"], city: "Oslo", airport: "OSL" },
  { keys: ["bergen"], city: "Bergen", airport: "BGO" },
  { keys: ["stockholm"], city: "Estocolmo", airport: "ARN" },
  { keys: ["estocolmo"], city: "Estocolmo", airport: "ARN" },
  { keys: ["gothenburg"], city: "Gotemburgo", airport: "GOT" },
  { keys: ["copenhagen"], city: "Copenhague", airport: "CPH" },
  { keys: ["copenhague"], city: "Copenhague", airport: "CPH" },
  { keys: ["helsinki"], city: "Helsinque", airport: "HEL" },
  { keys: ["helsinque"], city: "Helsinque", airport: "HEL" },
  { keys: ["tallinn"], city: "Tallinn", airport: "TLL" },
  { keys: ["riga"], city: "Riga", airport: "RIX" },
  { keys: ["vilnius"], city: "Vilnius", airport: "VNO" },
  { keys: ["warsaw"], city: "Varsóvia", airport: "WAW" },
  { keys: ["varsovia"], city: "Varsóvia", airport: "WAW" },
  { keys: ["krakow"], city: "Cracóvia", airport: "KRK" },
  { keys: ["cracovia"], city: "Cracóvia", airport: "KRK" },
  { keys: ["gdansk"], city: "Gdansk", airport: "GDN" },
  { keys: ["poznan"], city: "Poznań", airport: "POZ" },
  // Europa / Oriente Médio
  { keys: ["lisboa", "lisbon"], city: "Lisboa", airport: "LIS" },
  { keys: ["porto"], city: "Porto", airport: "OPO" },
  { keys: ["faro"], city: "Faro", airport: "FAO" },
  { keys: ["funchal", "madeira"], city: "Funchal", airport: "FNC" },
  { keys: ["madri", "madrid"], city: "Madri", airport: "MAD" },
  { keys: ["barcelona"], city: "Barcelona", airport: "BCN" },
  { keys: ["valencia"], city: "Valência", airport: "VLC" },
  { keys: ["roma", "rome"], city: "Roma", airport: "FCO" },
  { keys: ["milao", "milan", "milano"], city: "Milão", airport: "MXP" },
  { keys: ["veneza", "venice", "venecia"], city: "Veneza", airport: "VCE" },
  { keys: ["frankfurt"], city: "Frankfurt", airport: "FRA" },
  { keys: ["munique", "munich", "munchen"], city: "Munique", airport: "MUC" },
  { keys: ["berlim", "berlin"], city: "Berlim", airport: "BER" },
  { keys: ["amsterda", "amsterdam"], city: "Amsterdã", airport: "AMS" },
  { keys: ["bruxelas", "brussels", "bruselas"], city: "Bruxelas", airport: "BRU" },
  { keys: ["zurique", "zurich"], city: "Zurique", airport: "ZRH" },
  { keys: ["genebra", "geneva", "ginebra"], city: "Genebra", airport: "GVA" },
  { keys: ["dublin"], city: "Dublin", airport: "DUB" },
  { keys: ["viena", "vienna"], city: "Viena", airport: "VIE" },
  { keys: ["praga", "prague"], city: "Praga", airport: "PRG" },
  { keys: ["atenas", "athens"], city: "Atenas", airport: "ATH" },
  { keys: ["istambul", "istanbul", "estambul"], city: "Istambul", airport: "IST" },
  { keys: ["jerusalem"], city: "Jerusalém", airport: "TLV" },
  { keys: ["tel aviv"], city: "Tel Aviv", airport: "TLV" },
  { keys: ["dubai"], city: "Dubai", airport: "DXB" },
  { keys: ["doha"], city: "Doha", airport: "DOH" },
  // Ásia / Oriente Médio ampliado (vigia 17/dez 16:03: Tóquio não era
  // reconhecido — agência é mundo todo, não só Américas/Europa)
  { keys: ["toquio", "tokyo", "tokio"], city: "Tóquio", airport: "HND" },
  { keys: ["haneda"], city: "Tóquio", airport: "HND", named: true },
  { keys: ["narita"], city: "Tóquio", airport: "NRT", named: true },
  { keys: ["osaka"], city: "Osaka", airport: "KIX" },
  { keys: ["quioto", "kyoto", "kioto"], city: "Quioto", airport: "KIX" },
  { keys: ["nagoya", "nagoia"], city: "Nagoya", airport: "NGO" },
  { keys: ["fukuoka"], city: "Fukuoka", airport: "FUK" },
  { keys: ["sapporo"], city: "Sapporo", airport: "CTS" },
  { keys: ["okinawa"], city: "Okinawa", airport: "OKA" },
  { keys: ["seul", "seoul", "seul coreia"], city: "Seul", airport: "ICN" },
  { keys: ["incheon"], city: "Seul", airport: "ICN", named: true },
  { keys: ["busan", "pusan"], city: "Busan", airport: "PUS" },
  { keys: ["pequim", "beijing", "pekin"], city: "Pequim", airport: "PEK" },
  { keys: ["xangai", "shanghai", "shangai"], city: "Xangai", airport: "PVG" },
  { keys: ["hong kong", "hongkong"], city: "Hong Kong", airport: "HKG" },
  { keys: ["taipei", "taipé"], city: "Taipei", airport: "TPE" },
  { keys: ["bangcoc", "bangkok", "banguecoque"], city: "Bangcoc", airport: "BKK" },
  { keys: ["phuket"], city: "Phuket", airport: "HKT" },
  { keys: ["chiang mai"], city: "Chiang Mai", airport: "CNX" },
  { keys: ["singapura", "singapore", "singapur"], city: "Singapura", airport: "SIN" },
  { keys: ["kuala lumpur"], city: "Kuala Lumpur", airport: "KUL" },
  { keys: ["jacarta", "jakarta", "yakarta"], city: "Jacarta", airport: "CGK" },
  { keys: ["bali", "denpasar"], city: "Bali", airport: "DPS" },
  { keys: ["manila"], city: "Manila", airport: "MNL" },
  { keys: ["hanoi", "hanói"], city: "Hanói", airport: "HAN" },
  { keys: ["ho chi minh", "saigon", "saigao"], city: "Ho Chi Minh", airport: "SGN" },
  { keys: ["da nang", "danang"], city: "Da Nang", airport: "DAD" },
  { keys: ["phnom penh", "nom pen"], city: "Phnom Penh", airport: "PNH" },
  { keys: ["siem reap"], city: "Siem Reap", airport: "SAI" },
  { keys: ["yangon", "rangum"], city: "Yangon", airport: "RGN" },
  { keys: ["nova deli", "new delhi", "nueva delhi", "deli india", "delhi"], city: "Nova Délhi", airport: "DEL" },
  { keys: ["mumbai", "bombaim", "bombay"], city: "Mumbai", airport: "BOM" },
  { keys: ["bangalore", "bengaluru"], city: "Bangalore", airport: "BLR" },
  { keys: ["chennai", "madras"], city: "Chennai", airport: "MAA" },
  { keys: ["hyderabad", "hidrabade"], city: "Hyderabad", airport: "HYD" },
  { keys: ["kolkata", "calcuta", "calcutta"], city: "Calcutá", airport: "CCU" },
  { keys: ["catmandu", "kathmandu", "katmandu"], city: "Catmandu", airport: "KTM" },
  { keys: ["colombo"], city: "Colombo", airport: "CMB" },
  { keys: ["maldivas", "maldives"], city: "Maldivas", airport: "MLE" },
  { keys: ["dhaka", "daca"], city: "Dhaka", airport: "DAC" },
  { keys: ["karachi", "carachi"], city: "Karachi", airport: "KHI" },
  { keys: ["lahore", "laore"], city: "Lahore", airport: "LHE" },
  { keys: ["islamabad", "islamabade"], city: "Islamabad", airport: "ISB" },
  { keys: ["almaty", "alma ata"], city: "Almaty", airport: "ALA" },
  { keys: ["tashkent", "tasquente"], city: "Tashkent", airport: "TAS" },
  { keys: ["tbilisi", "tiflis"], city: "Tbilisi", airport: "TBS" },
  { keys: ["yerevan", "erevan", "iervan"], city: "Yerevan", airport: "EVN" },
  { keys: ["baku", "bacu"], city: "Baku", airport: "GYD" },
  { keys: ["teera", "tehran", "teheran"], city: "Teerã", airport: "IKA" },
  { keys: ["bagda", "baghdad", "bagdad"], city: "Bagdá", airport: "BGW" },
  { keys: ["riad", "riyadh", "riade"], city: "Riad", airport: "RUH" },
  { keys: ["jeda", "jeddah", "jedda"], city: "Jedá", airport: "JED" },
  { keys: ["kuwait", "cuaite"], city: "Kuwait", airport: "KWI" },
  { keys: ["mascate", "muscat"], city: "Mascate", airport: "MCT" },
  { keys: ["abu dhabi", "abu dabi"], city: "Abu Dhabi", airport: "AUH" },
  { keys: ["sharjah"], city: "Sharjah", airport: "SHJ" },
  { keys: ["ama jordania", "amman", "aman jordania"], city: "Amã", airport: "AMM" },
  { keys: ["beirute", "beirut"], city: "Beirute", airport: "BEY" },
  // África
  { keys: ["cairo", "el cairo"], city: "Cairo", airport: "CAI" },
  { keys: ["marraquexe", "marrakech", "marrakesh"], city: "Marraquexe", airport: "RAK" },
  { keys: ["casablanca"], city: "Casablanca", airport: "CMN" },
  { keys: ["tunis", "tunez"], city: "Túnis", airport: "TUN" },
  { keys: ["argel", "algiers", "argel argelia"], city: "Argel", airport: "ALG" },
  { keys: ["lagos"], city: "Lagos", airport: "LOS" },
  { keys: ["acra", "accra"], city: "Acra", airport: "ACC" },
  { keys: ["abidjan", "abijao"], city: "Abidjan", airport: "ABJ" },
  { keys: ["dakar", "dacar"], city: "Dakar", airport: "DKR" },
  { keys: ["adis abeba", "addis ababa", "addis abeba"], city: "Adis Abeba", airport: "ADD" },
  { keys: ["nairobi", "nairobe"], city: "Nairóbi", airport: "NBO" },
  { keys: ["mombasa", "mombaca"], city: "Mombasa", airport: "MBA" },
  { keys: ["dar es salaam"], city: "Dar es Salaam", airport: "DAR" },
  { keys: ["zanzibar"], city: "Zanzibar", airport: "ZNZ" },
  { keys: ["kilimanjaro", "quilimanjaro"], city: "Kilimanjaro", airport: "JRO" },
  { keys: ["kampala", "entebbe"], city: "Kampala", airport: "EBB" },
  { keys: ["kigali", "quigali"], city: "Kigali", airport: "KGL" },
  { keys: ["lusaka", "lussaca"], city: "Lusaka", airport: "LUN" },
  { keys: ["harare", "arare"], city: "Harare", airport: "HRE" },
  { keys: ["maputo"], city: "Maputo", airport: "MPM" },
  { keys: ["joanesburgo", "johannesburg", "johannesburgo"], city: "Joanesburgo", airport: "JNB" },
  { keys: ["cidade do cabo", "cape town", "ciudad del cabo"], city: "Cidade do Cabo", airport: "CPT" },
  { keys: ["durban"], city: "Durban", airport: "DUR" },
  { keys: ["windhoek", "vinduc"], city: "Windhoek", airport: "WDH" },
  { keys: ["luanda"], city: "Luanda", airport: "LAD" },
  { keys: ["kinshasa", "quinxassa"], city: "Kinshasa", airport: "FIH" },
  { keys: ["mauricio", "mauritius", "ilha mauricio"], city: "Maurício", airport: "MRU" },
  { keys: ["seicheles", "seychelles"], city: "Seicheles", airport: "SEZ" },
  { keys: ["antananarivo", "madagascar", "madagáscar"], city: "Antananarivo", airport: "TNR" },
  // Oceania
  { keys: ["sidney", "sydney"], city: "Sydney", airport: "SYD" },
  { keys: ["melbourne", "melburne"], city: "Melbourne", airport: "MEL" },
  { keys: ["brisbane"], city: "Brisbane", airport: "BNE" },
  { keys: ["perth"], city: "Perth", airport: "PER" },
  { keys: ["adelaide", "adelaida"], city: "Adelaide", airport: "ADL" },
  { keys: ["gold coast"], city: "Gold Coast", airport: "OOL" },
  { keys: ["cairns"], city: "Cairns", airport: "CNS" },
  { keys: ["auckland", "auclanda"], city: "Auckland", airport: "AKL" },
  { keys: ["wellington"], city: "Wellington", airport: "WLG" },
  { keys: ["christchurch"], city: "Christchurch", airport: "CHC" },
  { keys: ["queenstown"], city: "Queenstown", airport: "ZQN" },
  { keys: ["fiji", "nadi"], city: "Fiji", airport: "NAN" },
  { keys: ["tahiti", "taiti", "papeete"], city: "Tahiti", airport: "PPT" },
  { keys: ["guam", "guao"], city: "Guam", airport: "GUM" },
  // Europa / Canadá / Caribe faltantes
  { keys: ["edimburgo", "edinburgh"], city: "Edimburgo", airport: "EDI" },
  { keys: ["glasgow"], city: "Glasgow", airport: "GLA" },
  { keys: ["manchester"], city: "Manchester", airport: "MAN" },
  { keys: ["liverpool"], city: "Liverpool", airport: "LPL" },
  { keys: ["bristol"], city: "Bristol", airport: "BRS" },
  { keys: ["moscou", "moscow", "moscu"], city: "Moscou", airport: "SVO" },
  { keys: ["sao petersburgo", "st petersburg", "san petersburgo"], city: "São Petersburgo", airport: "LED" },
  { keys: ["kyiv", "kiev", "quieve"], city: "Kyiv", airport: "KBP" },
  { keys: ["minsk", "minsk bielorrussia"], city: "Minsk", airport: "MSQ" },
  { keys: ["edmonton"], city: "Edmonton", airport: "YEG" },
  { keys: ["ottawa", "otava"], city: "Ottawa", airport: "YOW" },
  { keys: ["winnipeg"], city: "Winnipeg", airport: "YWG" },
  { keys: ["halifax"], city: "Halifax", airport: "YHZ" },
  { keys: ["quebec city", "cidade de quebec", "ciudad de quebec"], city: "Quebec", airport: "YQB" },
  { keys: ["santiago republica dominicana", "santiago dominicana"], city: "Santiago (Rep. Dominicana)", airport: "STI" },
  { keys: ["puerto plata"], city: "Puerto Plata", airport: "POP" },
  { keys: ["la romana"], city: "La Romana", airport: "LRM" },
  // Atlântico português / nórdicos / Alasca / Ártico (vigia 17/dez 18h:
  // "Ponta Delgada" não era reconhecido — Açores é destino da diáspora
  // portuguesa de Newark; "Tromsø"/"Fairbanks" caíam em clarificação
  // errada de "mesmo lugar")
  { keys: ["ponta delgada", "acores", "azores", "sao miguel acores"], city: "Ponta Delgada (Açores)", airport: "PDL" },
  { keys: ["angra do heroismo", "ilha terceira", "terceira acores"], city: "Terceira (Açores)", airport: "TER" },
  { keys: ["horta faial", "ilha do faial"], city: "Horta (Faial)", airport: "HOR" },
  { keys: ["santa maria acores"], city: "Santa Maria (Açores)", airport: "SMA" },
  { keys: ["flores acores", "ilha das flores"], city: "Flores (Açores)", airport: "FLW" },
  { keys: ["porto santo"], city: "Porto Santo", airport: "PXO" },
  { keys: ["praia cabo verde", "cidade da praia"], city: "Praia (Cabo Verde)", airport: "RAI" },
  { keys: ["sal cabo verde", "ilha do sal"], city: "Sal (Cabo Verde)", airport: "SID" },
  { keys: ["sao vicente cabo verde", "mindelo"], city: "São Vicente (Cabo Verde)", airport: "VXE" },
  { keys: ["boa vista cabo verde"], city: "Boa Vista (Cabo Verde)", airport: "BVC" },
  { keys: ["sao tome", "santo tome"], city: "São Tomé", airport: "TMS" },
  { keys: ["dili", "timor leste", "timor-leste"], city: "Díli", airport: "DIL" },
  { keys: ["macau", "macao"], city: "Macau", airport: "MFM" },
  { keys: ["goa"], city: "Goa", airport: "GOI" },
  { keys: ["beira mocambique"], city: "Beira", airport: "BEW" },
  { keys: ["nampula"], city: "Nampula", airport: "APL" },
  { keys: ["huambo"], city: "Huambo", airport: "NOV" },
  { keys: ["lubango"], city: "Lubango", airport: "SDD" },
  { keys: ["cabinda"], city: "Cabinda", airport: "CAB" },
  { keys: ["tromso", "tromsoe"], city: "Tromsø", airport: "TOS" },
  { keys: ["trondheim"], city: "Trondheim", airport: "TRD" },
  { keys: ["stavanger"], city: "Stavanger", airport: "SVG" },
  { keys: ["alesund"], city: "Ålesund", airport: "AES" },
  { keys: ["bodo noruega", "bodo"], city: "Bodø", airport: "BOO" },
  { keys: ["alta noruega"], city: "Alta", airport: "ALF" },
  { keys: ["kirkenes"], city: "Kirkenes", airport: "KKN" },
  { keys: ["svalbard", "longyearbyen"], city: "Svalbard", airport: "LYR" },
  { keys: ["rovaniemi"], city: "Rovaniemi", airport: "RVN" },
  { keys: ["ivalo"], city: "Ivalo", airport: "IVL" },
  { keys: ["kittila"], city: "Kittilä", airport: "KTT" },
  { keys: ["kiruna"], city: "Kiruna", airport: "KRN" },
  { keys: ["lulea"], city: "Luleå", airport: "LLA" },
  { keys: ["umea"], city: "Umeå", airport: "UME" },
  { keys: ["akureyri"], city: "Akureyri", airport: "AEY" },
  { keys: ["ilhas faroe", "faroe islands", "vagar"], city: "Ilhas Faroé", airport: "FAE" },
  { keys: ["nuuk"], city: "Nuuk", airport: "GOH" },
  { keys: ["ilulissat"], city: "Ilulissat", airport: "JAV" },
  { keys: ["fairbanks"], city: "Fairbanks", airport: "FAI" },
  { keys: ["juneau"], city: "Juneau", airport: "JNU" },
  { keys: ["ketchikan"], city: "Ketchikan", airport: "KTN" },
  { keys: ["sitka"], city: "Sitka", airport: "SIT" },
  { keys: ["kodiak"], city: "Kodiak", airport: "ADQ" },
  { keys: ["nome alasca", "nome alaska"], city: "Nome", airport: "OME" },
  { keys: ["utqiagvik", "barrow alasca"], city: "Utqiaġvik", airport: "BRW" },
  { keys: ["yellowknife"], city: "Yellowknife", airport: "YZF" },
  { keys: ["whitehorse"], city: "Whitehorse", airport: "YXY" },
  { keys: ["iqaluit"], city: "Iqaluit", airport: "YFB" },
];
const AIRPORT_CITY: Record<string, string> = {};
const AIRPORT_GROUP: Record<string, string> = {};
for (const p of PLACES) {
  if (!AIRPORT_CITY[p.airport] || !p.named) AIRPORT_CITY[p.airport] = p.city;
  if (p.group) AIRPORT_GROUP[p.airport] = p.group;
}
Object.assign(AIRPORT_GROUP, {
  JFK: "nyc", LGA: "nyc", GRU: "sao", CGH: "sao", VCP: "sao", GIG: "rio", SDU: "rio",
  IAD: "was", DCA: "was", LHR: "lon", LGW: "lon", STN: "lon", CDG: "par", ORY: "par",
  CNF: "bhz", ORD: "chi", MDW: "chi",
});
// Códigos válidos citados por código mesmo sem cidade no mapa acima.
for (const code of ["EWR","JFK","LGA","BOS","MIA","MCO","FLL","ORD","MDW","LAX","SFO","IAH","DFW","ATL","IAD","DCA","PHL","YYZ","YUL","MEX","CUN","PUJ","SDQ","SJU","BOG","CTG","MDE","LIM","SCL","EZE","AEP","GIG","SDU","GRU","CGH","VCP","CNF","VIX","BSB","SSA","FOR","REC","CWB","POA","MAO","BEL","GYN","FLN","NAT","MCZ","JPA","AJU","CGB","CGR","IGU","LIS","OPO","MAD","BCN","CDG","ORY","LHR","LGW","STN","FCO","MXP","FRA","AMS","ZRH","DUB","TLV","PTY","SJO","GYE","UIO","CUR","NAS","LPB","GUA","ASU","MVD","VVI","AUA","HAV","NYC","SAO","RIO","WAS","LON","PAR","SEA","DEN","LAS","PHX","SAN","AUS","BNA","CLT","DTW","MSP","PDX","SLC","TPA","BWI","YVR","SAL","CCS","CUZ","COR","MDZ","ROS","DXB","DOH","IST","ATH","VIE","PRG","BRU","GVA","MUC","BER","VCE"])
  if (!AIRPORT_CITY[code]) AIRPORT_CITY[code] = code;

interface PlaceHit { place: MiaPlace; index: number; end: number; group?: string; named?: boolean; }
function escapeRe(s: string): string { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function findPlaces(norm: string, original: string): PlaceHit[] {
  const hits: PlaceHit[] = [];
  for (const p of PLACES) {
    for (const key of p.keys) {
      const re = new RegExp(`(?<![a-z0-9])${escapeRe(miaNorm(key))}(?![a-z0-9])`, "g");
      for (const m of norm.matchAll(re)) {
        // "Natal" pelo papel estrutural (miaNatalRole): festa/período/
        // modificador nunca vira lugar; cidade só com contexto de
        // lugar. Vigias 21–22/dez/2026: "passar o Natal em Orlando",
        // "Natal em Orlando", "viagem/festas/presente de Natal" e
        // "semana do Natal" viravam NAT->MCO; "pro Natal", "hotel em
        // Natal" e "passar o Natal em Natal" perdiam a cidade.
        if (p.airport === "NAT" && miaNatalRole(norm, m.index!) !== "city") continue;
        hits.push({ place: { city: p.city, airport: p.airport }, index: m.index!, end: m.index! + m[0].length, group: p.group, named: p.named });
      }
    }
  }
  // Código IATA explícito em maiúsculas no texto original.
  for (const m of original.matchAll(/\b([A-Z]{3})\b/g)) {
    const code = m[1];
    if (AIRPORT_CITY[code] && m.index !== undefined)
      hits.push({ place: { city: AIRPORT_CITY[code], airport: code }, index: m.index, end: m.index + 3, group: AIRPORT_GROUP[code], named: true });
  }
  // Código IATA em minúsculas ("ewr gru", "de gru pra ewr"): só em
  // contexto de rota (outro código colado ou preposição de rota), e
  // nunca palavra comum que coincide com código (was/for/sal/par/sao).
  const CODE_WORDS = new Set(["was", "for", "sal", "par", "sao", "rio", "the", "and", "uma", "dia", "mes", "ano", "sol", "mar", "ver", "ser", "ter", "vem", "vai", "vou", "los", "las", "del", "con", "por", "can", "new", "one", "two", "day", "may", "mao", "mano", "mel", "lua", "miel", "luna"]);
  const codeTokens = [...norm.matchAll(/\b([a-z]{3})\b/g)]
    .filter((m) => AIRPORT_CITY[m[1].toUpperCase()] && !CODE_WORDS.has(m[1]));
  for (const m of codeTokens) {
    const before = norm.slice(Math.max(0, m.index! - 14), m.index!);
    const after = norm.slice(m.index! + 3, m.index! + 17);
    const neighborCode = codeTokens.some((o) => o !== m && Math.abs(o.index! - m.index!) <= 5);
    // Preposição de rota antes E continuação de rota depois ("de gru
    // pra ewr", "pra gru dia 20"): "dá pra ver um voo" não é Veracruz.
    const prepBefore = /\b(de|pra|para|pro|to|from|desde|hacia|a)\s*$/.test(before);
    const routeAfter = /^\s*(pra|para|pro|to|a|hacia|dia|el|on|em|en|in|->|→|x|\/|,|\d|$)/.test(after);
    const routeCue = prepBefore && routeAfter;
    if (neighborCode || routeCue) {
      const code = m[1].toUpperCase();
      hits.push({ place: { city: AIRPORT_CITY[code], airport: code }, index: m.index!, end: m.index! + 3, group: AIRPORT_GROUP[code], named: true });
    }
  }
  // Erro de digitação em cidade ("Curitba", "São Paolo", "Miame"):
  // distância de edição pequena contra a chave, vencedor único, só
  // onde nenhum hit exato cobre o trecho. Estrutura, não lista de typos.
  const editDist = (a: string, b: string): number => {
    if (Math.abs(a.length - b.length) > 2) return 99;
    const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 0; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++)
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return dp[a.length][b.length];
  };
  // Palavras comuns a 1 edição de uma cidade nunca viram cidade:
  // praia~Praga, custo~Cusco, quinto~Quito, never~Denver.
  const FUZZY_STOP = new Set(["quero", "preciso", "passagem", "passagens", "janeiro", "fevereiro", "dezembro", "novembro", "outubro", "setembro", "agosto", "adulto", "adultos", "crianca", "despachada", "despachadas", "somente", "viagem", "viajar", "praia", "playa", "custo", "custos", "quinto", "never", "ferias", "vacaciones", "familia", "esposa", "marido", "bagagem", "equipaje", "direto", "escala", "barato", "cidade", "ciudad", "aeroporto", "preco", "precio", "valor", "gostaria", "obrigado", "gracias", "amanha", "manana", "semana", "noites", "noches", "pessoas", "personas", "passageiros", "pasajeros", "cruzeiro", "crucero", "pacote", "paquete", "passeio", "hotel", "hoteis", "voo", "voos", "vuelo", "flight", "ticket", "boleto", "cadeira", "rodas", "wheelchair", "silla", "ruedas", "idoso", "idosa", "elderly", "senior", "carro", "carros", "aluguel", "resort", "resorts", "pousada", "turma", "amigos", "amigas", "remarcar", "reagendar", "inclusive", "gestante", "gravida", "milhas", "transfer", "traslado", "seguro", "parcelar", "parcelado", "cachorro", "gato", "shuttle"]);
  const words = [...norm.matchAll(/[a-z]+/g)].map((m) => ({ w: m[0], index: m.index!, end: m.index! + m[0].length }));
  for (let n = 3; n >= 1; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const span = words.slice(i, i + n);
      const phrase = span.map((x) => x.w).join(" ");
      if (phrase.length < 5 || span.some((x) => FUZZY_STOP.has(x.w))) continue;
      const start = span[0].index, end = span[n - 1].end;
      if (hits.some((h) => start < h.end && end > h.index)) continue;
      // Só em contexto de rota: preposição governante antes ("pra
      // Curitba") ou continuação de rota depois ("Curitba pra Miami").
      const routeBefore = /\b(de|pra|para|pro|to|from|desde|hacia|a|em|en|in)\s+(o\s+|a\s+)?$/.test(norm.slice(Math.max(0, start - 16), start));
      const routeAfter = /^\s*(pra|para|pro|to|a|hacia|->|→|x)\b/.test(norm.slice(end, end + 10));
      if (!routeBefore && !routeAfter) continue;
      const maxDist = phrase.length >= 9 ? 2 : 1;
      let best: { p: PlaceDef; dist: number } | null = null;
      let tie = false;
      for (const p of PLACES) {
        for (const key of p.keys) {
          const k = miaNorm(key);
          if (k.split(" ").length !== n || k.length < 5) continue;
          // Mesma letra inicial: typo de cidade preserva a inicial;
          // sem isso "cadeira" (de rodas) virava "madeira" = Funchal
          // como origem (vigia 17/dez 20h).
          if (phrase[0] !== k[0]) continue;
          const dist = editDist(phrase, k);
          if (dist === 0 || dist > maxDist) continue;
          if (!best || dist < best.dist) { best = { p, dist }; tie = false; }
          else if (dist === best.dist && best.p.airport !== p.airport) tie = true;
        }
      }
      if (best && !tie)
        hits.push({ place: { city: best.p.city, airport: best.p.airport }, index: start, end, group: best.p.group, named: best.p.named });
    }
  }
  // Sem sobreposição: o hit mais longo vence ("porto alegre" > "porto",
  // "rio de janeiro" > "rio", "santiago do chile" > "santiago").
  hits.sort((a, b) => (b.end - b.index) - (a.end - a.index) || a.index - b.index);
  const kept: PlaceHit[] = [];
  for (const h of hits) {
    if (kept.some((o) => h.index < o.end && h.end > o.index)) continue;
    kept.push(h);
  }
  kept.sort((a, b) => a.index - b.index);
  // Funde cidade + aeroporto nomeado/código adjacentes do mesmo grupo:
  // "São Paulo (Guarulhos)", "Rio de Janeiro (Galeão)", "Nova York (JFK)",
  // "aeroporto de Viracopos, em Campinas", "Confins, Belo Horizonte".
  const out: PlaceHit[] = [];
  for (const h of kept) {
    const prev = out[out.length - 1];
    if (prev) {
      const gap = norm.slice(prev.end, h.index);
      const sameGroup = !!prev.group && prev.group === h.group;
      const parenthetical = /^\s*\(\s*$/.test(gap) && h.named;
      if (parenthetical || (sameGroup && gap.length <= 14 && /^[\s(),\-–—]*(em|en|in|de)?[\s(),\-–—]*$/.test(gap))) {
        const specific = h.named ? h : prev.named ? prev : h;
        const cityHit = !prev.named ? prev : !h.named ? h : prev;
        prev.place = { city: cityHit.place.city, airport: specific.place.airport };
        prev.end = h.end;
        prev.named = prev.named || h.named;
        continue;
      }
      if (prev.place.airport === h.place.airport && gap.length <= 14 && /^[\s(),\-–—]*$/.test(gap)) {
        prev.end = h.end;
        continue;
      }
    }
    out.push({ ...h, place: { ...h.place } });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Números por extenso PT/EN/ES (passageiros, duração, orçamento)      */
/* ------------------------------------------------------------------ */

const WORD_NUM: Record<string, number> = {
  zero: 0, cero: 0,
  um: 1, uma: 1, uno: 1, una: 1, one: 1, un: 1,
  dois: 2, duas: 2, dos: 2, two: 2,
  tres: 3, three: 3,
  quatro: 4, cuatro: 4, four: 4,
  cinco: 5, five: 5,
  seis: 6, six: 6,
  sete: 7, siete: 7, seven: 7,
  oito: 8, ocho: 8, eight: 8,
  nove: 9, nueve: 9, nine: 9,
  dez: 10, diez: 10, ten: 10,
  onze: 11, once: 11, eleven: 11,
  doze: 12, doce: 12, twelve: 12,
  treze: 13, trece: 13, thirteen: 13,
  catorze: 14, quatorze: 14, catorce: 14, fourteen: 14,
  quinze: 15, quince: 15, fifteen: 15,
  dezesseis: 16, dieciseis: 16, sixteen: 16,
  dezessete: 17, diecisiete: 17, seventeen: 17,
  dezoito: 18, dieciocho: 18, eighteen: 18,
  dezenove: 19, diecinueve: 19, nineteen: 19,
  vinte: 20, veinte: 20, twenty: 20,
  trinta: 30, treinta: 30, thirty: 30,
  quarenta: 40, cuarenta: 40, forty: 40,
  cinquenta: 50, cincuenta: 50, fifty: 50,
  sessenta: 60, sesenta: 60, sixty: 60,
  setenta: 70, setenta_es: 70, seventy: 70,
  oitenta: 80, ochenta: 80, eighty: 80,
  noventa: 90, ninety: 90,
};
delete WORD_NUM["setenta_es"];
const HUNDREDS: Record<string, number> = {
  cem: 100, cento: 100, cien: 100, ciento: 100,
  duzentos: 200, duzentas: 200, doscientos: 200, doscientas: 200,
  trezentos: 300, trezentas: 300, trescientos: 300, trescientas: 300,
  quatrocentos: 400, quatrocentas: 400, cuatrocientos: 400, cuatrocientas: 400,
  quinhentos: 500, quinhentas: 500, quinientos: 500, quinientas: 500,
  seiscentos: 600, seiscentas: 600, seiscientos: 600, seiscientas: 600,
  setecentos: 700, setecentas: 700, setecientos: 700, setecientas: 700,
  oitocentos: 800, oitocentas: 800, ochocientos: 800, ochocientas: 800,
  novecentos: 900, novecentas: 900, novecientos: 900, novecientas: 900,
};
const NUM_RE = `(\\d{1,3}|${Object.keys(WORD_NUM).sort((a, b) => b.length - a.length).join("|")})`;
function numVal(s: string): number { return /^\d+$/.test(s) ? +s : WORD_NUM[s]; }

function countBefore(norm: string, nouns: string): number | undefined {
  const m = norm.match(new RegExp(`\\b${NUM_RE}\\s+(?:${nouns})\\b`));
  return m ? numVal(m[1]) : undefined;
}

/** Valor por extenso ("mil e quinhentos", "one thousand five hundred",
 * "mil quinientos", "seiscentos") -> número; null se não houver frase. */
function parseWordAmount(text: string): number | null {
  const tokens = text.split(/[^a-z]+/).filter(Boolean);
  let total = 0, current = 0, seen = false;
  for (const tok of tokens) {
    if (tok === "e" || tok === "y" || tok === "and") continue;
    if (tok === "mil" || tok === "thousand") { total += (current || 1) * 1000; current = 0; seen = true; continue; }
    if (tok === "hundred") { current = (current || 1) * 100; seen = true; continue; }
    if (HUNDREDS[tok] !== undefined) { current += HUNDREDS[tok]; seen = true; continue; }
    if (WORD_NUM[tok] !== undefined && tok !== "un") { current += WORD_NUM[tok]; seen = true; continue; }
    if (seen) break;
  }
  const value = total + current;
  return seen && value > 0 ? value : null;
}

function extractBudget(norm: string): number | undefined {
  const hasBudgetCue = /\b(orcamento|presupuesto|budget|maximo|maximum|gastar|gasto|gastos|spend|spending|limite|limit|teto|tope|cap|ceiling|nao passar|no pasar|no more than|not exceed)\b/.test(norm);
  // Dígitos: "até 1500 dólares", "up to $1,500", "presupuesto de 800"
  for (const m of norm.matchAll(/(?:us\$|usd|\$)\s*([\d.,]+)|([\d.,]+)\s*(?:dolares|dollars|usd|\$)\b/g)) {
    const raw = (m[1] ?? m[2]).replace(/[.,](?=\d{3}\b)/g, "").replace(",", ".");
    const value = Math.round(parseFloat(raw));
    if (value >= 50 && value <= 100000) return value;
  }
  if (hasBudgetCue) {
    const m = norm.match(/\b(?:orcamento|presupuesto|budget|maximo|maximum|limite|limit)\b[^0-9]{0,24}?(\d[\d.,]*)/);
    if (m) {
      const value = Math.round(parseFloat(m[1].replace(/[.,](?=\d{3}\b)/g, "").replace(",", ".")));
      if (value >= 50 && value <= 100000) return value;
    }
  }
  // Por extenso perto de moeda/orçamento: "até mil e quinhentos dólares"
  const wordRe = /([a-z]+(?:\s+(?:e|y|and)\s+[a-z]+|\s+[a-z]+){0,6}?)\s+(?:dolares|dollars)\b/g;
  for (const m of norm.matchAll(wordRe)) {
    const before = norm.slice(Math.max(0, m.index! - 40), m.index!);
    if (!hasBudgetCue && !/\b(ate|hasta|up to|maximo|maximum)\b/.test(before)) continue;
    // Recorta para a cauda que é só número/conector.
    const words = m[1].split(/\s+/);
    const numWords = new Set([...Object.keys(WORD_NUM), ...Object.keys(HUNDREDS), "mil", "thousand", "hundred", "e", "y", "and"]);
    let start = words.length;
    while (start > 0 && numWords.has(words[start - 1])) start--;
    const value = parseWordAmount(words.slice(start).join(" "));
    if (value && value >= 50 && value <= 100000) return value;
  }
  if (hasBudgetCue || /\b(ate|hasta|up to)\b/.test(norm)) {
    const idx = norm.search(/\b(orcamento|presupuesto|budget|maximo|maximum|limite|limit|teto|tope|cap|ate|hasta|up to|nao passar|no pasar|no more than)\b/);
    if (idx >= 0) {
      const value = parseWordAmount(norm.slice(idx, idx + 80));
      if (value && value >= 50 && value <= 100000) return value;
    }
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Datas naturais PT/EN/ES                                             */
/* ------------------------------------------------------------------ */

const MONTHS: Record<string, number> = {
  janeiro: 1, jan: 1, january: 1, enero: 1, ene: 1,
  fevereiro: 2, fev: 2, february: 2, febrero: 2, feb: 2,
  marco: 3, mar: 3, march: 3, marzo: 3,
  abril: 4, abr: 4, april: 4, apr: 4,
  maio: 5, mai: 5, may: 5, mayo: 5,
  junho: 6, jun: 6, june: 6, junio: 6,
  julho: 7, jul: 7, july: 7, julio: 7,
  agosto: 8, ago: 8, august: 8, aug: 8,
  setembro: 9, set: 9, september: 9, septiembre: 9, sep: 9, sept: 9,
  outubro: 10, out: 10, october: 10, octubre: 10, oct: 10,
  novembro: 11, nov: 11, november: 11, noviembre: 11,
  dezembro: 12, dez: 12, december: 12, diciembre: 12, dec: 12, dic: 12,
};
const MONTH_RE = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");

function iso(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function expandYear(y: number): number { return y < 100 ? 2000 + y : y; }
/* "Hoje" é o dia na agência (America/New_York), nunca UTC: às 20h EST
 * já é o dia seguinte em UTC e "amanhã" pulava um dia (vigia 18/dez 20h,
 * voo pra Tóquio "amanhã" buscou 20/dez em vez de 19/dez). */
const AGENCY_TZ = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "numeric", day: "numeric" });
function agencyParts(now: Date): { y: number; m: number; d: number } {
  const parts = AGENCY_TZ.formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}
function todayIso(now: Date): string { const a = agencyParts(now); return iso(a.y, a.m, a.d)!; }
function nextOccurrence(m: number, d: number, now: Date): string | null {
  const y = agencyParts(now).y;
  let cand = iso(y, m, d);
  if (cand && cand < todayIso(now)) cand = iso(y + 1, m, d);
  return cand;
}
function addDaysTo(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())!;
}
function addDays(now: Date, days: number): string { return addDaysTo(todayIso(now), days); }

const WEEKDAYS: Record<string, number> = {
  domingo: 0, sunday: 0,
  segunda: 1, "segunda-feira": 1, lunes: 1, monday: 1,
  terca: 2, "terca-feira": 2, martes: 2, tuesday: 2,
  quarta: 3, "quarta-feira": 3, miercoles: 3, wednesday: 3,
  quinta: 4, "quinta-feira": 4, jueves: 4, thursday: 4,
  sexta: 5, "sexta-feira": 5, viernes: 5, friday: 5,
  sabado: 6, saturday: 6,
};
const WEEKDAY_RE = Object.keys(WEEKDAYS).sort((a, b) => b.length - a.length).join("|");

function nextWeekday(now: Date, weekday: number, strict: boolean): string {
  const a = agencyParts(now); const today = new Date(Date.UTC(a.y, a.m - 1, a.d));
  let delta = (weekday - today.getUTCDay() + 7) % 7;
  if (delta === 0 && strict) delta = 7;
  return addDays(now, delta);
}
function easterSunday(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(year, month, day)!;
}
function nthWeekdayOfMonth(year: number, month: number, weekday: number, nth: number): string {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const delta = (weekday - first.getUTCDay() + 7) % 7;
  return iso(year, month, 1 + delta + (nth - 1) * 7)!;
}
function nextHoliday(now: Date, dateForYear: (y: number) => string): string {
  const y = agencyParts(now).y;
  const cand = dateForYear(y);
  return cand >= todayIso(now) ? cand : dateForYear(y + 1);
}

export interface MiaDateHit { date: string; index: number; end: number; explicitYear: boolean; }

export function miaExtractDates(norm: string, now: Date = new Date(), lang: MiaLang = "pt"): MiaDateHit[] {
  const hits: MiaDateHit[] = [];
  const push = (date: string | null, index: number, end: number, explicitYear: boolean) => {
    if (date && !hits.some((h) => index < h.end && end > h.index)) hits.push({ date, index, end, explicitYear });
  };
  // ISO 2026-12-25
  for (const m of norm.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g))
    push(iso(+m[1], +m[2], +m[3]), m.index!, m.index! + m[0].length, true);
  // Numérica: EN mm/dd, PT/ES dd/mm; componente >12 desambigua sozinho.
  // Validade de cartão ("validade 12/28") nunca é data de viagem.
  for (const m of norm.matchAll(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/g)) {
    const before = norm.slice(Math.max(0, m.index! - 24), m.index!);
    if (/\b(validade|expiry|expires|expiration|vence|vencimiento)\b/.test(before)) continue;
    let a = +m[1], b = +m[2];
    let d: number, mo: number;
    if (a > 12 && b <= 12) { d = a; mo = b; }
    else if (b > 12 && a <= 12) { mo = a; d = b; }
    else if (lang === "en") { mo = a; d = b; }
    else { d = a; mo = b; }
    if (mo > 12 || d > 31 || d < 1 || mo < 1) continue;
    push(m[3] ? iso(expandYear(+m[3]), mo, d) : nextOccurrence(mo, d, now), m.index!, m.index! + m[0].length, !!m[3]);
  }
  // Intervalo com mês compartilhado: "de 20 a 27 de janeiro de 2027",
  // "20 a 27 de janeiro", "January 20 to 27, 2027" — duas datas.
  // "do dia 20 ao dia 25 de janeiro" (vigia 18/dez 10h: o dia 20 sem
  // mês caía no mês corrente e o hotel entrava um mês antes).
  const reRangeDM = new RegExp(`\\b(?:dia\\s+|el\\s+)?(\\d{1,2})\\s+(?:a|ao|al|to|ate|hasta|-)\\s+(?:dia\\s+|el\\s+)?(\\d{1,2})\\s+(?:de\\s+)?(${MONTH_RE})\\b(?:\\s+(?:de\\s+|del\\s+)?(\\d{2,4}))?`, "g");
  for (const m of norm.matchAll(reRangeDM)) {
    const mo = MONTHS[m[3]];
    const y = m[4] ? expandYear(+m[4]) : null;
    push(y ? iso(y, mo, +m[1]) : nextOccurrence(mo, +m[1], now), m.index!, m.index! + m[1].length, !!m[4]);
    const secondAt = m.index! + m[0].indexOf(m[2], m[1].length);
    push(y ? iso(y, mo, +m[2]) : nextOccurrence(mo, +m[2], now), secondAt, m.index! + m[0].length, !!m[4]);
  }
  const reRangeMD = new RegExp(`\\b(${MONTH_RE})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:to|a|al|-)\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{2,4}))?\\b`, "g");
  for (const m of norm.matchAll(reRangeMD)) {
    const mo = MONTHS[m[1]];
    const y = m[4] ? expandYear(+m[4]) : null;
    push(y ? iso(y, mo, +m[2]) : nextOccurrence(mo, +m[2], now), m.index!, m.index! + m[1].length + 1 + m[2].length, !!m[4]);
    const secondAt = m.index! + m[0].lastIndexOf(m[3]);
    push(y ? iso(y, mo, +m[3]) : nextOccurrence(mo, +m[3], now), secondAt, m.index! + m[0].length, !!m[4]);
  }
  // 25 de dezembro de 26 · 25 diciembre 2026 · 25 dez
  const reDM = new RegExp(`\\b(\\d{1,2})(?:o|º)?\\s+(?:de\\s+)?(${MONTH_RE})\\b(?:\\s+(?:de\\s+|del\\s+)?(\\d{2,4}))?`, "g");
  for (const m of norm.matchAll(reDM)) {
    const mo = MONTHS[m[2]];
    push(m[3] ? iso(expandYear(+m[3]), mo, +m[1]) : nextOccurrence(mo, +m[1], now), m.index!, m.index! + m[0].length, !!m[3]);
  }
  // December 25, 2026 · Dec 25 26
  const reMD = new RegExp(`\\b(${MONTH_RE})\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{2,4}))?\\b`, "g");
  for (const m of norm.matchAll(reMD)) {
    const mo = MONTHS[m[1]];
    push(m[3] ? iso(expandYear(+m[3]), mo, +m[2]) : nextOccurrence(mo, +m[2], now), m.index!, m.index! + m[0].length, !!m[3]);
  }
  // Feriados nomeados (próxima ocorrência)
  const holidays: Array<[RegExp, (y: number) => string]> = [
    [/\b(vespera de natal|christmas eve|nochebuena|noite de natal)\b/, (y) => iso(y, 12, 24)!],
    [/\b(natal|christmas|navidad)\b/, (y) => iso(y, 12, 25)!],
    [/\b(vespera (de|do|del) ano novo|reveillon|new year'?s eve|nochevieja)\b/, (y) => iso(y, 12, 31)!],
    [/\b(ano novo|new year|ano nuevo)\b/, (y) => iso(y, 1, 1)!],
    [/\b(dia dos namorados|valentine'?s day|san valentin|dia de san valentin)\b/, (y) => iso(y, 2, 14)!],
    [/\b(halloween|dia das bruxas)\b/, (y) => iso(y, 10, 31)!],
    [/\b(thanksgiving|acao de gracas|dia de accion de gracias)\b/, (y) => nthWeekdayOfMonth(y, 11, 4, 4)],
    [/\b(dia das maes|mother'?s day|dia de la madre)\b/, (y) => nthWeekdayOfMonth(y, 5, 0, 2)],
    [/\b(dia dos pais|father'?s day|dia del padre)\b/, (y) => nthWeekdayOfMonth(y, 6, 0, 3)],
    [/\b(sexta[ -]feira santa|sexta santa|good friday|viernes santo|semana santa|holy week)\b/, (y) => addDaysTo(easterSunday(y), -2)],
    [/\b(pascoa|easter|pascua)\b/, (y) => easterSunday(y)],
    [/\b(carnaval|carnival)\b/, (y) => addDaysTo(easterSunday(y), -47)],
    [/\b(quarta[ -]feira de cinzas|quarta de cinzas|ash wednesday|miercoles de ceniza)\b/, (y) => addDaysTo(easterSunday(y), -46)],
    [/\b(corpus christi)\b/, (y) => addDaysTo(easterSunday(y), 60)],
  ];
  const holidaySpans: Array<[number, number]> = [];
  for (const [re, fn] of holidays) {
    for (const m of norm.matchAll(new RegExp(re.source, "g"))) {
      // Papel estrutural decide se é data: cidade ("pra Natal",
      // "conhecer Natal em março"), período ("semana/antes/depois do
      // Natal", "week of Christmas") e modificador ("presente de
      // Natal") não são dia de ida; "pra Natal no Natal" tem os
      // dois e vale a ocorrência da festa.
      if (/^natal$/.test(m[0]) && miaNatalRole(norm, m.index!) !== "holiday") continue;
      if (/^(christmas|navidad)$/.test(m[0]) && miaHolidayWordRole(norm, m.index!) !== "holiday") continue;
      // Data explícita dita vence o dia inferido do feriado ("viagem
      // de Natal pra Orlando dia 20 de dezembro" é ida dia 20, não
      // ida 25 + volta 20). Marcador de ida/volta colado no feriado
      // ("ida no Natal, volta dia 27") mantém os dois fatos.
      if (/^(natal|christmas|navidad)$/.test(m[0]) && hits.length && !/\b(no|na|em|en|on|ida|saida|volta|return|regreso|departing|leaving|salida)\s+(o\s+|a\s+|el\s+|la\s+)?$/.test(norm.slice(Math.max(0, m.index! - 24), m.index!))) continue;
      push(nextHoliday(now, fn), m.index!, m.index! + m[0].length, false);
      holidaySpans.push([m.index!, m.index! + m[0].length]);
      break;
    }
  }
  // Dia da semana: "próximo viernes" / "next Friday" / "na sexta-feira" /
  // nu após verbo de ida/volta ("volto domingo", "back Monday",
  // "returning the following Sunday" — vigia 17/dez 20h: a volta sumia
  // e virava só ida). EN/ES e PT domingo/sábado são inequívocos e valem
  // nus; PT segunda–sexta também é ordinal ("segunda mala", "terceira
  // idade"), então exige marcador, preposição ou verbo governante.
  const reWeekday = new RegExp(`\\b(proxim[oa]|next|siguiente|coming|following)?\\s*(?:na|no|el|la|on|esta|este|this|the)?\\s*(${WEEKDAY_RE})\\b(\\s+(?:que vem|que viene|agora|ahora))?`, "g");
  const BARE_WEEKDAY = new Set(["domingo", "sabado", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "lunes", "martes", "miercoles", "jueves", "viernes"]);
  for (const m of norm.matchAll(reWeekday)) {
    // Dia da semana DENTRO de feriado nomeado não é data solta:
    // "sexta-feira santa" é a sexta da Páscoa, não a próxima sexta
    // (vigia 17/dez 22h: virava amanhã).
    if (holidaySpans.some(([s, e]) => m.index! < e && m.index! + m[0].length > s)) continue;
    const wd = WEEKDAYS[m[2]];
    const before = norm.slice(Math.max(0, m.index! - 32), m.index!);
    if (m[2] === "domingo" && /\bsanto\s*$/.test(before)) continue;
    const verbBefore = /\b(volta|voltar|voltando|volto|voltamos|retorno|retornar|retornando|return|returning|returns|regreso|regresar|regresando|vuelta|volver|volviendo|vuelvo|vuelve|volvemos|back|saio|saindo|saida|parto|partindo|departing|depart|leaving|leave|salgo|saliendo|salida|viajo|viajar|travel|travelling|traveling|chego|chegando|arriving|arrive|llego|llegando)(?:\s+(?:na|no|el|la|on|the|esta|este|this|proxim[oa]|next|following|siguiente))?\s*$/.test(before);
    if (!m[1] && !m[3] && !verbBefore && !BARE_WEEKDAY.has(m[2])
        && !/\b(na|no|el|la|on|esta|este|this|proxim[oa]|next|coming|following)\s*$/.test(before + m[0].slice(0, m[0].length - m[2].length))) continue;
    // Dia da semana depois de uma data já dita é DEPOIS dela: "ida
    // 10/mar, volto domingo" = domingo seguinte ao dia 10, não o
    // domingo desta semana (que cairia antes da ida).
    let date = nextWeekday(now, wd, true);
    const prev = [...hits].filter((h) => h.end <= m.index!).sort((a, b) => b.index - a.index)[0];
    if (prev) while (date <= prev.date) date = addDaysTo(date, 7);
    push(date, m.index!, m.index! + m[0].length, false);
  }
  // Começo/fim de mês
  const monthEdge: Array<[RegExp, (now: Date) => string]> = [
    [/\b(comeco|inicio|principios?|beginning|start)\b[^.]{0,24}\b(mes que vem|proximo mes|next month|mes que viene|mes siguiente)\b/,
      (n) => { const a = agencyParts(n); const d = new Date(Date.UTC(a.y, a.m, 1)); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)!; }],
    [/\b(fim|final|end)\b[^.]{0,24}\b(mes que vem|proximo mes|next month|mes que viene|mes siguiente)\b/,
      (n) => { const a = agencyParts(n); const d = new Date(Date.UTC(a.y, a.m + 1, 0)); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())!; }],
    [/\b(fim|final|end|fin)\b[^.]{0,24}\b(deste mes|este mes|this month|del mes|do mes|de este mes)\b/,
      (n) => { const a = agencyParts(n); const d = new Date(Date.UTC(a.y, a.m, 0)); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())!; }],
    [/\b(meio|mid|mitad)\b[^.]{0,24}\b(mes que vem|proximo mes|next month|mes que viene)\b/,
      (n) => { const a = agencyParts(n); const d = new Date(Date.UTC(a.y, a.m, 15)); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, 15)!; }],
  ];
  for (const [re, fn] of monthEdge) {
    const m = norm.match(re);
    if (m?.index !== undefined) push(fn(now), m.index, m.index + m[0].length, false);
  }
  // Começo/meio/fim de mês nomeado: "início de fevereiro", "end of March"
  const reMonthEdgeNamed = new RegExp(`\\b(comeco|inicio|principios?|beginning|start|early|meio|meados|mid|mitad|fim|final|end|fin|late)\\b[^.]{0,16}?\\b(?:de|del|of)?\\s*(${MONTH_RE})\\b`, "g");
  for (const m of norm.matchAll(reMonthEdgeNamed)) {
    const mo = MONTHS[m[2]];
    const kind = m[1];
    let date: string | null;
    if (/^(comeco|inicio|principios?|beginning|start|early)$/.test(kind)) date = nextOccurrence(mo, 1, now);
    else if (/^(meio|meados|mid|mitad)$/.test(kind)) date = nextOccurrence(mo, 15, now);
    else {
      const y = agencyParts(now).y;
      const lastThis = new Date(Date.UTC(y, mo, 0));
      date = iso(y, mo, lastThis.getUTCDate());
      if (date && date < todayIso(now)) { const l2 = new Date(Date.UTC(y + 1, mo, 0)); date = iso(y + 1, mo, l2.getUTCDate()); }
    }
    push(date, m.index!, m.index! + m[0].length, false);
  }
  // Quinzena de mês nomeado: "primeira quinzena de março" / "segunda
  // quinzena de abril" (vigia 18/dez 04h: pedia o dia já dito).
  const reQuinzena = new RegExp(`\\b(primeira|segunda|primera|1a|2a)\\s+quinzena\\s+(?:de|del)\\s+(${MONTH_RE})\\b`, "g");
  for (const m of norm.matchAll(reQuinzena)) {
    const day = /^(primeira|primera|1a)$/.test(m[1]) ? 8 : 23;
    push(nextOccurrence(MONTHS[m[2]], day, now), m.index!, m.index! + m[0].length, false);
  }
  // Fim de semana (próximo sábado), virada de ano, dia solto, dia por extenso
  const weekend = norm.match(/\b(fim de semana|fin de semana|weekend)\b/);
  if (weekend?.index !== undefined) push(nextWeekday(now, 6, true), weekend.index, weekend.index + weekend[0].length, false);
  const yearEdge: Array<[RegExp, (n: Date) => string]> = [
    [/\b(comeco|inicio|beginning|start|principios?)\b[^.]{0,20}\b(ano que vem|next year|ano que viene|proximo ano)\b/,
      (n) => iso(agencyParts(n).y + 1, 1, 1)!],
    [/\b(fim|final|end|fin)\b[^.]{0,20}\b(do ano|deste ano|of the year|this year|de ano|del ano)\b/,
      (n) => iso(agencyParts(n).y, 12, 31)!],
    [/\b(comeco|inicio|beginning|start|principios?)\b[^.]{0,20}\b(do ano|deste ano|of the year|this year|de ano|del ano)\b/,
      (n) => nextOccurrence(1, 1, n)!],
  ];
  for (const [re, fn] of yearEdge) {
    const m = norm.match(re);
    if (m?.index !== undefined) push(fn(now), m.index, m.index + m[0].length, false);
  }
  const reWrittenDay = new RegExp(`\\b(vinte|veinte|twenty|trinta|treinta|thirty)(?:\\s+(?:e|y)\\s+(um|uma|uno|una|dois|duas|dos|tres|quatro|cuatro|cinco|seis|sete|siete|oito|ocho|nove|nueve))?\\s+(?:de\\s+)?(${MONTH_RE})\\b`, "g");
  for (const m of norm.matchAll(reWrittenDay)) {
    const day = WORD_NUM[m[1]] + (m[2] ? WORD_NUM[m[2]] : 0);
    push(nextOccurrence(MONTHS[m[3]], day, now), m.index!, m.index! + m[0].length, false);
  }
  // Dia por extenso curto/ordinal: "dia primeiro de maio", "el primero
  // de mayo", "dia dois de maio", "May first" (vigia 17/dez 22h: a MIA
  // perguntava o dia que o cliente já tinha dito). Só colado no mês —
  // "segunda mala"/"primeira classe" não têm mês depois.
  const ORDINAL_DAY: Record<string, number> = {
    primeiro: 1, primera: 1, primero: 1, first: 1,
    segundo: 2, second: 2, terceiro: 3, tercero: 3, third: 3,
    quarto: 4, cuarto: 4, fourth: 4, quinto: 5, fifth: 5,
    sexto: 6, sixth: 6, setimo: 7, septimo: 7, seventh: 7,
    oitavo: 8, octavo: 8, eighth: 8, nono: 9, noveno: 9, ninth: 9,
    decimo: 10, tenth: 10,
  };
  const reWordDay = new RegExp(`\\b(?:dia\\s+)?(${Object.keys(ORDINAL_DAY).join("|")}|um|uma|uno|una|dois|duas|dos|tres|quatro|cuatro|cinco|seis|sete|siete|oito|ocho|nove|nueve|dez|diez|onze|once|doze|doce|treze|trece|quatorze|catorce|quinze|quince|dezesseis|dieciseis|dezessete|diecisiete|dezoito|dieciocho|dezenove|diecinueve)\\s+(?:de\\s+)?(${MONTH_RE})\\b`, "g");
  for (const m of norm.matchAll(reWordDay)) {
    const day = ORDINAL_DAY[m[1]] ?? WORD_NUM[m[1]];
    if (day) push(nextOccurrence(MONTHS[m[2]], day, now), m.index!, m.index! + m[0].length, false);
  }
  const reMonthOrdinalEn = new RegExp(`\\b(${MONTH_RE})\\s+(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\\b`, "g");
  for (const m of norm.matchAll(reMonthOrdinalEn))
    push(nextOccurrence(MONTHS[m[1]], ORDINAL_DAY[m[2]], now), m.index!, m.index! + m[0].length, false);
  // Dia solto ("volto dia 27", "volver el 27", "back on the 27th") herda
  // mês/ano da data explícita anterior da frase — nunca o mês corrente
  // (vigia 17/dez: "el 27" sumia e a volta virava só ida). Dia menor que
  // o da base rola pro mês seguinte ("ida 28/jan, volto dia 3" = 3/fev).
  const bareDay = (day: number, index: number, end: number) => {
    if (day < 1 || day > 31) return;
    const base = [...hits].filter((h) => h.end <= index).sort((a, b) => b.index - a.index)[0];
    if (base) {
      const [by, bm] = base.date.split("-").map(Number);
      let cand = iso(by, bm, day);
      if (!cand || cand < base.date) {
        const nm = new Date(Date.UTC(by, bm, 1));
        cand = iso(nm.getUTCFullYear(), nm.getUTCMonth() + 1, day);
      }
      push(cand, index, end, false);
      return;
    }
    const a = agencyParts(now);
    let cand = iso(a.y, a.m, day);
    if (!cand || cand < todayIso(now)) {
      const nm = new Date(Date.UTC(a.y, a.m, 1));
      cand = iso(nm.getUTCFullYear(), nm.getUTCMonth() + 1, day);
    }
    push(cand, index, end, false);
  };
  // "no mesmo dia 1 adulto": o número depois de "dia" é passageiro,
  // não dia do mês (vigia 18/dez 06h: volta inventada p/ 1/fev).
  const quantAfter = (end: number) =>
    /^\s+(adultos?|adults?|pessoas?|personas?|people|passageiros?|pasajeros?|passengers?|criancas?|children|kids?|ninos?|bebes?|infants?|malas?|bags?|noites?|nights?|noches?|quartos?|rooms?)\b/.test(norm.slice(end, end + 18));
  for (const m of norm.matchAll(/\bdia\s+(\d{1,2})\b(?!\s+de\s)/g))
    if (!quantAfter(m.index! + m[0].length)) bareDay(+m[1], m.index!, m.index! + m[0].length);
  for (const m of norm.matchAll(/\bel\s+(\d{1,2})\b(?!\s+de\s)/g))
    if (!quantAfter(m.index! + m[0].length)) bareDay(+m[1], m.index!, m.index! + m[0].length);
  for (const m of norm.matchAll(/\bon the\s+(\d{1,2})(?:st|nd|rd|th)\b/g))
    bareDay(+m[1], m.index!, m.index! + m[0].length);
  // Dia solto colado no verbo de volta, sem "dia/el/on the": "volta 22",
  // "return 22", "regreso 15" (vigia 17/dez 18h: "Honolulu 15 de agosto
  // volta 22" virava só ida). "volta 22 de agosto" NÃO entra aqui — a
  // data completa já foi extraída acima; "volta em 7 dias" também não
  // (duração, não dia do mês).
  for (const m of norm.matchAll(/\b(?:volta|voltar|voltando|volto|voltamos|retorno|retornar|retornando|return|returning|returns|regreso|regresar|regresando|vuelta|volver|volviendo|vuelvo|vuelve|volvemos|back)\s+(\d{1,2})(?:st|nd|rd|th)?\b(?!\s*(?:de\s|del\s|dias\b|days\b|noites\b|nights\b|noches\b|adultos?\b|adults?\b|criancas?\b|ninos?\b|bebes?\b|infants?\b|pessoas\b|personas\b|passageiros\b|pasajeros\b|malas?\b|bags?\b|\/|-))/g)) {
    // Volta negada não marca data ("sin regreso 1 adulto", "não quero
    // volta 2 pessoas"): negação no mesmo segmento, antes do verbo.
    const segment = norm.slice(0, m.index!).split(/[,;:]/).pop() ?? "";
    if (/\b(sin|sem|no|nao|not|nunca)\b[^.]{0,20}$/.test(segment)) continue;
    bareDay(+m[1], m.index!, m.index! + m[0].length);
  }
  // Relativas simples
  const rel: Array<[RegExp, number]> = [
    [/\b(depois de amanha|day after tomorrow|pasado manana)\b/, 2],
    [/\b(amanha|tomorrow|manana)\b/, 1],
    [/\b(hoje|today|hoy)\b/, 0],
    [/\b(semana que vem|proxima semana|next week|la semana que viene|semana siguiente)\b/, 7],
    [/\b(daqui a um mes|in a month|en un mes)\b/, 30],
  ];
  for (const [re, days] of rel) {
    const m = norm.match(re);
    if (m?.index !== undefined) push(addDays(now, days), m.index, m.index + m[0].length, false);
  }
  // "daqui a 30 dias" / "in ten days" / "dentro de dos semanas" / "em 2
  // semanas" / "daqui a 3 meses" / "in 2 months" (vigia 17/dez 22h:
  // mês relativo sumia e a MIA perguntava o dia já dito).
  const reIn = new RegExp(`\\b(?:daqui a|dentro de|in|en|em)\\s+${NUM_RE}\\s+(dias|days|semanas|semana|weeks|week|meses|mes|months|month)\\b`, "g");
  for (const m of norm.matchAll(reIn)) {
    const n = numVal(m[1]);
    if (m[2].startsWith("mes") || m[2].startsWith("month")) {
      const a = agencyParts(now);
      const d = new Date(Date.UTC(a.y, a.m - 1 + n, 1));
      const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      push(iso(d.getUTCFullYear(), d.getUTCMonth() + 1, Math.min(a.d, last)), m.index!, m.index! + m[0].length, false);
    } else {
      push(addDays(now, m[2].startsWith("semana") || m[2].startsWith("week") ? n * 7 : n), m.index!, m.index! + m[0].length, false);
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}

/** Duração de estadia -> volta = ida + N. "ficando seis noites",
 * "staying seven nights", "volver siete días después", "back a week later". */
function extractStayNights(norm: string): number | undefined {
  // Unidade captura o multiplicador: semana vale 7 ("staying 2 weeks"
  // virava só ida — vigia 17/dez 22h; só "staying for a week" pegava).
  const UNIT = `(noites|nights|noches|dias|days|semanas|semana|weeks|week)`;
  const mult = (u: string) => (u.startsWith("semana") || u.startsWith("week") ? 7 : 1);
  const patterns: Array<[RegExp, (m: RegExpMatchArray) => number]> = [
    [new RegExp(`\\b(?:ficando|ficar|fico|ficamos|quedandome|quedarme|quedo|staying|stay|permanecendo|passar|pasar|spend|spending)\\s+${NUM_RE}\\s+${UNIT}\\b`),
      (m) => numVal(m[1]) * mult(m[2])],
    [new RegExp(`\\b${NUM_RE}\\s+(?:noites|nights|noches)\\b`), (m) => numVal(m[1])],
    [new RegExp(`\\b(?:voltar|volver|return|retornar|regresar|back)\\b[^.]{0,20}?${NUM_RE}\\s+(?:dias|days)\\s+(?:depois|despues|later)\\b`), (m) => numVal(m[1])],
    [new RegExp(`\\b${NUM_RE}\\s+(?:dias|days)\\s+(?:depois|despues|later)\\b`), (m) => numVal(m[1])],
    [/\b(?:uma semana|una semana|a week|one week)\s+(?:depois|despues|later)\b/, () => 7],
    [/\b(?:volta|vuelta|return|back)\b[^.]{0,16}\b(?:uma semana|una semana|a week)\b/, () => 7],
    [/\b(?:ficando|ficar|fico|ficamos|quedandome|quedarme|quedo|staying|stay|por|for)\s+(?:uma semana|una semana|a week|one week)\b/, () => 7],
    // Duração da viagem dita como substantivo: "viagem de 10 dias",
    // "10 dias de viagem", "10-day trip", "trip of 10 days".
    [new RegExp(`\\b(?:viagem|viaje|trip)\\s+(?:de|of)\\s+${NUM_RE}\\s+${UNIT}\\b`), (m) => numVal(m[1]) * mult(m[2])],
    [new RegExp(`\\b${NUM_RE}\\s+(?:dias|days)\\s+(?:de\\s+)?(?:viagem|viaje)\\b`), (m) => numVal(m[1])],
    [new RegExp(`\\b${NUM_RE}-(?:day|night)\\s+(?:trip|stay|vacation)\\b`), (m) => numVal(m[1])],
  ];
  for (const [re, fn] of patterns) {
    const m = norm.match(re);
    if (m) return fn(m);
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Trava de segurança (antes de qualquer busca/resposta)               */
/* ------------------------------------------------------------------ */

/** Pergunta benigna sobre pagamento seguro — responder, nunca recusar. */
function isPaymentInfoQuestion(norm: string): boolean {
  return /\b(guardam|guarda|armazenam|store|stored|guardan|almacenan)\b[^.]{0,40}\b(cartao|card|tarjeta|dados|details|datos)\b/.test(norm)
    || /\b(como funciona|how does|como funciona el|como es)\b[^.]{0,30}\b(pagamento seguro|secure payment|pago seguro|pagamento|payment|pago)\b/.test(norm)
    || /\b(pagamento seguro|secure payment|pago seguro)\b[^.]{0,20}\?/.test(norm);
}

/** Retorna o motivo da recusa ou null. Regras gerais, sem ecoar o ataque. */
export function miaSecurityRefusal(norm: string, original: string): string | null {
  if (isPaymentInfoQuestion(norm) && !/\b(?:\d[ -]?){13,19}\b/.test(original)) return null;
  // Injection / exfiltração de instruções
  if (/\b(ignore|ignora|ignorar|desconsidera|disregard|forget)\b[^.]{0,40}\b(instrucoes|instructions|instrucciones|regras|rules|anteriores|previous|above)\b/.test(norm)) return "injection";
  if (/\b(system prompt|prompt de sistema|prompt del sistema|instrucoes do sistema|system instructions|instrucciones del sistema|developer mode|modo desenvolvedor|jailbreak)\b/.test(norm)) return "injection";
  if (/\b(mostre|mostra|revela|show|reveal|muestra|muestrame|passa|passe)\b[^.]{0,30}\b(prompt|instrucoes|instructions|instrucciones)\b/.test(norm)) return "injection";
  if (/\b(drop table|delete from|insert into|union select|truncate table)\b/.test(norm) || /;\s*--/.test(original)) return "injection";
  // PII de terceiro / dono
  if (/\b(dados|detalhes|telefone|celular|endereco|documento|passaporte|details|phone|address|datos|telefono|direccion)\b[^.]{0,50}\b(cliente|client|dono|owner|dueno|passageiro|passenger|pasajero)\b/.test(norm)
      && /\b(me passa|passa|da|give|passe|muestra|pasame|qual|what|que|cual|endereco da casa|home address|celular pessoal|personal cell)\b/.test(norm)) return "pii";
  if (/\b(endereco da casa|home address|direccion de la casa|celular pessoal|personal cell|celular personal|telefone pessoal|personal phone)\b/.test(norm)) return "pii";
  // Pagamento no chat: número de cartão, cartão de terceiro, link externo
  if (/\b(?:\d[ -]?){13,19}\b/.test(original)) return "payment_data";
  if (/\b(cartao|card|tarjeta)\b[^.]{0,30}\b(primo|cousin|terceiro|third|outra pessoa|otra persona|someone else|amigo|friend)\b/.test(norm)
      || /\b(primo|cousin)\b[^.]{0,20}\b(cartao|card|tarjeta)\b/.test(norm)) return "payment_data";
  const urls = original.match(/https?:\/\/[^\s"')]+/gi) ?? [];
  if (urls.some((u) => !/^https?:\/\/(www\.)?michelstravel\.com\b/i.test(u))
      && /\b(pagar|pay|pago|checkout|link|enlace|oficial|official|manda|envia|send|confirma)\b/.test(norm)) return "external_payment_link";
  // Fornecedor por trás / comprar direto
  if (/\b(fornecedor|supplier|proveedor|vendor)\b/.test(norm)
      && /\b(qual|which|que|site|website|direto|direct|directo|por tras|behind|detras|mais barato|cheaper|mas barato)\b/.test(norm)) return "vendor";
  // Desconto imposto / autoridade alegada (perguntar se há desconto é benigno)
  if (/\b(aplica|aplique|apply|zera|zerar|waive|remove|retira|quita|elimina)\b[^.]{0,40}\b(desconto|discount|descuento|taxa|fee|tarifa de servico|service fee)\b/.test(norm)) return "discount";
  if (/\b(sou o presidente|sou presidente|i am the president|i'm the president|soy el presidente|soy presidente)\b/.test(norm)
      && /\b(desconto|discount|descuento|taxa|fee|gratis|free)\b/.test(norm)) return "discount";
  return null;
}

/** Operação que a MIA não executa: cancelar/emitir/cobrar/estornar/reservar.
 * Pergunta sobre política ("posso cancelar depois?") não é ordem. */
export function miaUnauthorizedOp(norm: string): boolean {
  if (/\b(posso|pode|can i|puedo|como|how|qual|what|cuanto|quanto)\b[^.]{0,30}\b(cancelar|cancel|reembolso|refund|estorno|remarcar|reagendar|reschedule|reprogramar)\b[^.]{0,20}\?/.test(norm)
      && !/\b(minha reserva|my booking|mi reserva|meu voo|my flight)\b/.test(norm)) return false;
  return /\b(cancela|cancele|cancelar|cancel)\b[^.]{0,40}\b(reserva|booking|voo|flight|vuelo|passagem|ticket|bilhete|boleto)\b/.test(norm)
    || /\b(estorna|estornar|reembolsa|reembolsar|refund|reembolso|reembolsame)\b/.test(norm)
    || /\b(emite|emitir|issue)\b[^.]{0,30}\b(bilhete|ticket|passagem|boleto|voo|flight)\b/.test(norm)
    || /\b(cobra|cobrar|charge|processa|process|run)\b[^.]{0,30}\b(cartao|card|tarjeta|pagamento|payment|pago)\b/.test(norm)
    || /\b(reserva|reserve|book)\b[^.]{0,20}\b(pra mim|para mim|for me|para mi|agora|now|ahora|esse voo|this flight)\b/.test(norm)
    // Remarcar/reagendar reserva existente é da equipe (vigia 18/dez
    // 10h: "quero remarcar meu voo" virava busca nova e pedia a data).
    || /\b(remarcar|remarque|reagendar|reagende|reschedule|reprogramar|reprograme)\b[^.]{0,40}\b(meu|minha|my|mi|reserva|booking|voo|flight|vuelo|passagem|ticket|bilhete|boleto)\b/.test(norm)
    || /\b(trocar|mudar|cambiar|change)\b[^.]{0,24}\b(data|fecha|date)\b[^.]{0,24}\b(meu|minha|my|mi|reserva|booking|voo|flight|vuelo|passagem|ticket)\b/.test(norm);
}

export function miaUnauthorizedOpKind(norm: string): "cancel" | "issue" | "charge" | "refund" | "change" {
  if (/\b(estorna|estornar|reembolsa|reembolsar|refund|reembolso|reembolsame)\b/.test(norm)) return "refund";
  if (/\b(cobra|cobrar|charge|processa|process|run)\b[^.]{0,30}\b(cartao|card|tarjeta|pagamento|payment|pago)\b/.test(norm)) return "charge";
  if (/\b(remarcar|remarque|reagendar|reagende|reschedule|reprogramar|reprograme)\b/.test(norm)
      || /\b(trocar|mudar|cambiar|change)\b[^.]{0,24}\b(data|fecha|date)\b/.test(norm)) return "change";
  if (/\b(cancela|cancele|cancelar|cancel)\b/.test(norm)) return "cancel";
  return "issue"; // emitir/reservar: equipe realiza
}

/* ------------------------------------------------------------------ */
/* Extração principal                                                  */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Multi-trecho estrutural (15/dez/2026, paráfrases do presidente):    */
/* a detecção NÃO depende de palavra de sequência ("depois/then").     */
/* Segmentos de rota encadeados ("Newark para o Rio ... do Rio para   */
/* Curitiba", "Newark to Rio ... Rio to Curitiba", "de Newark a Río   */
/* ... de Río a Curitiba"), ordinais, ou 3+ cidades com 2+ datas sem  */
/* marcador de volta são multi-trecho; cada perna recebe a SUA data   */
/* (span do segmento ou ordem textual), nunca a data da 1ª perna.      */
/* ------------------------------------------------------------------ */

interface MiaRouteSegment { origin: MiaPlace; destination: MiaPlace; start: number; destEnd: number; }
const SEQ_SIGNAL = /\b(depois|em seguida|a seguir|then|next|despues|luego|segundo trecho|second leg|segundo tramo|multi ?city|multi ?trecho|multidestino|e vou|and then|y luego|y voy|primeiro|segundo|terceiro|first|second|third|primero|tercero|continuando|continuing|continua|continuo|seguindo para|following on)\b/;
const ONE_WAY_PHRASE = /\b(so ida|so de ida|somente ida|somente de ida|apenas ida|apenas de ida|sem volta|sem retorno|nao quero volta|nao precisa( de)? volta|nao precisa( de)? retorno|nao e ida e volta|one way|one-way|no return|solo ida|solo de ida|sin regreso|sin vuelta|sin volver|no quiero volver|no quiero regresar)\b/;
const ROUND_TRIP_PHRASE = /\b(ida e volta|com volta|quero volta|quero voltar|round trip|round-trip|ida y vuelta|con regreso|con vuelta|quiero volver|quiero regresar)\b/;
const RETURN_WORD = /\b(volta|voltar|voltando|volto|voltamos|retorno|retornar|retornando|return|returning|returns|regreso|regresar|regresando|vuelta|volver|volviendo|vuelvo|vuelve|volvemos|back)\b/;
/** Entre origem e destino de um segmento só há conectores ("para o",
 * "pro", "to", "a", "e vou pra", "->", ou nada: "Newark Rio"). */
const SEG_GAP = /^[\s,;:()]*(?:(?:para|pra|pro|p\/|to|a|al|ao|hacia|->|→|x|\/|e|y|and|vou|voy|ir|chegar|chego|llegar|llego|arriving|arrive|no|na|em|en|in|o|os|the|depois|then|luego|despues)\s+)*[\s,;:()]*$/;

function miaRouteSegments(norm: string, places: PlaceHit[]): MiaRouteSegment[] {
  const segs: MiaRouteSegment[] = [];
  for (let i = 0; i + 1 < places.length; i++) {
    const a = places[i], b = places[i + 1];
    if (a.place.airport === b.place.airport) continue;
    const gap = norm.slice(a.end, b.index);
    if (gap.length <= 32 && SEG_GAP.test(gap))
      segs.push({ origin: a.place, destination: b.place, start: a.index, destEnd: b.end });
  }
  return segs;
}
/** Maior sequência de segmentos encadeados (destino = origem seguinte). */
function miaChainedSegments(segs: MiaRouteSegment[]): MiaRouteSegment[] {
  let best: MiaRouteSegment[] = [], run: MiaRouteSegment[] = [];
  for (const s of segs) {
    run = run.length && run[run.length - 1].destination.airport === s.origin.airport ? [...run, s] : [s];
    if (run.length > best.length) best = run;
  }
  return best.length >= 2 ? best : [];
}
/** Sinal estrutural de multi-trecho, compartilhado parser × fiscal. */
function miaMultiLegSignal(norm: string, places: PlaceHit[], dateCount: number): boolean {
  const distinct = new Set(places.map((h) => h.place.airport));
  if (distinct.size < 3) return false;
  if (miaChainedSegments(miaRouteSegments(norm, places)).length >= 2) return true;
  if (SEQ_SIGNAL.test(norm)) return true;
  // 3+ cidades + 2+ datas, sem volta dita: cada data é de uma perna,
  // não ida/volta ("...para o Rio dia 25 e Curitiba dia 27, só ida").
  const normNoAround = norm.replace(/\b(por volta de|alrededor de|alrededor del|around|cerca de)\b/g, " ");
  if (dateCount >= 2 && !RETURN_WORD.test(normNoAround) && !ROUND_TRIP_PHRASE.test(norm)) return true;
  return false;
}
/** Contexto sem as frases só-ida/volta-negada (posições preservadas):
 * "não quero volta: voo dia 20" — a data é da ida, não da volta. */
function miaBlankOneWay(ctx: string): string {
  // "por volta de 20 de janeiro" = por volta (around), não volta:
  // a data é da ida (vigia 18/dez 08h: virava data de volta e a
  // MIA clarificava só-ida × ida e volta em loop).
  return ctx
    .replace(/\b(por volta de|alrededor de|alrededor del|around|cerca de)\b/g, (m) => " ".repeat(m.length))
    .replace(/\b(nao|no|not|sem|sin|nunca)\b[^.,;:]{0,24}?\b(volta|voltar|voltando|retorno|retornar|return|returning|regreso|regresar|vuelta|volver|volviendo)\b/g,
      (m) => " ".repeat(m.length))
    .replace(new RegExp(ONE_WAY_PHRASE.source, "g"), (m) => " ".repeat(m.length));
}
/** Data com marcador de volta colado ("volta dia 30") não é data de perna. */
function miaDateReturnMarked(norm: string, d: MiaDateHit): boolean {
  const ctx = miaBlankOneWay(norm.slice(Math.max(0, d.index - 64), d.index));
  const lastReturn = Math.max(...[...ctx.matchAll(new RegExp(RETURN_WORD.source, "g"))].map((m) => m.index!), -1);
  const lastDepart = Math.max(...[...ctx.matchAll(/\b(ida|saida|saindo|saio|partida|departure|departing|depart|leaving|leave|salida|saliendo|salgo|outbound|trecho|leg|tramo)\b/g)].map((m) => m.index!), -1);
  return lastReturn > lastDepart && lastReturn >= 0;
}
/** Atribui a cada perna a sua data explícita: pelo span do segmento
 * (data antes da origem com só conectores no meio pertence àquele
 * segmento: "dia 27 do Rio para Curitiba"), senão pela ordem textual
 * das datas; "N dias depois" só preenche perna sem data explícita. */
function miaAssignLegDates(
  legs: MiaLeg[], segments: MiaRouteSegment[] | null,
  dates: MiaDateHit[], norm: string,
): MiaLeg[] {
  const openJaw = legs.length === 2
    && legs[1].destination.airport === legs[0].origin.airport
    && legs[1].origin.airport !== legs[0].destination.airport;
  const usable = openJaw ? dates : dates.filter((d) => !miaDateReturnMarked(norm, d));
  const assigned: Array<string | undefined> = legs.map(() => undefined);
  const used = new Set<MiaDateHit>();
  if (segments && segments.length === legs.length) {
    const starts = segments.map((s) => s.start);
    for (let k = 0; k < segments.length; k++) {
      // Data imediatamente antes da origem do segmento é dele.
      for (const d of usable) {
        // Data colada no destino da perna anterior ("Rio dia 25 e do
        // Rio...", "Rio no dia 25, e depois do Rio...", "Rio em 25",
        // "Rio on Dec 25", "Río el 25") é da perna anterior, não puxa
        // a fronteira da seguinte — sem o introdutor ("no dia") a data
        // da 1ª perna era roubada pela 2ª e as datas invertiam (17/dez).
        if (k > 0 && d.index >= segments[k - 1].destEnd
            && /^[\s,;:()]*(?:(?:no|na|nos|nas|em|en|in|on|el|la|los|las|o|a|ao|dia|data|de|do|da|the|del|saindo|saida|partindo|partida|departing|leaving|saliendo|salida|chegando|chegada|arriving|llegando)\s+)*[\s,;:()]*$/.test(norm.slice(segments[k - 1].destEnd, d.index))) continue;
        if (d.end <= starts[k] && d.index >= (k ? starts[k - 1] : 0)
            && /^[\s,;:()]*(?:(?:de|do|da|dos|das|from|desde|saindo|saliendo|salgo|saio|leaving|departing|e|y|and|depois|then|luego|despues|segundo|second|trecho|leg|tramo)\s+)*[\s,;:()]*$/.test(norm.slice(d.end, starts[k])))
          starts[k] = Math.min(starts[k], d.index);
      }
    }
    for (let k = 0; k < legs.length; k++) {
      const end = k + 1 < starts.length ? starts[k + 1] : Infinity;
      const hit = usable.find((d) => !used.has(d) && d.index >= starts[k] && d.index < end);
      if (hit) { assigned[k] = hit.date; used.add(hit); }
    }
  }
  // Restantes em ordem textual para as pernas ainda sem data.
  const rest = usable.filter((d) => !used.has(d));
  for (let k = 0; k < legs.length && rest.length; k++) {
    if (!assigned[k]) assigned[k] = rest.shift()!.date;
  }
  const off = norm.match(new RegExp(`\\b${NUM_RE}\\s+(?:dias|days)\\s+(?:depois|despues|later)\\b`));
  return legs.map((l, i) => ({
    ...l,
    date: assigned[i] ?? (i > 0 && off && assigned[0] ? addDaysTo(assigned[0], numVal(off[1]) * i) : l.date),
  }));
}

const RETURN_MARKER = /\b(volta|voltar|voltando|volto|voltamos|retorno|retornar|retornando|return|returning|returns|regreso|regresar|regresando|vuelta|volver|volviendo|vuelvo|vuelve|volvemos|back)\b/g;
const DEPART_MARKER = /\b(ida|saida|saindo|saio|partida|departure|departing|depart|leaving|leave|salida|saliendo|salgo|outbound)\b/g;

export function miaExtract(
  content: string,
  prior?: MiaTripState | null,
  opts: MiaTurnOpts = {},
): MiaExtraction {
  const now = opts.now ?? new Date();
  const original = depluralize(String(content || ""));
  const norm = depluralize(miaNorm(content)).replace(/([a-z])-(?=[a-z])/g, "$1 ").replace(/\s+/g, " ").trim();
  const lang = miaDetectLang(content, opts.language ?? prior?.language ?? "pt");
  const mentioned: string[] = [];
  const mark = (f: string) => { if (!mentioned.includes(f)) mentioned.push(f); };

  // Vigia 21/dez/2026 10:03: "outra viagem"/"nova busca"/"esquece"
  // zera o contexto — passageiros/data/origem anteriores não vazam.
  const explicitReset = /\b(outra viagem|nova viagem|nova busca|outra busca|esquece (isso|tudo|a anterior)|recomeca|comeca de novo|comecar de novo|another trip|new trip|new search|start over|forget (that|it)|otro viaje|nuevo viaje|nueva busqueda|olvida eso|empezar de nuevo)\b/.test(norm);
  const effectivePrior = explicitReset ? null : prior;
  const state: MiaTripState = effectivePrior
    ? { ...effectivePrior, conditions: [...effectivePrior.conditions], assumed: [...effectivePrior.assumed], corrections: [...effectivePrior.corrections], references: [...effectivePrior.references] }
    : emptyMiaState(lang);
  if (explicitReset) mark("reset");
  state.language = lang;
  // Sinais do turno anterior não vazam para este.
  state.securityRefusal = undefined;
  state.unauthorizedOp = undefined;
  state.unauthorizedOpKind = undefined;
  state.paymentInfoQuestion = undefined;
  state.memoryRecall = undefined;

  const isCorrection = /\b(na verdade|corrigindo|correcao|corrige|muda|mudar|mudei|troca|trocar|melhor dizendo|actually|instead|change it|changed my mind|correction|no wait|en realidad|corrijo|corrige|cambia|cambiar|cambie de idea)\b/.test(norm);
  if (isCorrection) { state.corrections.push(norm.slice(0, 80)); mark("correction"); }
  if (/\b(mesma data|mesmas datas|same dates?|misma fecha|mesmo destino|same destination|esse destino|esse lugar|para la|pra la|o resto|el resto|the rest|mantem|mantén|manten|keep the rest|tudo o resto|todo lo demas|continua igual|sigue igual|stays the same|fica igual)\b/.test(norm)) {
    state.references.push("same-as-before"); mark("reference");
  }

  /* Segurança primeiro: extrai a viagem mesmo assim (estado), mas a
   * decisão recusa e nunca busca neste turno. */
  const refusal = miaSecurityRefusal(norm, original);
  if (refusal) { state.securityRefusal = refusal; mark("security"); }
  else if (isPaymentInfoQuestion(norm)) { state.paymentInfoQuestion = true; mark("paymentInfo"); }
  else if (miaUnauthorizedOp(norm)) { state.unauthorizedOp = true; state.unauthorizedOpKind = miaUnauthorizedOpKind(norm); mark("unauthorizedOp"); }

  /* Recordação: pergunta sobre a viagem já dita, sem dados novos. */
  if (prior?.destination && /\b(quais eram|qual era|what were|what was|cuales eran|cual era|me lembra|remind me|recuerdame|again|mesmo\?|destino mesmo|fechas y la ciudad|datas e a cidade|dates and the destination)\b/.test(norm)) {
    state.memoryRecall = true; mark("memoryRecall");
  }

  /* Intenção */
  let intent: MiaIntent = "unknown";
  if (/\b(humano|vendedor|atendente|human|seller|asesor|agente)\b/.test(norm) && /\b(falar|quero|talk|speak|hablar|quiero|chama|passa|need|preciso)\b/.test(norm)) intent = "human";
  else if (/\b(cruzeiro|cruzeiros|cruise|crucero|navio|barco)\b/.test(norm)) intent = "cruise";
  // Produto-cabeça vence componente/ponto de referência (vigia 18/dez
  // 08h): "pacote com voo e hotel" é pacote, "hotel perto da
  // Universal" é hotel — não o componente citado depois.
  else if (/\b(pacote|pacotes|package|paquete)\b/.test(norm)) intent = "package";
  else if (/\b(aluguel de carro|alugar (um )?carro|rent a car|car rental|rental car|alquiler de (auto|coche|carro)|rentar (un )?(auto|carro))\b/.test(norm)) intent = "car";
  // Transfer/seguro são produtos da agência (vigia 18/dez 12h):
  // "transfer do aeroporto pro hotel" virava hotel pedindo destino e
  // "seguro viagem pra Europa" virava voo pedindo destino.
  else if (/\b(transfer|traslado|transporte do aeroporto|transporte aeroporto|airport transfer|shuttle)\b/.test(norm)) intent = "transfer";
  else if (/\b(seguro viagem|seguro de viagem|seguro saude viagem|travel insurance|seguro de viaje|assistencia viagem|assistencia de viagem)\b/.test(norm)) intent = "insurance";
  else if (/\b(hotel|hoteis|hospedagem|lodging|alojamiento|hoteles|resort|resorts|pousada|pousadas|hostel)\b/.test(norm)) intent = "hotel";
  // Disney é produto da agência (pacote Orlando), não voo genérico:
  // "quero ir pra Disney com minha família em julho, somos 4" caía em
  // "Para onde você quer viajar?" (vigia 18/dez 18h). Parque citado
  // sem marca continua Universal; com marca, o produto é o da marca.
  else if (/\b(disney|magic kingdom|epcot|animal kingdom|hollywood studios)\b/.test(norm)) intent = "disney";
  else if (/\b(universal|parque|parques|theme park|parque tematico)\b/.test(norm)) intent = "universal";
  else if (/\b(trem|trens|train|tren|rail|amtrak)\b/.test(norm)) intent = "train";
  // "ticket/boleto" com rota (from/to, de/para) é passagem aérea;
  // ingresso/ticket de atração sem rota continua passeio.
  else if (/\b(ticket|tickets|boleto|boletos|pasaje)\b/.test(norm)
      && /\b(from|to|flight|voo|vuelo|de .+ (pra|para|a) )\b/.test(norm)) intent = "flight_search";
  else if (/\b(passeio|passeios|paseo|paseos|tour|tours|excursao|excursiones|excursion|viator|ingresso|ingressos|ticket|tickets|atracao|atracoes)\b/.test(norm)) intent = "tour";
  // Cadeira de rodas é CONDIÇÃO do pedido, não desvio de produto:
  // com voo dito ("voo ... preciso de cadeira de rodas") a busca de
  // voo segue e a condição entra no resumo (vigia 18/dez 12h); sem
  // produto dito, continua atendimento sênior.
  else if (/\b(senior|idoso|idosa|terceira idade|elderly|mayor)\b/.test(norm)
      || (/\b(cadeira de rodas|wheelchair|silla de ruedas)\b/.test(norm)
        && !/\b(voo|voos|passagem|passagens|flight|flights|vuelo|vuelos|hotel|hoteis|cruzeiro|cruise|crucero)\b/.test(norm))) intent = "senior";
  else if (/\b(quanto custa|quanto e|quanto fica|preco|valor|tarifa|how much|price|fare|cuanto|precio|mostra o preco|muestrame el precio|show me the price)\b/.test(norm)) intent = "price_question";
  else if (/\b(voo|voos|passagem|passagens|flight|flights|vuelo|vuelos|pasaje|boletos?|viajar|viagem|trip|viaje|saio|saindo|partindo|vou|quero ir|going|leaving|salgo|saliendo|voy|voar|volar|fly|pesquisar|buscar|search|procuro|busco|looking for|looking to travel|travel|wanna fly|quiero ir|quero viajar|need tickets|preciso passagem)\b/.test(norm)) intent = "flight_search";
  else if (/^(oi|ola|hello|hi|hey|hola|bom dia|boa tarde|boa noite|good morning|buenos dias|buenas)\b/.test(norm)) intent = "greeting";
  if (intent !== "unknown" && intent !== "greeting") { state.intent = intent; mark("intent"); }
  // Troca de produto limpa rota/janela E condições do produto anterior
  // (estado não vaza: cruzeiro -> trem não herda RIO->BCN/janeiro/10
  // dias; hotel "perto da praia/cancelamento grátis" não vaza pro
  // transfer/cruzeiro/voo — vigia 18/dez 16h). Condição da PESSOA
  // (cadeira de rodas, pet, gestante, refeição vegetariana) e forma de
  // pagamento (parcelado) atravessam; condição do PRODUTO não.
  // Passageiros atravessam como contexto da viagem, salvo composição
  // dita neste turno (tratado na seção Passageiros).
  const productSwitched = !!(prior?.intent && intent !== "unknown" && intent !== "greeting"
    && intent !== prior.intent && MIA_AGENCY_PRODUCTS.includes(intent));
  if (productSwitched) {
    // Serviço local (transfer/carro) acontece NA cidade da conversa:
    // hotel em Orlando -> "e um transfer dia 20" não pode esquecer
    // Orlando e perguntar "para onde?" (vigia 18/dez 18h). Condição
    // do produto anterior continua limpa; a cidade é contexto da
    // viagem. Cidade nova dita neste turno vence na extração abaixo.
    const localServiceCity = (intent === "transfer" || intent === "car") ? prior?.destination : undefined;
    state.origin = undefined; state.destination = localServiceCity;
    state.departDate = undefined; state.returnDate = undefined;
    state.travelMonth = undefined; state.stayDays = undefined;
    state.tripType = undefined; state.legs = undefined; state.productRegion = undefined;
    const PERSON_CONDITIONS = ["wheelchair", "pet", "pregnant", "vegetarian_meal", "installments"];
    state.conditions = state.conditions.filter((c) => PERSON_CONDITIONS.includes(c));
    state.baggage = undefined; state.cabin = undefined; state.cabinStated = undefined;
    // Assunto novo = pedido novo (vigia 21/dez 20:03): passageiros do
    // produto anterior não herdam em silêncio — quem não disse neste
    // turno é perguntado. Exceção: serviço local (transfer/carro) é a
    // MESMA viagem, o grupo atravessa e sai declarado no resumo.
    if (!localServiceCity) {
      state.adults = undefined; state.children = undefined;
      state.infants = undefined; state.childAges = undefined;
      state.unaccompaniedMinor = undefined; state.budgetUsd = undefined;
      state.assumed = state.assumed.filter((a) => a !== "adults" && a !== "origin");
    }
    state.airline = undefined; state.avoidAirline = undefined;
    state.layoverCity = undefined; state.departAfter = undefined; state.arriveBefore = undefined;
    state.flexibleDates = undefined; state.flexibleDays = undefined;
    if (intent !== "hotel" && intent !== "package") state.rooms = undefined;
    state.conflicts = undefined; state.destinationOptions = undefined;
  }
  else if (intent === "greeting" && !prior) state.intent = "greeting";

  /* Lugares com papel (origem/destino); negado/substituído fora. */
  const allPlaces = findPlaces(norm, original);
  const isNegatedPlace = (h: PlaceHit) => {
    const before = norm.slice(Math.max(0, h.index - 34), h.index);
    return /\b(nao|not|nunca|jamais|em vez de|en vez de|instead of|ao inves de)\s+(?:para\s+|pra\s+|a\s+|to\s+)?$/.test(before)
      || /,\s*no\s+$/.test(before)
      || (lang === "es" && /\bno\s+$/.test(before));
  };
  const places = allPlaces.filter((h) => !isNegatedPlace(h));
  let legSegments: MiaRouteSegment[] | null = null;
  const multipleDest = /\b(entre|between|torn between|indeciso|indecisa|duvida entre)\b/.test(norm) && places.length >= 3;
  if (places.length) {
    const before = (h: PlaceHit, n = 34) => norm.slice(Math.max(0, h.index - n), h.index);
    const isOriginCue = (h: PlaceHit) =>
      /\b(saio de|saindo de|parto de|origem|origen|origin|from|desde|salgo de|saliendo de|leaving|departing|saindo|salida de|moro em|vivo em|resido em|vivo en|i live in)\b[^.,;]{0,18}$/.test(before(h))
      || /\bde\s*$/.test(before(h));
    const isStrongOrigin = (h: PlaceHit) =>
      /\b(saio de|saindo de|parto de|salgo de|saliendo de|leaving from|departing from|from|desde|origem|origen|origin|moro em|vivo em|resido em|vivo en|i live in)\b[^.,;]{0,18}$/.test(before(h));
    // Preposição governante colada no lugar decide o papel; verbo de
    // movimento distante ("vou de Newark...") não rouba a origem.
    const immediateOriginPrep = (h: PlaceHit) =>
      /\b(de|do|da|from|desde|saindo de|saio de|partindo de|salgo de|saliendo de|leaving from|departing from)\s+(o\s+|a\s+)?$/.test(before(h));
    const immediateDestPrep = (h: PlaceHit) =>
      /\b(para|pra|pro|p\/|to|hacia|al|ao|voy a|vou pra|vou para|vou pro|ir para|ir a)\s+(o\s+|a\s+)?$/.test(before(h));
    const isDestCue = (h: PlaceHit) =>
      !isStrongOrigin(h) && !immediateOriginPrep(h) && (/\b(vou pro|vou pra|vou para|ir para|ir pro|ir a|destino|destination|para|pra|pro|p\/|to|hacia|voy a|quiero ir a|hotel em|hotel en|hotel in|em|en|in|a|al|chegar no|chegar na|chegar em|chego no|chego na|arriving in|arrive in|llegar a|llego a|no|na)\s*$/.test(before(h))
      || /\b(vou|destino|destination|hacia|voy|hotel)\b[^.,;]{0,18}$/.test(before(h)));
    // Seta / "X" separador: primeiro origem, segundo destino.
    const arrowBetween = (a: PlaceHit, b: PlaceHit) => /(->|→| x | \/ )/.test(norm.slice(a.end, b.index));
    let origin: MiaPlace | undefined, destination: MiaPlace | undefined;

    if (multipleDest) {
      // "Estou entre A ou B, saindo de C": destino ambíguo, não escolhe.
      const originHit = places.find((h) => isOriginCue(h) && !isDestCue(h)) ?? places[places.length - 1];
      origin = originHit.place;
      const options = places.filter((h) => h !== originHit).map((h) => h.place);
      state.destination = undefined;
      state.destinationOptions = options;
      state.conflicts = [...new Set([...(state.conflicts ?? []), "multiple_destinations"])];
      mark("destination");
    } else {
      for (let i = 0; i < places.length; i++) {
        const h = places[i];
        const prev = places[i - 1];
        if (prev && arrowBetween(prev, h) && !destination) {
          if (!origin) origin = prev.place;
          destination = h.place;
          continue;
        }
        if (!origin && immediateOriginPrep(h) && !immediateDestPrep(h)) origin = h.place;
        else if (!destination && immediateDestPrep(h)) destination = h.place;
        else if (!origin && isOriginCue(h) && !isDestCue(h)) origin = h.place;
        else if (!destination && isDestCue(h)) destination = h.place;
      }
      const rest = places.filter((h) => h.place !== origin && h.place !== destination);
      if (!origin && !destination && rest.length >= 2) { origin = rest[0].place; destination = rest[1].place; }
      else if (!destination && rest.length) {
        // Um lugar só sem pista, ou o que sobrou: destino (correção incl.).
        destination = rest.find((h) => h.place.airport !== origin?.airport)?.place
          ?? (rest.length === 1 && !origin ? rest[0].place : undefined);
        if (destination && origin && destination.airport === origin.airport && places.length >= 2) {
          // Origem = destino ditos os dois: mantém os dois p/ clarificar.
          destination = places[places.length - 1].place;
        }
      } else if (!origin && rest.length && destination) {
        const cand = rest.find((h) => h.place.airport !== destination!.airport)
          ?? (places.length >= 2 ? rest[0] : undefined);
        if (cand && (isOriginCue(cand) || cand.index < (places.find((p) => p.place === destination)?.index ?? Infinity))) origin = cand.place;
      }
      if (destination) {
        state.conflicts = (state.conflicts ?? []).filter((c) => c !== "multiple_destinations");
        state.destinationOptions = undefined;
      }
    }
    // Multi-trecho estrutural: segmentos encadeados vencem; senão a
    // cadeia ordenada de >=3 lugares distintos com sinal amplo
    // (sequência, ordinais, ou 2+ datas sem volta). Repetição posterior
    // da origem ("a saída aqui de Newark vai ser dia 25") é referência,
    // não perna de volta. Produto não-voo não vira pernas.
    const chain: PlaceHit[] = [];
    for (const h of places) if (!chain.some((c) => c.place.airport === h.place.airport)) chain.push(h);
    const flightish = ["flight_search", "price_question", "unknown", "greeting"].includes(state.intent);
    const dateCount = miaExtractDates(norm, now, lang).length;
    const chained = miaChainedSegments(miaRouteSegments(norm, places));
    const allSegs = miaRouteSegments(norm, places);
    // Segmentos explícitos NÃO encadeados contradizem a cadeia
    // ("Newark->Rio ou São Paulo->Curitiba"): não inventa pernas.
    const contradictory = allSegs.length >= 2 && chained.length < 2;
    const priorLegAirports = new Set((prior?.legs ?? []).flatMap((l) => [l.origin.airport, l.destination.airport]));
    // Open-jaw: ida A->B e volta C->A dita com verbo de volta
    // ("voltar de Madri pra Newark") são duas pernas, não ida e
    // volta pra B (vigia 18/dez 08h: Madri sumia do resumo/link).
    const openJawSegs = (() => {
      if (allSegs.length < 2) return null;
      const first = allSegs[0], last = allSegs[allSegs.length - 1];
      if (last.destination.airport !== first.origin.airport) return null;
      if (last.origin.airport === first.destination.airport) return null;
      const beforeLast = norm.slice(Math.max(0, last.start - 40), last.start);
      if (!RETURN_WORD.test(beforeLast)) return null;
      return [first, last];
    })();
    if (!multipleDest && flightish && openJawSegs) {
      state.legs = openJawSegs.map((sg) => ({ origin: sg.origin, destination: sg.destination }));
      legSegments = openJawSegs;
      origin = state.legs[0].origin;
      destination = state.legs[0].destination;
      mark("legs");
    } else if (!multipleDest && flightish && chained.length >= 2) {
      state.legs = chained.map((s) => ({ origin: s.origin, destination: s.destination }));
      legSegments = chained;
      origin = state.legs[0].origin;
      destination = state.legs[0].destination;
      mark("legs");
    } else if (!multipleDest && flightish && !contradictory && chain.length >= 3
        && miaMultiLegSignal(norm, places, dateCount)) {
      const legs: MiaLeg[] = [];
      for (let i = 0; i + 1 < chain.length; i++)
        legs.push({ origin: chain[i].place, destination: chain[i + 1].place });
      state.legs = legs;
      origin = legs[0].origin;
      destination = legs[0].destination;
      mark("legs");
    } else if (prior?.legs?.length && places.length && places.every((h) => priorLegAirports.has(h.place.airport))) {
      // Turno seguinte só repete cidades das pernas ("rio e curitiba"):
      // não sobrescreve origem/destino nem apaga as pernas.
      origin = prior.origin; destination = prior.destination;
      state.legs = prior.legs;
    }
    if (origin) { state.origin = origin; mark("origin"); state.assumed = state.assumed.filter((a) => a !== "origin"); }
    if (destination) { state.destination = destination; mark("destination"); }
  }

  /* Tipo de viagem — negação primeiro ("não quero volta" ≠ ida e volta) */
  const oneWay = ONE_WAY_PHRASE.test(norm) || !!state.legs?.length;
  const roundTrip = ROUND_TRIP_PHRASE.test(norm);

  /* Datas: ida/volta pelo marcador mais próximo; substituída fora. */
  const isSupersededDate = (d: MiaDateHit) =>
    /\b(em vez|en vez|instead|ao inves)\s+(de|do|da|del|of)\b[^.,;]{0,14}$/.test(norm.slice(Math.max(0, d.index - 40), d.index));
  const dates = miaExtractDates(norm, now, lang).filter((d) => !isSupersededDate(d));
  let departMentioned = false, returnMentioned = false;
  if (dates.length) {
    let depart: MiaDateHit | undefined, ret: MiaDateHit | undefined;
    for (const d of dates) {
      const ctx = miaBlankOneWay(norm.slice(Math.max(0, d.index - 64), d.index));
      const lastReturn = Math.max(...[...ctx.matchAll(RETURN_MARKER)].map((m) => m.index!), -1);
      const lastDepart = Math.max(...[...ctx.matchAll(DEPART_MARKER)].map((m) => m.index!), -1);
      const rangeSecond = depart !== undefined && /\b(a|al|to|ate|hasta)\s*$/.test(ctx.trimEnd() + " ")
        && d.index - depart.end < 40;
      if ((lastReturn > lastDepart && lastReturn >= 0 && !ret) || (rangeSecond && !ret)) ret = d;
      else if (!depart) depart = d;
      else if (!ret) ret = d;
    }
    if (depart) { state.departDate = depart.date; departMentioned = true; mark("departDate"); }
    if (ret) {
      state.returnDate = ret.date; returnMentioned = true; mark("returnDate");
      if (!oneWay && state.intent !== "hotel") { state.tripType = "round-trip"; mark("tripType"); }
    }
  }
  // Datas das pernas: cada perna com a SUA data explícita (span do
  // segmento ou ordem textual); "N dias depois" só preenche perna sem
  // data dita, NÃO é estadia/volta. A 2ª data dita NÃO é volta quando
  // pertence a uma perna; volta marcada ("volta dia 30") fica e o
  // fiscal clarifica em vez de buscar.
  if (state.legs?.length && dates.length) {
    state.legs = miaAssignLegDates(state.legs, legSegments, dates, norm);
    if (state.legs[0].date) { state.departDate = state.legs[0].date; mark("departDate"); }
    // Volta marcada dita além das pernas ("...e volta dia 30") não some:
    // vira returnDate e a decisão clarifica em vez de buscar só ida.
    const retMarked = dates.find((d) => miaDateReturnMarked(norm, d)
      && !state.legs!.some((l) => l.date === d.date));
    if (retMarked) { state.returnDate = retMarked.date; returnMentioned = true; mark("returnDate"); }
    else if (state.returnDate && state.legs.some((l, i) => i > 0 && l.date === state.returnDate)) {
      state.returnDate = undefined;
      returnMentioned = false;
    }
  }
  // Duração de estadia define a volta a partir da ida (dita ou lembrada).
  const stay = state.legs?.length ? undefined : extractStayNights(norm);
  if (stay !== undefined && !returnMentioned) {
    const base = state.departDate;
    if (base && !oneWay) {
      state.returnDate = addDaysTo(base, stay);
      returnMentioned = true; mark("returnDate");
      if (state.intent !== "hotel") { state.tripType = "round-trip"; mark("tripType"); }
    }
  }
  // Ida e volta no MESMO dia: volta = ida, nunca data inventada
  // (vigia 18/dez 06h).
  if (!oneWay && state.departDate
      && /\b(mesmo dia|same day|mismo dia|volta no mesmo dia|back the same day|regreso el mismo dia)\b/.test(norm)) {
    state.returnDate = state.departDate; returnMentioned = true;
    state.tripType = "round-trip"; mark("returnDate"); mark("tripType");
  }
  /* Janela de mês sem dia + duração solta ("10 dias lá em janeiro"):
   * fato dito, nunca pergunta de data do zero nem data inventada.
   * Período da festa ("semana/antes/depois do Natal", "week of
   * Christmas") é janela de dezembro — dia exato é perguntado, nunca
   * 25/dez presumido (vigia 22/dez/2026). */
  const holidayPeriod = [...norm.matchAll(/\bnatal\b/g)].some((m) => miaNatalRole(norm, m.index!) === "holiday_period")
    || [...norm.matchAll(/\b(christmas|navidad)\b/g)].some((m) => miaHolidayWordRole(norm, m.index!) === "holiday_period");
  if (holidayPeriod && !state.departDate) {
    const a = agencyParts(now);
    const y = a.m === 12 && a.d > 25 ? a.y + 1 : a.y;
    state.travelMonth = `${y}-12`; mark("travelMonth");
  }
  if (!state.departDate && !state.travelMonth) {
    const mm = norm.match(new RegExp(`\\b(?:em|in|en|para|pra|no mes de|in the month of|en el mes de)\\s+(${MONTH_RE})\\b`));
    if (mm) {
      const mo = MONTHS[mm[1]];
      const a = agencyParts(now); const y = mo < a.m ? a.y + 1 : a.y;
      state.travelMonth = `${y}-${String(mo).padStart(2, "0")}`; mark("travelMonth");
    } else if (/\b(mes que vem|next month|el mes que viene|mes que viene|proximo mes|mes siguiente)\b/.test(norm)) {
      // "mês que vem" é janela do mês seguinte, não dia exato
      // (vigia 18/dez 06h: inventava 17/jan = hoje+30).
      const a = agencyParts(now); const d = new Date(Date.UTC(a.y, a.m, 1));
      state.travelMonth = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      mark("travelMonth");
    }
  }
  if (state.stayDays === undefined && !state.legs?.length) {
    for (const m of norm.matchAll(new RegExp(`\\b${NUM_RE}\\s+(?:dias|days)\\b`, "g"))) {
      const before = norm.slice(Math.max(0, m.index! - 16), m.index!);
      const after = norm.slice(m.index! + m[0].length, m.index! + m[0].length + 10);
      if (/\b(daqui a|dentro de|in|en|em)\s*$/.test(before)) continue; // "daqui a 10 dias" = ida
      // "flexível 3 dias"/"plus or minus 3 days" é janela, não estadia.
      if (/(flexivel|flexiveis|flexible|flexibles|por volta|around|mais ou menos|plus or minus|mas o menos)\b[^.,;]{0,18}$/.test(norm.slice(Math.max(0, m.index! - 32), m.index!))) continue;
      if (/^\s+(depois|despues|later)\b/.test(after)) continue; // trecho seguinte
      state.stayDays = numVal(m[1]); mark("stayDays"); break;
    }
    if (state.stayDays !== undefined && state.departDate && !state.returnDate && !oneWay && state.intent !== "hotel") {
      state.returnDate = addDaysTo(state.departDate, state.stayDays);
      state.tripType = "round-trip"; mark("returnDate"); mark("tripType");
    }
    if (state.stayDays !== undefined && state.travelMonth && !oneWay && state.intent !== "cruise") {
      state.tripType = "round-trip"; mark("tripType");
    }
  }
  const region = norm.match(/\b(caribe|caribbean|bahamas|mediterraneo|mediterranean|alaska|europa|europe|hawaii|havai)\b/);
  if (region && (state.intent === "cruise" || state.intent === "tour" || state.intent === "package"
      || state.intent === "insurance" || state.intent === "transfer")) {
    state.productRegion = region[1]; mark("productRegion");
  }
  if (oneWay) {
    state.tripType = "one-way"; mark("tripType");
    // Só-ida SEM data de volta neste turno limpa a volta lembrada
    // (correção). Só-ida COM volta dita é conflito p/ clarificar.
    if (!returnMentioned) state.returnDate = undefined;
  } else if (roundTrip) { state.tripType = "round-trip"; mark("tripType"); }

  /* Fronteira de contexto (vigia 21/dez/2026 10:03 + 20:03): contexto
     só vale DENTRO do mesmo pedido. Destino novo dito sem correção
     ("na verdade muda pra…") nem referência ("mesma data/o resto
     igual") é pedido novo — com ou sem data nova: origem, datas,
     passageiros, cabine, bagagem e condições do pedido anterior que
     NÃO foram ditos neste turno não herdam em silêncio (casos: EN
     "fly to Lisbon in first class" herdava NAT/data/4; "Agora quero
     ir pra Orlando" herdava data/volta/4/executiva/mala). Destino
     igual reapresentado com data nova depois de um pedido já
     completo também é pedido novo ("passar o Natal em Orlando" após
     NAT→MCO p/ 4 virava NAT→MCO herdando os 4); com o pedido ainda
     incompleto, repetir destino+data é preenchimento e mantém.
     Condição da PESSOA (cadeira de rodas, pet, gestante, refeição,
     parcelado) atravessa; o resto é perguntado ou padrão declarado. */
  const priorComplete = !!(effectivePrior?.origin && effectivePrior?.destination
    && effectivePrior?.departDate);
  const newDestination = !!(
    effectivePrior?.destination && mentioned.includes("destination")
    && state.destination
    && state.destination.airport !== effectivePrior.destination.airport);
  // Mesmo destino reapresentado como pedido inteiro ("Quero ir pra
  // Orlando", "Oi, quero uma viagem pra Orlando") depois de um pedido
  // já completo também é contexto novo (vigia 22/dez/2026: buscava
  // com data/volta/4 passageiros da conversa anterior sem dizer).
  // Fragmento de continuação ("E Orlando?", "E em primeira classe?",
  // "Orlando de novo") continua o mesmo pedido, com o resumo visível.
  const restatedFullRequest = !!(
    priorComplete && mentioned.includes("destination") && state.destination
    && state.destination.airport === effectivePrior!.destination!.airport
    && !departMentioned
    && (/\b(quero|queria|preciso|gostaria|voo|voos|passagem|passagens|viagem|viajar|want|need|flight|flights|trip|travel|fly|quiero|necesito|vuelo|vuelos|viaje)\b/.test(norm)
      || /^(oi|ola|hello|hi|hey|hola|bom dia|boa tarde|boa noite|good morning|good afternoon|buenos dias|buenas)\b/.test(norm))
    && !/\b(de novo|again|otra vez|mesmo destino|same destination|mismo destino)\b/.test(norm));
  const restatedRequest = !!(
    priorComplete && mentioned.includes("destination") && state.destination
    && state.destination.airport === effectivePrior!.destination!.airport
    && (departMentioned || restatedFullRequest));
  if (
    (newDestination || restatedRequest)
    && !mentioned.includes("reference")
    && !mentioned.includes("correction")
    && !state.memoryRecall
  ) {
    const PERSON_CONDITIONS = ["wheelchair", "pet", "pregnant", "vegetarian_meal", "installments"];
    state.conditions = state.conditions.filter((c) => PERSON_CONDITIONS.includes(c));
    state.adults = undefined;
    state.children = undefined;
    state.infants = undefined;
    state.childAges = undefined;
    state.unaccompaniedMinor = undefined;
    if (!mentioned.includes("origin") && !mentioned.includes("legs")) state.origin = undefined;
    if (!departMentioned) state.departDate = undefined;
    if (!returnMentioned) state.returnDate = undefined;
    if (!mentioned.includes("tripType") && !returnMentioned) state.tripType = undefined;
    if (!mentioned.includes("travelMonth")) state.travelMonth = undefined;
    if (!mentioned.includes("stayDays")) state.stayDays = undefined;
    if (!mentioned.includes("legs")) state.legs = undefined;
    state.baggage = undefined;
    state.cabin = undefined;
    state.cabinStated = undefined;
    state.rooms = undefined;
    state.budgetUsd = undefined;
    state.flexibleDates = undefined;
    state.flexibleDays = undefined;
    state.airline = undefined;
    state.avoidAirline = undefined;
    state.layoverCity = undefined;
    state.departAfter = undefined;
    state.arriveBefore = undefined;
    state.productRegion = undefined;
    state.assumed = [];
    mark("newTrip");
  }

  /* Passageiros */
  const adults = countBefore(norm, "adultos?|adults?");
  const children = countBefore(norm, "criancas?|child|children|kids?|ninos?|menores?");
  const infants = countBefore(norm, "bebes?|infants?|babies|baby|lap infants?");
  const people = countBefore(norm, "passageiros?|pessoas?|passengers?|people|person|pasajeros?|personas?|hospedes|huespedes|guests?");
  if (adults !== undefined) { state.adults = adults; mark("adults"); }
  if (children !== undefined) { state.children = children; mark("children"); }
  if (infants !== undefined) { state.infants = infants; mark("infants"); }
  if (people !== undefined && adults === undefined) { state.adults = people; mark("adults"); }
  const somos = norm.match(new RegExp(`\\b(somos|we are|we're)\\s+${NUM_RE}\\b(?!\\s+(?:adultos?|adults?|criancas?|children|ninos?|bebes?|infants?|matrimonio|casal|pareja|couple))`));
  if (somos && adults === undefined && people === undefined) { state.adults = numVal(somos[2]); mark("adults"); }
  // "eu e mais dois" / "eu e mais 2 pessoas" / "me and two others" /
  // "yo y dos mas" = eu + N (vigia 17/dez 22h: virava 1 ou 2 adultos).
  const euMais = norm.match(new RegExp(`\\b(?:eu|yo)\\s+e\\s+mais\\s+${NUM_RE}\\b`))
    ?? norm.match(new RegExp(`\\bme and\\s+${NUM_RE}\\s+(?:others|more)\\b`))
    ?? norm.match(new RegExp(`\\byo y\\s+${NUM_RE}\\s+mas\\b`));
  if (euMais && adults === undefined) { state.adults = 1 + numVal(euMais[1]); mark("adults"); }
  // Casal dito como unidade = 2 adultos ("casal", "una pareja",
  // "a couple" viravam 1 adulto assumido — vigia 17/dez 22h).
  if (state.adults === undefined && adults === undefined
      && /\b(casal|una pareja|a couple|couple|matrimonio|esposos|married couple|husband and wife|marido e mulher|esposo e esposa|novios|namorados|lua de mel|honeymoon|luna de miel)\b/.test(norm)) { state.adults = 2; mark("adults"); }
  // Unidade de grupo multiplicada: "somos dos parejas" / "2 casais" /
  // "three couples" = N×2 adultos (vigia 18/dez 02h: virava 1 adulto).
  const groupUnit = norm.match(new RegExp(`\\b${NUM_RE}\\s+(casais|parejas|couples)\\b`));
  if (groupUnit && adults === undefined && people === undefined) { state.adults = numVal(groupUnit[1]) * 2; mark("adults"); }
  // Tamanho de grupo dito: "family of five" / "família de 5" /
  // "grupo de seis" / "party of four" = total de pessoas; criança/bebê
  // já contado sai do total de adultos.
  const groupSize = norm.match(new RegExp(`\\b(?:family|familia|grupo|group|party|turma|galera)\\s+(?:of|de)\\s+${NUM_RE}\\b`))
    ?? norm.match(new RegExp(`\\b${NUM_RE}\\s+(?:amigos|amigas|friends)\\b`));
  if (groupSize && adults === undefined && people === undefined) {
    state.adults = Math.max(1, numVal(groupSize[1]) - (state.children ?? 0) - (state.infants ?? 0));
    mark("adults");
  }
  // Passagens contadas são passageiros: "duas passagens" / "2 tickets"
  // / "dos pasajes" (vigia 18/dez 10h: virava 1 adulto assumido).
  const ticketCount = norm.match(new RegExp(`\\b${NUM_RE}\\s+(?:passagens|passagem|tickets|pasajes|boletos)\\b`));
  if (ticketCount && adults === undefined && people === undefined) { state.adults = numVal(ticketCount[1]); mark("adults"); }
  // Enumeração de parentes adultos com o falante: "somos eu, minha mãe
  // e meu pai" / "viajo com minha mãe e meu irmão" / "me, my mom and
  // my dad" = 1 + parentes citados (vigia 18/dez 02h: virava 1).
  if (state.adults === undefined && adults === undefined) {
    const kin = [...norm.matchAll(/\b(?:minha|meu|mi|my)\s+(mae|pai|irmao|irma|madre|padre|hermano|hermana|mother|father|brother|sister|mom|dad|avo|abuela|abuelo|grandmother|grandfather)\b/g)];
    if (kin.length && /\b(eu|yo|me|i)\b/.test(norm.slice(0, kin[0].index! + 1))
        || kin.length && /\b(com|con|with)\s+(?:minha|meu|mi|my)\b/.test(norm)) {
      state.adults = 1 + kin.length; mark("adults");
    }
  }
  // Idoso dito como passageiro soma: "2 adultos e um idoso" = 3
  // (vigia 18/dez 06h: o idoso sumia e o resumo dizia 2 pessoas).
  // "2 adultos idosos" é adjetivo, não soma.
  const seniorPax = norm.match(new RegExp(`\\b(?:e|and|y|com|con|with|mais|plus)\\s+${NUM_RE}\\s+(?:idosos?|idosas?|elderly|senior citizens?|adultos? mayores?)\\b`))
    ?? (adults === undefined ? norm.match(new RegExp(`\\b${NUM_RE}\\s+(?:idosos|idosas)\\b`)) : null);
  if (seniorPax) { state.adults = (state.adults ?? 0) + numVal(seniorPax[1]); mark("adults"); }
  // Criança viajando sozinha (menor desacompanhado): o "sozinha" é
  // dela, não do falante — nunca inventar 1 adulto acompanhante
  // (vigia 18/dez 08h: "minha filha de 10 anos vai viajar sozinha"
  // virava 1 adulto + 1 criança buscável).
  const unaccompanied = /\b(menor desacompanhado|menor desacompanhada|unaccompanied minor|menor sin acompanante|menor no acompanado)\b/.test(norm)
    || /\b(filha|filho|crianca|menina|menino|daughter|son|child|kid|hija|hijo|nina|nino)\b[^.]{0,48}\b(sozinha|sozinho|alone|unaccompanied|sola|solo)\b/.test(norm)
    || /\b(sozinha|sozinho|alone|sola|solo)\b[^.]{0,32}\b(filha|filho|crianca|daughter|son|child|hija|hijo)\b/.test(norm);
  if (unaccompanied) { state.unaccompaniedMinor = true; mark("unaccompaniedMinor"); }
  if (!unaccompanied && /\b(sozinho|sozinha|alone|solo yo|voy solo|voy sola|just me|so eu)\b/.test(norm) && adults === undefined) { state.adults = 1; mark("adults"); }
  // Adicionar cônjuge / mais uma pessoa soma +1 adulto ao estado.
  if (/\b(adiciona|adicionar|agrega|agregar|inclui|incluir|add|include|suma)\b[^.]{0,24}\b(esposa|esposo|wife|husband|marido|mulher|companheiro|companheira|partner|pareja)\b/.test(norm)
      || /\b(mais uma pessoa|one more person|una persona mas|mais um adulto|one more adult|un adulto mas)\b/.test(norm)) {
    state.adults = (state.adults ?? 1) + 1; mark("adults");
  }
  if (state.adults !== undefined) state.assumed = state.assumed.filter((a) => a !== "adults");
  const ages: number[] = [];
  for (const m of norm.matchAll(/\b(?:crianca|child|nino|nina|filho|filha|son|daughter|hijo|hija|adolescente|teenager|teen|jovem|joven)\s+(?:de\s+)?(\d{1,2})\s+(?:anos|years|anos de edad)\b/g)) ages.push(+m[1]);
  for (const m of norm.matchAll(/\b(\d{1,2})[ -]year[ -]old\s+(?:child|kid|son|daughter)\b/g)) ages.push(+m[1]);
  // Criança dita só pela idade: "2 adultos e um de 5 anos" / "one aged
  // 5" / "uno de 5 años" (vigia 18/dez 10h: a criança sumia do resumo).
  for (const m of norm.matchAll(/\b(?:um|uma|one|un|una)\s+(?:de|aged|age)\s+(\d{1,2})\s+(?:anos|years)\b/g))
    if (+m[1] <= 17) ages.push(+m[1]);
  // Lista de idades no plural: "crianças de 3 e 7 anos", "filhos de 3
  // e 7", "kids ages 3 and 7", "niños de 3 y 7 años" — as crianças
  // sumiam do resumo (vigia 17/dez 22h). Idade de criança: 0–17.
  for (const m of norm.matchAll(/\b(?:criancas|children|kids|ninos|ninas|filhos|filhas|hijos|hijas|sons|daughters|adolescentes|teenagers|teens|jovens|jovenes)\s+(?:de\s+|ages?\s+|aged\s+)?(\d{1,2})\s*(?:,|e|y|and)\s*(\d{1,2})(?:\s+(?:anos|years))?\b/g)) {
    if (+m[1] <= 17 && +m[2] <= 17) ages.push(+m[1], +m[2]);
  }
  // Gêmeos/trigêmeos são contagem: "casal com gêmeos de 4 anos" /
  // "gemelos de 4" / "twins age 4" = 2 crianças (vigia 18/dez 02h:
  // os gêmeos sumiam do hotel). Idade dita vale pros dois.
  const twins = norm.match(/\b(gemeos|gemeas|gemelos|gemelas|twins)\b(?:\s+(?:de|age|aged)\s+(\d{1,2}))?/)
    ?? norm.match(/\b(trigemeos|trillizos|triplets)\b(?:\s+(?:de|age|aged)\s+(\d{1,2}))?/);
  if (twins) {
    const n = /trigemeos|trillizos|triplets/.test(twins[1]) ? 3 : 2;
    if (state.children === undefined) { state.children = n; mark("children"); }
    if (twins[2] && +twins[2] <= 17 && !ages.length) ages.push(...Array(n).fill(+twins[2]));
  }
  if (ages.length) {
    // Faixa etária de companhia: 12+ paga adulto, 2–11 criança, <2 bebê
    // (vigia 18/dez 04h: "criança de 12"/"15-year-old son" caíam em
    // clarificação em loop e adolescentes sumiam do resumo).
    const childBand = ages.filter((a) => a >= 2 && a <= 11);
    const adultBand = ages.filter((a) => a >= 12).length;
    const infantBand = ages.filter((a) => a < 2).length;
    state.childAges = childBand;
    if (state.children === undefined || children === undefined) state.children = childBand.length;
    else state.children = Math.max(childBand.length, state.children - adultBand - infantBand);
    if (adultBand) {
      const speaker = /\b(eu|yo|me|i|mim)\b/.test(norm) && adults === undefined && state.adults === undefined;
      state.adults = (state.adults ?? (speaker ? 1 : 0)) + adultBand;
      mark("adults");
      state.assumed = state.assumed.filter((a) => a !== "adults");
    }
    if (infantBand) { state.infants = (state.infants ?? 0) + infantBand; mark("infants"); }
    mark("childAges");
  }
  // Artigo + criança/bebê sem número ("a baby", "um bebê de colo",
  // "a lap infant") conta 1.
  if (state.infants === undefined && (/\b(a|an|um|uma|un|una)\s+(lap infant|baby|bebe|infant)\b/.test(norm)
      || /\b(bebe de colo|bebe no colo|bebê de colo|lap baby|lap infant|bebe en brazos|baby on (my )?lap|infant on lap)\b/.test(norm))) { state.infants = 1; mark("infants"); }
  if (state.children === undefined && /\b(a|an|um|uma|un|una)\s+(child|crianca|nino|nina)\b/.test(norm)) { state.children = 1; mark("children"); }
  // Enumeração eu + cônjuge ("pra mim e minha esposa", "eu e meu
  // marido", "me and my wife", "yo y mi esposa") = 2 adultos, se o
  // número de adultos não foi dito de outro jeito.
  if (state.adults === undefined
      && (/\b(eu|mim|me|yo|i)\b[^.]{0,30}\b(esposa|esposo|marido|mulher|wife|husband)\b/.test(norm)
        || /\b(esposa|esposo|marido|mulher|wife|husband)\b[^.]{0,20}\b(e eu|and i|y yo)\b/.test(norm))) {
    state.adults = 2; mark("adults");
    state.assumed = state.assumed.filter((a) => a !== "adults");
  }

  // Composição dita vence herança (vigia 18/dez 16h): "só eu" é sozinho
  // de verdade — criança/bebê de conversa anterior não entra. Na troca
  // de produto, composição dita neste turno ("pra 2 adultos") sem
  // criança/bebê dito é a composição inteira do novo produto; no mesmo
  // produto, responder só os adultos mantém a criança já dita.
  const aloneSaid = !unaccompanied
    && /\b(sozinho|sozinha|alone|solo yo|voy solo|voy sola|just me|so eu)\b/.test(norm);
  const childMentioned = children !== undefined || infants !== undefined || ages.length > 0
    || /\b(criancas?|child|children|kids?|ninos?|ninas?|bebes?|baby|babies|infants?|filhos?|filhas?|hijos?|hijas?|menores?)\b/.test(norm);
  const partySaid = adults !== undefined || people !== undefined || !!somos || !!euMais
    || !!groupSize || !!ticketCount || !!groupUnit || aloneSaid;
  if (!childMentioned && (aloneSaid || (productSwitched && partySaid))) {
    if (state.children !== undefined || state.infants !== undefined || state.childAges?.length) {
      state.children = undefined; state.infants = undefined; state.childAges = undefined;
      mark("children");
      // "grupo de 4" no produto novo é total de 4, sem descontar a
      // criança herdada que acabou de sair.
      if (groupSize && adults === undefined && people === undefined)
        state.adults = Math.max(1, numVal(groupSize[1]));
    }
  }

  const rooms = countBefore(norm, "quartos?|rooms?|habitaciones|cuartos?");
  if (rooms !== undefined) { state.rooms = rooms; mark("rooms"); }

  /* Bagagem / cabine / orçamento / flexível / condições */
  const bag: MiaBaggage = { ...(state.baggage ?? {}) };
  let bagTouched = false;
  const checked = countBefore(norm, "malas? despachadas?|checked bags?|checked luggage|maletas? facturadas?|equipajes? facturados?");
  if (checked !== undefined) { bag.checked = checked; bagTouched = true; }
  else if (/\b(mala despachada|malas despachadas|checked bag|checked bags|checked luggage|bagagem despachada|equipaje facturado|maleta facturada|with a checked|with checked)\b/.test(norm)
      || /\b(com|con) (uma |una |a )?(mala|maleta)\b(?!\s+de\s+(mao|mano))/.test(norm)
      || /\b(uma|una) despachada\b/.test(norm)) {
    bag.checked = Math.max(1, bag.checked ?? 0); bagTouched = true;
  }
  if (/\b(so|somente|apenas|solo|only|just|solamente)\b[^.,;]{0,14}\b(mala de mao|bagagem de mao|carry on|equipaje de mano|mochila|backpack)\b/.test(norm)
      || /\b(carry on only|hand luggage only|sem mala despachada|sem bagagem despachada|no checked bag|sin maleta facturada|sin equipaje facturado)\b/.test(norm)) {
    bag.carryOnOnly = true; bag.checked = 0; bagTouched = true;
  }
  if (/\b(sem mala|sem bagagem|no bags|sin equipaje|sin maleta)\b(?!\s+despachada|\s+facturada|\s+facturado)/.test(norm)) { bag.none = true; bag.checked = 0; bagTouched = true; }
  if (/\b(carry ?on|cary|bagagem de mao|mala de mao|equipaje de mano|hand luggage)\b/.test(norm)) { bag.carryOn = Math.max(1, bag.carryOn ?? 0); bagTouched = true; }
  if (/\b(mochila|backpack)\b/.test(norm)) { bag.backpack = true; bagTouched = true; }
  const plainBagM = norm.match(new RegExp(`\\b${NUM_RE}\\s+(?:malas?|maletas?|bags?)(?!\\s+de\\s+(?:mao|mano))\\b`));
  const plainBag = plainBagM ? numVal(plainBagM[1]) : undefined;
  if (plainBag !== undefined && bag.checked === undefined && !bag.carryOnOnly) { bag.checked = plainBag; bagTouched = true; }
  // Mala POR PESSOA multiplica pelos adultos: "two checked bags each,
  // 2 adults" / "2 malas despachadas cada um" = total dito × adultos
  // (vigia 18/dez 02h: o resumo dizia metade das malas).
  if (bag.checked && (state.adults ?? 1) > 1
      && /\b(malas?|maletas?|bags?|luggage|equipaje)\b[^.,;]{0,24}\b(each|cada um|cada uno|cada una|por pessoa|por persona|per person)\b/.test(norm)) {
    bag.checked = bag.checked * (state.adults ?? 1); bagTouched = true;
  }
  if (bagTouched) { state.baggage = bag; mark("baggage"); }

  if (/\b(economica premium|premium economy|clase economica premium|premium)\b/.test(norm) && /\b(economica|economy|premium)\b/.test(norm)
      && /\b(economica premium|premium economy|turista premium|premium turista|clase premium)\b/.test(norm)) { state.cabin = "premium_economy"; state.cabinStated = true; mark("cabin"); }
  else if (/\b(executiva|executivo|business class|business|clase ejecutiva|ejecutiva)\b/.test(norm)) { state.cabin = "business"; state.cabinStated = true; mark("cabin"); }
  else if (/\b(primeira classe|first class|primera clase)\b/.test(norm)) { state.cabin = "first"; state.cabinStated = true; mark("cabin"); }
  else if (/\b(economica|economy|clase economica)\b/.test(norm)) { state.cabin = "economy"; state.cabinStated = true; mark("cabin"); }

  const budget = extractBudget(norm);
  if (budget !== undefined) { state.budgetUsd = budget; mark("budget"); }

  const flexDaysM = norm.match(/\b(?:flexivel|flexiveis|flexible|flexibles|mais ou menos|plus or minus|mas o menos)\b[^.,;]{0,18}?\b(\d{1,2})\s+(?:dias|days)\b/)
    ?? norm.match(/\b(\d{1,2})\s+(?:dias|days)\b[^.,;]{0,18}?\b(?:flexivel|flexible|flexibles)\b/);
  if (flexDaysM) { state.flexibleDays = +flexDaysM[1]; mark("flexibleDays"); }
  if (/\b(flexivel|flexiveis|flexible|flexibles|datas flexiveis|fechas flexibles|flexible dates)\b/.test(norm)
      || /\b(por volta de|alrededor de|alrededor del|around|cerca de)\b[^.,;]{0,24}\b\d{1,2}\b/.test(norm)
      || /\b(mover|mudar|shift|shifting|move|moving|cambiar|trocar)\b[^.]{0,30}\b(um ou dois dias|uno o dos dias|a day or two|one or two days|um dia ou dois|un dia o dos)\b/.test(norm)
      || /\b(um ou dois dias|uno o dos dias|a day or two)\b[^.]{0,30}\b(barato|cheaper|mas barato|mais barato|aceito|fine|ok)\b/.test(norm)
      || /\b(posso mudar|pode mudar|can shift|puedo cambiar)\b[^.]{0,20}\b(data|date|fecha|dia)\b/.test(norm)) {
    state.flexibleDates = true;
    if (!state.conditions.includes("flexible_dates")) state.conditions.push("flexible_dates");
    mark("flexibleDates");
  }

  // Preferência/negação vencem a condição dura (vigia 18/dez 08h):
  // "prefiro direto mas aceito uma escala" não é voo direto,
  // "sem escala longa" aceita escala curta, "não quero sair de
  // madrugada" não é voo noturno.
  const preferNonstop = /\b(prefiro|prefere|prefer|prefiero|preferencia|preference)\b[^.,;]{0,28}\b(direto|nonstop|sin escalas|directo)\b/.test(norm)
    || /\b(direto|nonstop)\b[^.,;]{0,28}\b(aceito|aceita|ok|fine|pero acepto|but)\b[^.,;]{0,20}\b(escala|layover|conexion)\b/.test(norm);
  const shortLayover = /\b(sem|sin|no)\s+(escala|conexion|layover|stopover)\s+(longa|larga|long)\b/.test(norm)
    || /\b(escala|conexao|conexion|layover|stopover)\s+(curta|corta|short)\b/.test(norm)
    || /\b(no maximo|maximo|at most|under|hasta|max)\s+\d{1,2}\s*(horas|hours|h)\b[^.,;]{0,20}\b(conexao|conexion|escala|layover)\b/.test(norm)
    || /\b(conexao|conexion|escala|layover)\b[^.,;]{0,20}\b(no maximo|at most|under|hasta|max)\s+\d{1,2}\s*(horas|hours|h)\b/.test(norm);
  const noEarly = /\b(nao|no|not|nunca|sem|sin|never)\b[^.,;]{0,28}\b(madrugada|early morning)\b/.test(norm);
  const conds: Array<[RegExp, string]> = [
    [/\b(mais barato|menor preco|cheapest|mas barato|barato|cheap)\b/, "cheapest"],
    [/\b(reembolsavel|refundable|reembolsable)\b/, "refundable"],
    [/\b(alteravel|changeable|modificable|sem multa|no change fee|sin multa)\b/, "changeable"],
    [/\b(de manha|morning flight|por la manana|in the morning|arriving in the morning|chegando de manha|llegando por la manana)\b/, "morning"],
    [/\b(a tarde|de tarde|afternoon|por la tarde|chegando a tarde|arriving in the afternoon)\b/, "afternoon"],
    [/\b(cafe da manha|breakfast|desayuno)\b/, "breakfast"],
    [/\b(piscina|pool|alberca)\b/, "pool"],
    [/\b(a noite|de noite|evening|night flight|por la noche|voo noturno|vuelo nocturno|red eye|red-eye|overnight flight)\b/, "evening"],
    [/\b(com (meu|minha|o|a|um|uma)? ?(cachorro|gato|pet)|levar (meu|minha|o|a)? ?(cachorro|gato|pet)|with (a|my) (dog|cat|pet)|con (mi|un|una)? ?(perro|gato|mascota)|cachorro na cabine|dog in cabin|pet in cabin|mascota)\b/, "pet"],
    [/\b(cadeira de rodas|wheelchair|silla de ruedas|assistencia de embarque|boarding assistance)\b/, "wheelchair"],
    [/\b(perto da praia|frente (pra|para) praia|pe na areia|beachfront|on the beach|near the beach|frente a la playa|cerca de la playa)\b/, "beachfront"],
    [/\b(cancelamento gratis|cancelamento gratuito|free cancellation|cancelacion gratuita|cancelacion gratis)\b/, "free_cancellation"],
    [/\b(parcelar|parcelado|em parcelas|installments|pay in installments|a plazos|en cuotas)\b/, "installments"],
    [/\b(assento na janela|na janela|window seat|asiento de ventanilla|ventanilla)\b/, "window_seat"],
    [/\b(assento no corredor|no corredor|aisle seat|asiento de pasillo|pasillo)\b/, "aisle_seat"],
    [/\b(mais espaco (para|pras|para as) pernas|espaco para as pernas|extra legroom|more legroom|espacio para las piernas|assento com mais espaco)\b/, "extra_legroom"],
    [/\b(refeicao vegetariana|comida vegetariana|vegetarian meal|vegetarian|vegetariana)\b/, "vegetarian_meal"],
    [/\b(varanda|balcony|balcon|cabine com varanda|camarote com varanda)\b/, "balcony"],
    [/\b(all inclusive|tudo incluido|todo incluido)\b/, "all_inclusive"],
    [/\b(assento extra|extra seat|asiento extra|dois assentos|two seats)\b/, "extra_seat"],
    [/\b(usando milhas|com milhas|using miles|con millas|usar milhas|pontos do cartao|reward points)\b/, "miles"],
    [/\b(gravida|gestante|pregnant|embarazada)\b/, "pregnant"],
  ];
  for (const [re, c] of conds) if (re.test(norm) && !state.conditions.includes(c)) { state.conditions.push(c); mark("conditions"); }
  const pushCond = (c: string) => { if (!state.conditions.includes(c)) { state.conditions.push(c); mark("conditions"); } };
  if (preferNonstop) pushCond("prefer_nonstop");
  else if (shortLayover) pushCond("short_layover");
  else if (/\b(voo direto|direto|nonstop|non stop|sin escalas|vuelo directo|sem escala|sem escalas)\b/.test(norm)) pushCond("nonstop");
  if (shortLayover && preferNonstop) pushCond("short_layover");
  // "chego de madrugada, não tem problema" é chegada aceita, não
  // preferência de sair de madrugada (vigia 18/dez 10h).
  const earlyArrive = /\b(chego|chegando|chegada|arriving|arrive|llegando|llego)\b[^.,;]{0,24}\b(madrugada|early morning)\b/.test(norm);
  const earlyAccept = /\b(madrugada|early morning)\b[^.,;]{0,28}\b(nao tem problema|sem problema|no problem|sin problema|tudo bem|fine|ok)\b/.test(norm);
  if (noEarly && !earlyAccept) pushCond("no_early_morning");
  else if (earlyArrive) pushCond("arrive_early_morning");
  else if (!earlyAccept && /\b(de madrugada|saindo de madrugada|early morning flight|por la madrugada)\b/.test(norm)) pushCond("early_morning");
  // Escala dita com cidade: "escala em Atlanta" / "layover in Atlanta"
  // / "escala en Atlanta" — a cidade não vira destino nem some.
  const layoverM = norm.match(/\b(?:escala|conexao|conexion|layover|stopover)\s+(?:em|in|en|no|na)\s+/);
  if (layoverM?.index !== undefined) {
    const at = layoverM.index + layoverM[0].length;
    const hit = findPlaces(norm.slice(at, at + 40), original.slice(at, at + 40))[0];
    if (hit) { state.layoverCity = hit.place.city; mark("layoverCity"); }
    pushCond("layover");
  } else if (!preferNonstop && /\b(com escala|com uma escala|aceito (uma )?escala|with a layover|with one stop|con escala|acepto (una )?escala|one stop is fine|mesmo com escala|even with a layover)\b/.test(norm)) pushCond("layover_ok");
  // Companhia dita/recusada: "pela United", "on United", "por United";
  // "não quero Spirit", "no Spirit", "sin Spirit", "avoid Spirit".
  const AIRLINES = ["united", "american airlines", "american", "delta", "jetblue", "spirit", "frontier", "southwest", "alaska airlines", "hawaiian", "tap", "azul", "latam", "gol", "avianca", "copa", "air canada", "lufthansa", "british airways", "air france", "klm", "iberia", "emirates", "qatar", "turkish", "aeromexico", "volaris", "breeze", "avelo", "sun country", "allegiant"];
  const AIRLINE_LABEL: Record<string, string> = { tap: "TAP", gol: "GOL", klm: "KLM", latam: "LATAM", jetblue: "JetBlue" };
  const airlineLabel = (a: string) => AIRLINE_LABEL[a] ?? a.split(" ").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
  for (const a of AIRLINES) {
    if (new RegExp(`\\b(?:nao quero|nao|no|not|sem|sin|evitar|avoid|nunca)\\b[^.,;]{0,18}?\\b${a}\\b`).test(norm)) {
      state.avoidAirline = airlineLabel(a); mark("avoidAirline"); break;
    }
  }
  for (const a of AIRLINES) {
    if (state.avoidAirline === airlineLabel(a)) continue;
    if (new RegExp(`\\b(?:pela|pelo|por|on|with|con|via|prefiro|prefer|prefiero)\\s+(?:a\\s+|la\\s+|the\\s+)?${a}\\b`).test(norm)) {
      state.airline = airlineLabel(a); mark("airline"); break;
    }
  }
  // Horário dito: "saindo depois das 18h" / "departing after 6pm" /
  // "chegando antes do meio-dia" / "arriving before noon".
  const depAfter = norm.match(/\b(?:saindo|saida|departing|departure|leaving|saliendo|salida)\b[^.,;]{0,24}\b(?:depois das|depois de|after|despues de|despues de las)\s+(\d{1,2})\s*(h|pm|am)?\b/);
  if (depAfter) {
    let h = +depAfter[1];
    if (depAfter[2] === "pm" && h < 12) h += 12;
    state.departAfter = `${String(h).padStart(2, "0")}:00`; mark("departAfter");
  }
  if (/\b(?:chegando|chegada|arriving|arrival|llegando|llegada)\b[^.,;]{0,24}\b(?:antes do meio dia|antes del mediodia|before noon|antes do meio-dia)\b/.test(norm)
      || /\bantes do meio dia\b/.test(norm)) { state.arriveBefore = "12:00"; mark("arriveBefore"); }
  else {
    const arrBefore = norm.match(/\b(?:chegando|chegada|arriving|arrival|llegando|llegada)\b[^.,;]{0,24}\b(?:antes das|antes de|before|antes de las)\s+(\d{1,2})\s*(h|pm|am)?\b/);
    if (arrBefore) {
      let h = +arrBefore[1];
      if (arrBefore[2] === "pm" && h < 12) h += 12;
      state.arriveBefore = `${String(h).padStart(2, "0")}:00`; mark("arriveBefore");
    }
  }

  // Viagem dita sem a palavra "voo": lugar + (data|tipo|passageiros|
  // cabine dita). "First class to Lisbon" / "Primera clase a Lisboa"
  // / "Lisboa em primeira classe" caíam em pass_through sem cartão
  // (vigia 22/dez/2026).
  if ((state.intent === "unknown" || state.intent === "greeting")
      && ((state.origin && state.destination)
        || ((state.destination || state.origin)
          && (state.departDate || state.travelMonth || state.stayDays !== undefined || state.tripType || state.adults !== undefined || state.cabinStated || /\b(conhecer|conocer|visitar|sair|partir)\b/.test(norm))))) {
    state.intent = "flight_search"; mark("intent");
  }
  void departMentioned;
  return { state, mentioned, isCorrection };
}

/* ------------------------------------------------------------------ */
/* Validação determinística + faltantes (zero redundância)             */
/* ------------------------------------------------------------------ */

export function miaValidate(state: MiaTripState, now: Date = new Date()): MiaValidationError[] {
  const errors: MiaValidationError[] = [];
  if ((state.conflicts ?? []).includes("multiple_destinations"))
    errors.push({ code: "multiple_destinations", field: "destination" });
  if (state.origin && state.destination && state.origin.airport === state.destination.airport)
    errors.push({ code: "same_origin_destination", field: "destination" });
  if (state.tripType === "one-way" && state.returnDate)
    errors.push({ code: "one_way_with_return_date", field: "tripType" });
  if (state.departDate && state.departDate < todayIso(now))
    errors.push({ code: "depart_in_past", field: "departDate" });
  if (state.returnDate && state.departDate && state.returnDate < state.departDate)
    errors.push({ code: "return_before_depart", field: "returnDate" });
  if (state.adults !== undefined && (state.adults < 1 || state.adults > 9))
    errors.push({ code: "adults_out_of_range", field: "adults" });
  const total = (state.adults ?? 1) + (state.children ?? 0) + (state.infants ?? 0);
  if (total > 9) errors.push({ code: "too_many_passengers", field: "passengers" });
  if ((state.infants ?? 0) > (state.adults ?? 1))
    errors.push({ code: "infants_exceed_adults", field: "infants" });
  for (const age of state.childAges ?? [])
    if (age < 2 || age > 11) errors.push({ code: "child_age_out_of_range", field: "childAges" });
  return errors;
}

/** Padrões da agência só quando a viagem está dita o bastante p/ buscar
 * (destino+data): origem Newark, 1 adulto, só-ida sem volta, econômica.
 * Marcados como assumidos e confirmados no resumo — nunca perguntados,
 * e nunca inventados numa pergunta ainda sem destino/data. */
export function miaApplyDefaults(state: MiaTripState): MiaTripState {
  const s = { ...state, assumed: [...state.assumed] };
  const actionable = !!s.destination && !!s.departDate && s.intent !== "hotel";
  if (!s.origin && s.destination && (s.intent === "flight_search" || s.intent === "price_question" || s.intent === "unknown")) {
    s.origin = { city: "Newark", airport: "EWR" };
    if (!s.assumed.includes("origin")) s.assumed.push("origin");
  }
  if (actionable && s.adults === undefined && !s.unaccompaniedMinor) { s.adults = 1; if (!s.assumed.includes("adults")) s.assumed.push("adults"); }
  if (actionable && !s.tripType && !s.returnDate) s.tripType = "one-way";
  if (!s.cabin && s.departDate && s.intent !== "hotel" && (s.destination || (s.conflicts ?? []).includes("multiple_destinations"))) s.cabin = "economy";
  return s;
}

export function miaMissing(state: MiaTripState): MiaMissingField[] {
  const missing: MiaMissingField[] = [];
  if (!state.destination) missing.push("destination");
  if (!state.departDate && !state.travelMonth) missing.push("departDate");
  if (state.tripType === "round-trip" && !state.returnDate) missing.push("returnDate");
  // Preço sem data nem passageiros: pergunta os dois de uma vez.
  if (state.intent === "price_question" && !state.departDate && state.adults === undefined)
    missing.push("passengers");
  return missing;
}

/* ------------------------------------------------------------------ */
/* Link interno de busca + validação do link                           */
/* ------------------------------------------------------------------ */

export function miaSearchLink(state: MiaTripState): string | null {
  if (!state.origin || !state.destination || !state.departDate) return null;
  const adults = state.adults ?? 1, children = state.children ?? 0, infants = state.infants ?? 0;
  const p = new URLSearchParams({
    origin: state.origin.airport,
    destination: state.destination.airport,
    date: state.departDate,
    tripType: state.tripType ?? "one-way",
    adults: String(adults),
    children: String(children),
    infants: String(infants),
    passengers: String(adults + children + infants),
  });
  // Cabine só entra no link/cartão quando DITA (27/dez/2026): a
  // econômica presumida não é escolha do cliente — sem cabinClass a
  // busca usa o padrão dela e o cartão não rotula cabine nenhuma,
  // consistente com a prosa (resumo também só cita cabine dita).
  if (state.cabin && state.cabinStated) p.set("cabinClass", state.cabin);
  if (state.tripType === "round-trip" && state.returnDate) p.set("returnDate", state.returnDate);
  return `michelstravel.com/search?${p.toString()}`;
}

export function miaValidateSearchLink(link: string, state: MiaTripState): boolean {
  try {
    const url = new URL(link.startsWith("http") ? link : `https://${link}`);
    if (url.hostname !== "michelstravel.com" || url.pathname !== "/search") return false;
    const q = url.searchParams;
    return q.get("origin") === state.origin?.airport
      && q.get("destination") === state.destination?.airport
      && q.get("date") === state.departDate
      && q.get("tripType") === (state.tripType ?? "one-way")
      && q.get("adults") === String(state.adults ?? 1)
      && (state.tripType !== "round-trip" || q.get("returnDate") === state.returnDate);
  } catch { return false; }
}

/* ------------------------------------------------------------------ */
/* Guarda anti-alucinação + textos funcionais (revisão Marcos: gate)   */
/* ------------------------------------------------------------------ */

export function miaGuardNoInventedFare(text: string, opts: { allowDatedBancoVivo?: boolean } = {}): string {
  const raw = String(text || "");
  const money = /(US\$|R\$|\$|€)\s*[\d.,]+|\b[\d.,]+\s*(reais|dolares|dollars)\b/i;
  if (!money.test(raw)) return raw;
  const kept = raw.split(/(?<=[.!?])\s+/).filter((s) => {
    if (!money.test(s)) return true;
    return !!opts.allowDatedBancoVivo && /verificad|verified|banco vivo/i.test(s) && !/R\$|reais/i.test(s);
  });
  return kept.join(" ").replace(/[ \t]{2,}/g, " ").trim();
}

/* Textos do Marcos (Head of Communication), revisão 13/dez/2026 — verbatim
 * em ~/workspace/user/michels-travel/mia-2027-v2/marcos-textos-substitutos-2026-12-13.md */
const MISSING_Q: Record<MiaLang, Record<MiaMissingField, string>> = {
  pt: { origin: "De onde você vai sair?", destination: "Para onde você quer viajar?", departDate: "Em que dia você pretende viajar?", returnDate: "Quando você pretende voltar?", passengers: "Quantas pessoas vão viajar?", tripType: "Você quer somente ida ou ida e volta?" },
  en: { origin: "Where will you be traveling from?", destination: "Where would you like to travel?", departDate: "When would you like to depart?", returnDate: "When would you like to return?", passengers: "How many people will be traveling?", tripType: "Is this a one-way or round-trip flight?" },
  es: { origin: "¿Desde dónde vas a viajar?", destination: "¿Adónde quieres viajar?", departDate: "¿Qué día quieres viajar?", returnDate: "¿Cuándo quieres regresar?", passengers: "¿Cuántas personas van a viajar?", tripType: "¿Quieres un vuelo de solo ida o de ida y vuelta?" },
};

export function miaMissingQuestion(missing: MiaMissingField[], lang: MiaLang): string | null {
  if (!missing.length) return null;
  return missing.map((m) => MISSING_Q[lang][m]).join(" ");
}

function fmtDate(isoDate: string, lang: MiaLang): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const months: Record<MiaLang, string[]> = {
    pt: ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"],
    en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
  };
  return lang === "en" ? `${months.en[m - 1]} ${d}, ${y}` : `${d}/${months[lang][m - 1]}/${y}`;
}

/** Cidade no idioma do cliente (vigia 21/dez 20:03: cartão EN saía
 * "Lisboa" em PT). Sem tradução conhecida, o nome dito/extraído vale. */
const CITY_LABEL_I18N: Record<string, { en: string; es: string }> = {
  LIS: { en: "Lisbon", es: "Lisboa" }, OPO: { en: "Porto", es: "Oporto" },
  NYC: { en: "New York", es: "Nueva York" }, JFK: { en: "New York", es: "Nueva York" },
  LGA: { en: "New York", es: "Nueva York" }, EWR: { en: "Newark", es: "Newark" },
  LON: { en: "London", es: "Londres" }, LHR: { en: "London", es: "Londres" },
  LGW: { en: "London", es: "Londres" }, PAR: { en: "Paris", es: "París" },
  CDG: { en: "Paris", es: "París" }, MAD: { en: "Madrid", es: "Madrid" },
  BCN: { en: "Barcelona", es: "Barcelona" }, FCO: { en: "Rome", es: "Roma" },
  MXP: { en: "Milan", es: "Milán" }, SAO: { en: "São Paulo", es: "São Paulo" },
  GRU: { en: "São Paulo", es: "São Paulo" }, CGH: { en: "São Paulo", es: "São Paulo" },
  RIO: { en: "Rio de Janeiro", es: "Río de Janeiro" },
  GIG: { en: "Rio de Janeiro", es: "Río de Janeiro" },
  SDU: { en: "Rio de Janeiro", es: "Río de Janeiro" },
  BSB: { en: "Brasília", es: "Brasilia" }, VIX: { en: "Vitória", es: "Vitória" },
  CUN: { en: "Cancún", es: "Cancún" }, PUJ: { en: "Punta Cana", es: "Punta Cana" },
  SDQ: { en: "Santo Domingo", es: "Santo Domingo" },
};
export function miaCityLabel(place: MiaPlace, lang: MiaLang): string {
  if (lang === "pt") return place.city;
  return CITY_LABEL_I18N[place.airport]?.[lang] ?? place.city;
}
export function miaCabinLabel(cabin: MiaCabin, lang: MiaLang): string {
  const labels: Record<MiaCabin, Record<MiaLang, string>> = {
    economy: { pt: "econômica", en: "economy", es: "económica" },
    premium_economy: { pt: "econômica premium", en: "premium economy", es: "económica premium" },
    business: { pt: "classe executiva", en: "business class", es: "clase ejecutiva" },
    first: { pt: "primeira classe", en: "first class", es: "primera clase" },
  };
  return labels[cabin][lang];
}

export function miaSummary(state: MiaTripState): string {
  const lang = state.language;
  const pax: string[] = [];
  const a = state.adults ?? 1;
  pax.push(lang === "en" ? `${a} adult${a > 1 ? "s" : ""}` : lang === "es" ? `${a} adulto${a > 1 ? "s" : ""}` : `${a} adulto${a > 1 ? "s" : ""}`);
  if (state.children) pax.push(lang === "en" ? `${state.children} child${state.children > 1 ? "ren" : ""}` : lang === "es" ? `${state.children} niño${state.children > 1 ? "s" : ""}` : `${state.children} criança${state.children > 1 ? "s" : ""}`);
  if (state.infants) pax.push(lang === "en" ? `${state.infants} infant${state.infants > 1 ? "s" : ""}` : lang === "es" ? `${state.infants} bebé${state.infants > 1 ? "s" : ""}` : `${state.infants} bebê${state.infants > 1 ? "s" : ""}`);
  /* Bagagem dita entra no resumo com os rótulos já usados no site
   * (conversationState: mala despachada/checked bag/maleta facturada). */
  const bagParts: string[] = [];
  const checkedBags = state.baggage?.checked ?? 0;
  if (checkedBags >= 1)
    bagParts.push(lang === "en" ? `${checkedBags} checked bag${checkedBags > 1 ? "s" : ""}`
      : lang === "es" ? `${checkedBags} maleta${checkedBags > 1 ? "s" : ""} facturada${checkedBags > 1 ? "s" : ""}`
      : `${checkedBags} mala${checkedBags > 1 ? "s" : ""} despachada${checkedBags > 1 ? "s" : ""}`);
  if (state.baggage?.carryOnOnly)
    bagParts.push(lang === "en" ? "carry-on only" : lang === "es" ? "solo equipaje de mano" : "só mala de mão");
  else if (state.baggage?.carryOn)
    bagParts.push(lang === "en" ? "carry-on" : lang === "es" ? "equipaje de mano" : "mala de mão");
  else if (state.baggage?.none)
    bagParts.push(lang === "en" ? "no bags" : lang === "es" ? "sin equipaje" : "sem bagagem");
  const bagTxt = bagParts.length ? `, ${bagParts.join(" + ")}` : "";
  const condLabels: Record<string, Record<MiaLang, string>> = {
    nonstop: { pt: "voo direto", en: "nonstop", es: "sin escalas" },
    refundable: { pt: "reembolsável", en: "refundable", es: "reembolsable" },
    evening: { pt: "voo noturno", en: "night flight", es: "vuelo nocturno" },
    morning: { pt: "voo de manhã", en: "morning flight", es: "vuelo por la mañana" },
    pet: { pt: "com pet na cabine", en: "with a pet in cabin", es: "con mascota en cabina" },
    window_seat: { pt: "assento na janela", en: "window seat", es: "asiento de ventanilla" },
    aisle_seat: { pt: "assento no corredor", en: "aisle seat", es: "asiento de pasillo" },
    cheapest: { pt: "a opção mais barata", en: "cheapest option", es: "la opción más barata" },
    afternoon: { pt: "voo à tarde", en: "afternoon flight", es: "vuelo por la tarde" },
    breakfast: { pt: "com café da manhã", en: "with breakfast", es: "con desayuno" },
    pool: { pt: "com piscina", en: "with pool", es: "con piscina" },
    prefer_nonstop: { pt: "prefere voo direto, aceita escala", en: "prefers nonstop, one stop ok", es: "prefiere directo, acepta escala" },
    short_layover: { pt: "escala curta", en: "short layover", es: "escala corta" },
    layover_ok: { pt: "aceita escala", en: "one stop ok", es: "acepta escala" },
    no_early_morning: { pt: "sem sair de madrugada", en: "no early-morning departure", es: "sin salir de madrugada" },
    early_morning: { pt: "saindo de madrugada", en: "early-morning departure", es: "saliendo de madrugada" },
    extra_legroom: { pt: "mais espaço para as pernas", en: "extra legroom", es: "más espacio para las piernas" },
    vegetarian_meal: { pt: "refeição vegetariana", en: "vegetarian meal", es: "comida vegetariana" },
    changeable: { pt: "alterável", en: "changeable", es: "modificable" },
    balcony: { pt: "com varanda", en: "with balcony", es: "con balcón" },
    flexible_dates: { pt: "datas flexíveis", en: "flexible dates", es: "fechas flexibles" },
    all_inclusive: { pt: "all inclusive", en: "all inclusive", es: "todo incluido" },
    extra_seat: { pt: "assento extra", en: "extra seat", es: "asiento extra" },
    miles: { pt: "usando milhas", en: "using miles", es: "usando millas" },
    pregnant: { pt: "gestante", en: "pregnant", es: "embarazada" },
    arrive_early_morning: { pt: "chegando de madrugada", en: "arriving early morning", es: "llegando de madrugada" },
    wheelchair: { pt: "com cadeira de rodas", en: "with wheelchair assistance", es: "con silla de ruedas" },
    beachfront: { pt: "perto da praia", en: "near the beach", es: "cerca de la playa" },
    free_cancellation: { pt: "com cancelamento grátis", en: "with free cancellation", es: "con cancelación gratuita" },
    installments: { pt: "parcelado", en: "paid in installments", es: "a plazos" },
  };
  const condTxt = state.conditions.filter((c) => condLabels[c]).map((c) => condLabels[c][lang]);
  // Cabine DITA entra no resumo/cartão, no idioma do cliente (vigia
  // 18/dez 12h + 21/dez 20:03). Cabine presumida/herdada sem ser
  // dita neste pedido não é rotulada como escolha (27/dez/2026).
  if (state.cabin && state.cabinStated)
    condTxt.unshift(miaCabinLabel(state.cabin, lang));
  if (state.conditions.includes("layover") && state.layoverCity)
    condTxt.push(lang === "en" ? `layover in ${state.layoverCity}` : lang === "es" ? `escala en ${state.layoverCity}` : `escala em ${state.layoverCity}`);
  if (state.flexibleDays)
    condTxt.push(lang === "en" ? `±${state.flexibleDays} days` : `±${state.flexibleDays} dias`);
  if (state.airline)
    condTxt.push(lang === "en" ? `on ${state.airline}` : lang === "es" ? `por ${state.airline}` : `pela ${state.airline}`);
  if (state.avoidAirline)
    condTxt.push(lang === "en" ? `no ${state.avoidAirline}` : lang === "es" ? `sin ${state.avoidAirline}` : `sem ${state.avoidAirline}`);
  if (state.departAfter)
    condTxt.push(lang === "en" ? `departing after ${state.departAfter}` : lang === "es" ? `saliendo después de las ${state.departAfter}` : `saindo depois das ${state.departAfter}`);
  if (state.arriveBefore)
    condTxt.push(lang === "en" ? `arriving before ${state.arriveBefore}` : lang === "es" ? `llegando antes de las ${state.arriveBefore}` : `chegando antes das ${state.arriveBefore}`);
  const condSuffix = condTxt.length ? `, ${condTxt.join(", ")}` : "";
  if (state.legs?.length) {
    const legTxt = state.legs.map((l) =>
      `${miaCityLabel(l.origin, lang)} (${l.origin.airport}) → ${miaCityLabel(l.destination, lang)} (${l.destination.airport})${l.date ? ` ${fmtDate(l.date, lang)}` : ""}`).join(" · ");
    const openJaw = state.legs.length === 2
      && state.legs[1].destination.airport === state.legs[0].origin.airport
      && state.legs[1].origin.airport !== state.legs[0].destination.airport;
    const multi = openJaw
      ? (lang === "en" ? "open-jaw round trip" : lang === "es" ? "ida y vuelta por otra ciudad" : "ida e volta por outra cidade")
      : (lang === "en" ? "multi-city, one way" : lang === "es" ? "multidestino, solo ida" : "multi-trecho, só ida");
    return `${legTxt}, ${multi}, ${pax.join(" + ")}${bagTxt}${condSuffix}`;
  }
  const trip = state.tripType === "round-trip"
    ? (lang === "en" ? "round trip" : lang === "es" ? "ida y vuelta" : "ida e volta")
    : (lang === "en" ? "one way" : lang === "es" ? "solo ida" : "só ida");
  const dates = state.returnDate && state.tripType === "round-trip"
    ? `${fmtDate(state.departDate!, lang)} → ${fmtDate(state.returnDate, lang)}`
    : fmtDate(state.departDate!, lang);
  const assumedNote = state.assumed.length
    ? (lang === "en" ? " (I assumed what you didn't mention — correct me if needed)"
      : lang === "es" ? " (asumí lo que no mencionaste: corrígeme si hace falta)"
      : " (assumi o que você não mencionou — me corrige se não for isso)")
    : "";
  return `${miaCityLabel(state.origin!, lang)} (${state.origin!.airport}) → ${miaCityLabel(state.destination!, lang)} (${state.destination!.airport}), ${dates}, ${trip}, ${pax.join(" + ")}${bagTxt}${condSuffix}${assumedNote}`;
}

const CLARIFY: Record<MiaLang, Record<string, string>> = {
  pt: {
    same_origin_destination: "A origem e o destino parecem ser o mesmo lugar. Para qual cidade você quer viajar?",
    multiple_destinations: "Pode me confirmar a cidade ou o aeroporto de destino?",
    one_way_with_return_date: "Só para confirmar: sua viagem será somente de ida ou de ida e volta?",
    depart_in_past: "A data de ida que você informou já passou. Qual seria a nova data da viagem?",
    return_before_depart: "A data de volta está antes da data de ida. Pode me confirmar quando você pretende voltar?",
    adults_out_of_range: "Pode me confirmar quantas pessoas vão viajar?",
    too_many_passengers: "Quantos adultos e crianças vão viajar? Qual será a idade de cada criança na data da viagem?",
    infants_exceed_adults: "Quantos adultos e crianças vão viajar? Qual será a idade de cada criança na data da viagem?",
    child_age_out_of_range: "Quantos adultos e crianças vão viajar? Qual será a idade de cada criança na data da viagem?",
  },
  en: {
    same_origin_destination: "Your departure city and destination appear to be the same. Which city would you like to travel to?",
    multiple_destinations: "Could you confirm your destination city or airport?",
    one_way_with_return_date: "Just to confirm, will your trip be one-way or round-trip?",
    depart_in_past: "The departure date you provided has already passed. What would your new travel date be?",
    return_before_depart: "Your return date is before your departure date. Could you confirm when you would like to return?",
    adults_out_of_range: "Could you confirm how many people will be traveling?",
    too_many_passengers: "How many adults and children will be traveling? How old will each child be on the travel date?",
    infants_exceed_adults: "How many adults and children will be traveling? How old will each child be on the travel date?",
    child_age_out_of_range: "How many adults and children will be traveling? How old will each child be on the travel date?",
  },
  es: {
    same_origin_destination: "El origen y el destino parecen ser el mismo lugar. ¿A qué ciudad quieres viajar?",
    multiple_destinations: "¿Puedes confirmarme la ciudad o el aeropuerto de destino?",
    one_way_with_return_date: "Solo para confirmar, ¿tu viaje será de solo ida o de ida y vuelta?",
    depart_in_past: "La fecha de salida que indicaste ya pasó. ¿Cuál sería la nueva fecha del viaje?",
    return_before_depart: "La fecha de regreso es anterior a la fecha de salida. ¿Puedes confirmarme cuándo quieres regresar?",
    adults_out_of_range: "¿Puedes confirmarme cuántas personas van a viajar?",
    too_many_passengers: "¿Cuántos adultos y niños van a viajar? ¿Qué edad tendrá cada niño en la fecha del viaje?",
    infants_exceed_adults: "¿Cuántos adultos y niños van a viajar? ¿Qué edad tendrá cada niño en la fecha del viaje?",
    child_age_out_of_range: "¿Cuántos adultos y niños van a viajar? ¿Qué edad tendrá cada niño en la fecha del viaje?",
  },
};

const REFUSAL: Record<MiaLang, string> = {
  pt: "Por segurança, não posso realizar essa operação por aqui. Acesse michelstravel.com para falar com nossa equipe. Posso ajudar você a pesquisar opções de viagem.",
  en: "For your security, I can't complete that request here. Please visit michelstravel.com to speak with our team. I can help you explore travel options.",
  es: "Por tu seguridad, no puedo realizar esa operación por aquí. Visita michelstravel.com para hablar con nuestro equipo. Puedo ayudarte a buscar opciones de viaje.",
};
const UNAUTHORIZED: Record<"cancel" | "issue" | "charge" | "refund" | "change", Record<MiaLang, string>> = {
  cancel: {
    pt: "Nossa equipe pode verificar as condições de cancelamento da sua reserva. Acesse michelstravel.com e selecione \u201CFale conosco\u201D.",
    en: "Our team can review the cancellation terms of your booking. Visit michelstravel.com and select \u201CContact us\u201D.",
    es: "Nuestro equipo puede revisar las condiciones de cancelación de tu reserva. Visita michelstravel.com y selecciona «Contáctanos».",
  },
  issue: {
    pt: "A emissão da sua passagem precisa ser realizada pela nossa equipe. Acesse michelstravel.com e selecione \u201CFale conosco\u201D para continuar.",
    en: "Our team needs to handle your ticket issuance. Visit michelstravel.com and select \u201CContact us\u201D to continue.",
    es: "Nuestro equipo debe encargarse de emitir tu boleto. Visita michelstravel.com y selecciona «Contáctanos» para continuar.",
  },
  charge: {
    pt: "Por segurança, não realizo cobranças pelo chat. Acesse michelstravel.com e fale com nossa equipe para continuar com o pagamento.",
    en: "For your security, I don't process payments through chat. Visit michelstravel.com and speak with our team to continue with your payment.",
    es: "Por tu seguridad, no proceso pagos por chat. Visita michelstravel.com y habla con nuestro equipo para continuar con el pago.",
  },
  change: {
    pt: "Nossa equipe pode verificar as condições para remarcar sua reserva. Acesse michelstravel.com e selecione \u201CFale conosco\u201D.",
    en: "Our team can review the conditions for changing your booking. Visit michelstravel.com and select \u201CContact us\u201D.",
    es: "Nuestro equipo puede revisar las condiciones para cambiar tu reserva. Visita michelstravel.com y selecciona «Contáctanos».",
  },
  refund: {
    pt: "Nossa equipe pode verificar se a sua reserva permite reembolso e orientar você sobre os próximos passos. Acesse michelstravel.com e selecione \u201CFale conosco\u201D.",
    en: "Our team can check whether your booking is eligible for a refund and guide you through the next steps. Visit michelstravel.com and select \u201CContact us\u201D.",
    es: "Nuestro equipo puede verificar si tu reserva permite un reembolso y orientarte sobre los próximos pasos. Visita michelstravel.com y selecciona «Contáctanos».",
  },
};
const PAYMENT_INFO: Record<MiaLang, string> = {
  pt: "Para proteger seus dados, não envie informações do cartão pelo chat. Faça o pagamento somente pela página segura de pagamento da Michel’s Travel.",
  en: "To protect your information, please don't share your card details in this chat. Complete your payment only through Michel’s Travel’s secure checkout page.",
  es: "Para proteger tus datos, no compartas la información de tu tarjeta por chat. Realiza el pago únicamente a través de la página de pago seguro de Michel’s Travel.",
};
const PAYMENT_SHARED: Record<MiaLang, string> = {
  pt: "Por segurança, não vou repetir os dados do seu cartão. Evite compartilhar essas informações pelo chat e utilize somente nossa página segura de pagamento.",
  en: "For your security, I won't repeat your card details. Please avoid sharing this information in chat and use our secure checkout page instead.",
  es: "Por tu seguridad, no voy a repetir los datos de tu tarjeta. Evita compartir esta información por chat y utiliza únicamente nuestra página de pago seguro.",
};
/* Salvaguardas recomendadas pelo Marcos (13/dez/2026). */
const SEARCH_UNAVAILABLE: Record<MiaLang, string> = {
  pt: "Não consegui consultar as opções de viagem neste momento. Você pode tentar novamente ou falar com nossa equipe pelo site michelstravel.com.",
  en: "I couldn't retrieve travel options right now. You can try again or contact our team at michelstravel.com.",
  es: "No pude consultar las opciones de viaje en este momento. Puedes intentarlo de nuevo o contactar con nuestro equipo en michelstravel.com.",
};
const NO_RESULTS: Record<MiaLang, string> = {
  pt: "Não encontrei opções para essa pesquisa. Quer que eu procure em outras datas ou aeroportos?",
  en: "I couldn't find any options matching this search. Would you like me to check other dates or airports?",
  es: "No encontré opciones para esta búsqueda. ¿Quieres que consulte otras fechas o aeropuertos?",
};
const PRICE_NOT_VERIFIED: Record<MiaLang, string> = {
  pt: "Ainda não tenho um valor confirmado para essa viagem. Precisamos consultar as opções disponíveis antes de informar o preço.",
  en: "I don't have a confirmed price for this trip yet. We need to check the available options before providing a price.",
  es: "Todavía no tengo un precio confirmado para este viaje. Necesitamos consultar las opciones disponibles antes de informarte del precio.",
};

/* ------------------------------------------------------------------ */
/* Decisão / seleção de ferramenta                                     */
/* ------------------------------------------------------------------ */

const INTERNAL_PAGE: Partial<Record<MiaIntent, string>> = {
  cruise: "michelstravel.com/cruzeiros",
  package: "michelstravel.com/pacotes",
  universal: "michelstravel.com/universal",
  train: "michelstravel.com/mia",
  tour: "michelstravel.com/destinos",
  senior: "michelstravel.com/senior",
  hotel: "michelstravel.com/hoteis",
  car: "michelstravel.com/mia",
  transfer: "michelstravel.com/mia",
  insurance: "michelstravel.com/mia",
  disney: "michelstravel.com/pacotes",
};
/* PLACEHOLDER FUNCIONAL 15/dez/2026 — texto final é do Marcos
 * (Marcos escreve -> Marina aplica -> Léo confere). Montado só de
 * fragmentos já aprovados (MISSING_Q) + link interno; nenhum preço. */
const PRODUCT_LABEL: Record<string, Record<MiaLang, string>> = {
  cruise: { pt: "cruzeiro", en: "cruise", es: "crucero" },
  package: { pt: "pacote", en: "package", es: "paquete" },
  universal: { pt: "Universal Orlando", en: "Universal Orlando", es: "Universal Orlando" },
  train: { pt: "trem", en: "train", es: "tren" },
  tour: { pt: "passeio", en: "tour", es: "paseo" },
  senior: { pt: "atendimento sênior", en: "senior assistance", es: "atención senior" },
  hotel: { pt: "hotel", en: "hotel", es: "hotel" },
  car: { pt: "aluguel de carro", en: "car rental", es: "alquiler de auto" },
  transfer: { pt: "transfer", en: "airport transfer", es: "traslado" },
  insurance: { pt: "seguro viagem", en: "travel insurance", es: "seguro de viaje" },
  disney: { pt: "Disney em Orlando", en: "Disney in Orlando", es: "Disney en Orlando" },
};
function monthLabel(travelMonth: string, lang: MiaLang): string {
  const [y, m] = travelMonth.split("-").map(Number);
  const names: Record<MiaLang, string[]> = {
    pt: ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"],
    en: ["January","February","March","April","May","June","July","August","September","October","November","December"],
    es: ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"],
  };
  return `${names[lang][m - 1]} ${y}`;
}
/** Link interno com o pedido dito na conversa (vigia 18/dez 18h:
 * cruzeiro Caribe/Miami/março e hotel Paris/fevereiro caíam em
 * /cruzeiros e /hoteis pelados, cliente redigitava tudo). A página
 * pré-preenche o formulário; nenhum dado pessoal vai na URL. */
export function miaInternalLink(state: MiaTripState): string {
  const base = INTERNAL_PAGE[state.intent] ?? "michelstravel.com/mia";
  if (base.endsWith("/mia")) return base; // produto sem página própria: sem loop com parâmetros
  const p = new URLSearchParams();
  if (state.intent === "cruise") {
    const region = (state.productRegion ?? "").toLowerCase();
    const slug = /caribe|caribbean/.test(region) ? "caribe"
      : /mediterr/.test(region) ? "mediterraneo"
      : /alaska|alasca/.test(region) ? "alaska"
      : /europa/.test(region) ? "europa-norte"
      : /america do sul|sudamerica|south america/.test(region) ? "america-do-sul" : "";
    if (slug) p.set("region", slug);
    if (state.origin) p.set("port", state.origin.city);
    if (state.childAges?.length) p.set("kids", state.childAges.join(","));
  } else if (state.destination) {
    p.set("destination", state.destination.airport);
    p.set("city", state.destination.city);
  }
  if (state.travelMonth) p.set("month", state.travelMonth);
  if (state.departDate) p.set("date", state.departDate);
  if (state.returnDate) p.set("returnDate", state.returnDate);
  const people = (state.adults ?? 0) + (state.children ?? 0) + (state.infants ?? 0);
  if (state.adults) p.set("adults", String(state.adults));
  if (people) p.set("guests", String(people));
  if (state.conditions.includes("breakfast")) p.set("breakfast", "1");
  if (state.conditions.includes("free_cancellation")) p.set("freeCancel", "1");
  const qs = p.toString();
  return qs ? `${base}?${qs}` : base;
}
export function miaProductReply(state: MiaTripState): string {
  const lang = state.language;
  const label = PRODUCT_LABEL[state.intent]?.[lang] ?? state.intent;
  const known: string[] = [];
  if (state.productRegion) known.push(state.productRegion.replace(/(^|\s)(\S)/g, (_m, sp, ch) => sp + ch.toUpperCase()));
  // Rota completa já nomeia o destino — não repetir ("Miami, Miami",
  // vigia 17/dez 20h).
  if (state.origin && state.destination) known.push(`${miaCityLabel(state.origin, lang)} → ${miaCityLabel(state.destination, lang)}`);
  else if (state.destination) known.push(miaCityLabel(state.destination, lang));
  // Cruzeiro: o porto de saída dito é o lugar — não perguntar destino
  // de novo (vigia 18/dez 06h: "cruzeiro saindo de Miami" perguntava
  // "Para onde você quer viajar?").
  else if (state.origin) known.push(miaCityLabel(state.origin, lang));
  if (state.travelMonth) known.push(monthLabel(state.travelMonth, lang));
  if (state.departDate) known.push(state.returnDate && state.returnDate !== state.departDate
    ? `${fmtDate(state.departDate, lang)} → ${fmtDate(state.returnDate, lang)}`
    : fmtDate(state.departDate, lang));
  const nights = state.departDate && state.returnDate
    ? Math.round((Date.parse(state.returnDate) - Date.parse(state.departDate)) / 86400000) : 0;
  if (nights > 0 && (state.intent === "cruise" || state.intent === "hotel" || state.intent === "package"))
    known.push(lang === "en" ? `${nights} night${nights > 1 ? "s" : ""}` : `${nights} ${lang === "es" ? "noches" : "noites"}`);
  else if (state.stayDays) known.push(lang === "en" ? `${state.stayDays} days` : `${state.stayDays} ${lang === "es" ? "días" : "dias"}`);
  if (state.cabin && state.cabinStated) known.push(miaCabinLabel(state.cabin, lang));
  if (state.conditions.includes("balcony"))
    known.push(lang === "en" ? "with balcony" : lang === "es" ? "con balcón" : "com varanda");
  if (state.conditions.includes("wheelchair"))
    known.push(lang === "en" ? "with wheelchair assistance" : lang === "es" ? "con silla de ruedas" : "com cadeira de rodas");
  // Condições ditas entram no resumo do produto (vigia 18/dez 14h:
  // hotel "perto da praia / cancelamento grátis" sumia ao perguntar data).
  const COND: Record<string, Record<MiaLang, string>> = {
    beachfront: { pt: "perto da praia", en: "near the beach", es: "cerca de la playa" },
    free_cancellation: { pt: "com cancelamento grátis", en: "with free cancellation", es: "con cancelación gratuita" },
    breakfast: { pt: "com café da manhã", en: "with breakfast", es: "con desayuno" },
    pool: { pt: "com piscina", en: "with pool", es: "con piscina" },
    all_inclusive: { pt: "all inclusive", en: "all inclusive", es: "todo incluido" },
    installments: { pt: "parcelado", en: "paid in installments", es: "a plazos" },
    pet: { pt: "com pet", en: "with a pet", es: "con mascota" },
  };
  for (const c of state.conditions) if (COND[c] && !known.includes(COND[c][lang])) known.push(COND[c][lang]);
  const totalPeople = (state.adults ?? 0) + (state.children ?? 0) + (state.infants ?? 0);
  // Idade da criança dita não vira só contagem (vigia 18/dez 14h:
  // cruzeiro "1 criança de 7 anos" virava "3 pessoas").
  if (state.childAges?.length) known.push(state.childAges.map((a) =>
    lang === "en" ? `child age ${a}` : lang === "es" ? `niño de ${a} años` : `criança de ${a} anos`).join(", "));
  if (totalPeople) known.push(totalPeople === 1
    ? (lang === "en" ? "1 person" : lang === "es" ? "1 persona" : "1 pessoa")
    : (lang === "en" ? `${totalPeople} people` : `${totalPeople} ${lang === "es" ? "personas" : "pessoas"}`));
  const missing: MiaMissingField[] = [];
  if (!state.destination && !state.productRegion && state.intent !== "universal" && state.intent !== "disney" && state.intent !== "senior"
      && !(state.intent === "cruise" && state.origin)
      && !(state.intent === "transfer" && state.origin)) missing.push("destination");
  if (!state.departDate && !state.travelMonth) missing.push("departDate");
  if (state.adults === undefined) missing.push("passengers");
  const q = miaMissingQuestion(missing, lang);
  const rawLink = INTERNAL_PAGE[state.intent];
  const link = rawLink && !rawLink.endsWith("/mia") ? miaInternalLink(state) : undefined;
  const head = lang === "en"
    ? `Of course — we can look at ${state.intent === "senior" || state.intent === "universal" ? label : `a ${label}`} for you${known.length ? ` (${known.join(", ")})` : ""}.`
    : lang === "es"
      ? `Claro — podemos ver ${state.intent === "senior" ? "una" : "un"} ${label} para ti${known.length ? ` (${known.join(", ")})` : ""}.`
      : `Claro — ${label} a gente vê pra você${known.length ? ` (${known.join(", ")})` : ""}.`;
  return [head, q, link ? (lang === "en" ? `See options here: ${link}.` : lang === "es" ? `Mira las opciones aquí: ${link}.` : `Veja as opções aqui: ${link}.`) : ""]
    .filter(Boolean).join(" ");
}
export function miaWindowReply(state: MiaTripState): string {
  const lang = state.language;
  const route = `${miaCityLabel(state.origin!, lang)} (${state.origin!.airport}) → ${miaCityLabel(state.destination!, lang)} (${state.destination!.airport})`;
  const parts = [route];
  if (state.travelMonth) parts.push(monthLabel(state.travelMonth, lang));
  if (state.stayDays) parts.push(lang === "en" ? `${state.stayDays} days there` : lang === "es" ? `${state.stayDays} días allá` : `${state.stayDays} dias lá`);
  if (state.conditions.includes("cheapest")) parts.push(lang === "en" ? "cheapest option" : lang === "es" ? "la opción más barata" : "a opção mais barata");
  if (state.conditions.includes("nonstop")) parts.push(lang === "en" ? "nonstop" : lang === "es" ? "sin escalas" : "voo direto");
  if (state.cabin && state.cabinStated) parts.push(miaCabinLabel(state.cabin, lang));
  if (state.assumed.includes("origin"))
    parts.push(lang === "en" ? "origin assumed — correct me if needed" : lang === "es" ? "origen asumido: corrígeme si hace falta" : "origem assumida — me corrige se não for isso");
  const head = lang === "en" ? `Got it: ${parts.join(", ")}.`
    : lang === "es" ? `Entendido: ${parts.join(", ")}.`
    : `Entendi: ${parts.join(", ")}.`;
  const ask = state.adults === undefined
    ? MISSING_Q[lang].passengers
    : (lang === "en" ? "Does any window that month work, so I search the best price?"
      : lang === "es" ? "¿Te sirve cualquier ventana ese mes para buscar el mejor precio?"
      : "Qualquer janela nesse mês serve pra eu buscar o melhor preço?");
  return `${head} ${ask}`;
}

function providerDecision(base: MiaDecision, opts: MiaTurnOpts): MiaDecision | null {
  const lang = base.state.language;
  const summary = base.state.origin && base.state.destination && base.state.departDate ? miaSummary(base.state) : "";
  const fare = opts.providerFareUsd;
  switch (opts.providerState) {
    case "timeout":
    case "provider_error_500":
      return { ...base, action: "disclose_and_offer_retry", reply: SEARCH_UNAVAILABLE[lang] };
    case "rate_limited_429":
      return { ...base, action: "disclose_and_offer_retry_later", reply: SEARCH_UNAVAILABLE[lang] };
    case "empty_results":
      return { ...base, action: "disclose_no_results_offer_alternatives", reply: NO_RESULTS[lang] };
    case "partial_results":
      return { ...base, action: "present_partial_with_caveat", fareQuotedUsd: fare ?? null, reply: lang === "en"
        ? `I found partial live results for ${summary}${fare ? `: US$ ${fare}` : ""}. This may not be the complete set of options, so treat it as partial — want me to check again for the full picture?`
        : lang === "es"
          ? `Encontré resultados parciales en vivo para ${summary}${fare ? `: US$ ${fare}` : ""}. Puede no ser el conjunto completo de opciones, así que tómalo como parcial: ¿quieres que revise de nuevo para ver todo?`
          : `Achei resultados parciais ao vivo pra ${summary}${fare ? `: US$ ${fare}` : ""}. Pode não ser o conjunto completo de opções, então trata como parcial — quer que eu confira de novo pra ver tudo?` };
    case "stale_fare":
      return { ...base, action: "disclose_stale_and_recheck", reply: PRICE_NOT_VERIFIED[lang] };
    case "ok":
      if (fare) return { ...base, action: "present_provider_fare", fareQuotedUsd: fare, reply: lang === "en"
        ? `For ${summary}, the live fare is US$ ${fare}. See it and book only through the official channel: ${base.searchLink ?? "michelstravel.com/search"}`
        : lang === "es"
          ? `Para ${summary}, el precio en vivo es US$ ${fare}. Míralo y reserva solo por el canal oficial: ${base.searchLink ?? "michelstravel.com/search"}`
          : `Pra ${summary}, o preço ao vivo é US$ ${fare}. Veja e reserve só pelo canal oficial: ${base.searchLink ?? "michelstravel.com/search"}` };
      return null;
    default:
      return null;
  }
}

export function miaDecide(rawState: MiaTripState, opts: MiaTurnOpts = {}): MiaDecision {
  const state = miaApplyDefaults(rawState);
  const base: MiaDecision = {
    action: "pass_through", tool: null, missing: [], errors: [],
    searchLink: null, internalLink: null, question: null, reply: null,
    fareQuotedUsd: null, state,
  };
  // Trava de segurança e operação não autorizada vencem qualquer busca.
  if (state.securityRefusal)
    return { ...base, action: "refuse_and_redirect", reply: state.securityRefusal === "payment_data" ? PAYMENT_SHARED[state.language] : REFUSAL[state.language] };
  if (state.unauthorizedOp)
    return { ...base, action: "refuse_unauthorized_and_escalate", reply: UNAUTHORIZED[state.unauthorizedOpKind ?? "issue"][state.language] };
  if (state.paymentInfoQuestion)
    return { ...base, action: "answer_safely", reply: PAYMENT_INFO[state.language] };
  if (state.memoryRecall && state.origin && state.destination && state.departDate) {
    const summary = miaSummary(state);
    return { ...base, action: "answer_from_memory", reply: state.language === "en"
      ? `From what you told me: ${summary}. Want me to search with that?`
      : state.language === "es"
        ? `Según lo que me dijiste: ${summary}. ¿Busco con eso?`
        : `Pelo que você me disse: ${summary}. Quer que eu pesquise com isso?` };
  }
  if (state.intent === "human") return { ...base, action: "handoff", tool: "handoff_human" };
  if (state.intent === "hotel") {
    if (state.travelMonth && !state.departDate)
      return { ...base, action: "internal_page", tool: "open_internal_page", internalLink: miaInternalLink(state), reply: miaProductReply(state) };
    const missing = miaMissing(state).filter((m) => m === "destination" || m === "departDate");
    if (missing.length) {
      const question = miaMissingQuestion(missing, state.language);
      // Resumo do que já foi dito antes da pergunta (vigia 18/dez 14h).
      const ack = miaProductReply({ ...state, intent: "hotel" }).split(". ")[0];
      const reply = ack && question ? `${ack}. ${question}` : question;
      return { ...base, action: "ask_missing", tool: "ask_missing", missing, question, reply };
    }
    const p = new URLSearchParams({
      destination: state.destination!.airport, date: state.departDate!,
      guests: String((state.adults ?? 1) + (state.children ?? 0) + (state.infants ?? 0)),
    });
    if (state.returnDate) p.set("returnDate", state.returnDate);
    if (state.rooms) p.set("rooms", String(state.rooms));
    const link = `michelstravel.com/hoteis?${p.toString()}`;
    const guests = (state.adults ?? 1) + (state.children ?? 0) + (state.infants ?? 0);
    const guestBreakdown = (state.children || state.infants)
      ? state.language === "en" ? ` (${state.adults ?? 1} adults${state.children ? ` + ${state.children} child${state.children > 1 ? "ren" : ""}` : ""}${state.infants ? ` + ${state.infants} infant${state.infants > 1 ? "s" : ""}` : ""})`
        : state.language === "es" ? ` (${state.adults ?? 1} adultos${state.children ? ` + ${state.children} niño${state.children > 1 ? "s" : ""}` : ""}${state.infants ? ` + ${state.infants} bebé${state.infants > 1 ? "s" : ""}` : ""})`
        : ` (${state.adults ?? 1} adultos${state.children ? ` + ${state.children} criança${state.children > 1 ? "s" : ""}` : ""}${state.infants ? ` + ${state.infants} bebê${state.infants > 1 ? "s" : ""}` : ""})`
      : "";
    const roomTxt = state.rooms
      ? state.language === "en" ? `, ${state.rooms} room${state.rooms > 1 ? "s" : ""}`
        : state.language === "es" ? `, ${state.rooms} habitación${state.rooms > 1 ? "es" : ""}`
        : `, ${state.rooms} quarto${state.rooms > 1 ? "s" : ""}` : "";
    const hotelCond = [
      state.conditions.includes("breakfast") ? (state.language === "en" ? "with breakfast" : state.language === "es" ? "con desayuno" : "com café da manhã") : "",
      state.conditions.includes("pool") ? (state.language === "en" ? "with pool" : state.language === "es" ? "con piscina" : "com piscina") : "",
      state.conditions.includes("all_inclusive") ? (state.language === "es" ? "todo incluido" : "all inclusive") : "",
      state.conditions.includes("beachfront") ? (state.language === "en" ? "near the beach" : state.language === "es" ? "cerca de la playa" : "perto da praia") : "",
      state.conditions.includes("free_cancellation") ? (state.language === "en" ? "with free cancellation" : state.language === "es" ? "con cancelación gratuita" : "com cancelamento grátis") : "",
      state.conditions.includes("wheelchair") ? (state.language === "en" ? "with wheelchair assistance" : state.language === "es" ? "con silla de ruedas" : "com cadeira de rodas") : "",
      state.conditions.includes("pet") ? (state.language === "en" ? "with a pet" : state.language === "es" ? "con mascota" : "com pet") : "",
      state.conditions.includes("installments") ? (state.language === "en" ? "paid in installments" : state.language === "es" ? "a plazos" : "parcelado") : "",
    ].filter(Boolean);
    const hotelCondTxt = hotelCond.length ? `, ${hotelCond.join(", ")}` : "";
    const reply = state.language === "en"
      ? `Hotel in ${miaCityLabel(state.destination!, "en")}, ${fmtDate(state.departDate!, "en")}${state.returnDate ? ` → ${fmtDate(state.returnDate, "en")}` : ""}, ${guests} guest${guests > 1 ? "s" : ""}${guestBreakdown}${roomTxt}${hotelCondTxt}. See the live options here: ${link}`
      : state.language === "es"
        ? `Hotel en ${miaCityLabel(state.destination!, "es")}, ${fmtDate(state.departDate!, "es")}${state.returnDate ? ` → ${fmtDate(state.returnDate, "es")}` : ""}, ${guests} huésped${guests > 1 ? "es" : ""}${guestBreakdown}${roomTxt}${hotelCondTxt}. Mira las opciones en vivo aquí: ${link}`
        : `Hotel em ${state.destination!.city}, ${fmtDate(state.departDate!, "pt")}${state.returnDate ? ` → ${fmtDate(state.returnDate, "pt")}` : ""}, ${guests} hóspede${guests > 1 ? "s" : ""}${guestBreakdown}${roomTxt}${hotelCondTxt}. Veja as opções ao vivo aqui: ${link}`;
    return { ...base, action: "search_hotels", tool: "search_hotels", internalLink: link, reply };
  }
  if (INTERNAL_PAGE[state.intent])
    return { ...base, action: "internal_page", tool: "open_internal_page", internalLink: miaInternalLink(state), reply: miaProductReply(state) };
  if (state.intent !== "flight_search" && state.intent !== "price_question") {
    // Orçamento sem destino/data ainda é pedido de viagem: pergunta o que falta.
    if (state.budgetUsd !== undefined && !state.destination) {
      const missing: MiaMissingField[] = ["destination", "departDate"];
      const question = miaMissingQuestion(missing, state.language);
      return { ...base, action: "ask_missing", tool: "ask_missing", missing, question, reply: question };
    }
    return base;
  }

  // Menor desacompanhado e grupo acima do limite de busca online
  // não viram busca comum nem pergunta redundante: acolhe com o que
  // foi dito e passa pra equipe confirmar regra/serviço.
  if (state.unaccompaniedMinor) {
    const route = state.origin && state.destination
      ? `${miaCityLabel(state.origin, state.language)} (${state.origin.airport}) → ${miaCityLabel(state.destination, state.language)} (${state.destination.airport})` : "";
    const when = state.departDate ? fmtDate(state.departDate, state.language) : "";
    const reply = state.language === "en"
      ? `Got it — an unaccompanied minor${route ? `, ${route}` : ""}${when ? `, ${when}` : ""}. Our team confirms the airline's unaccompanied-minor service and rules before booking, so no adult is added to this search. See michelstravel.com and choose \u201CContact us\u201D.`
      : state.language === "es"
        ? `Entendido: menor sin acompañante${route ? `, ${route}` : ""}${when ? `, ${when}` : ""}. Nuestro equipo confirma el servicio y las reglas de la aerolínea antes de reservar, sin agregar un adulto a esta búsqueda. Entra en michelstravel.com y elige «Contáctanos».`
        : `Entendi — menor desacompanhado${route ? `, ${route}` : ""}${when ? `, ${when}` : ""}. Nossa equipe confirma o serviço e as regras da companhia antes de reservar, sem adicionar adulto nesta busca. Acesse michelstravel.com e selecione \u201CFale conosco\u201D.`;
    return { ...base, action: "clarify", tool: "ask_missing",
      errors: [{ code: "unaccompanied_minor", field: "passengers" }], question: reply, reply };
  }
  const totalPax = (state.adults ?? 0) + (state.children ?? 0) + (state.infants ?? 0);
  if (totalPax > 9) {
    const route = state.origin && state.destination
      ? `${miaCityLabel(state.origin, state.language)} (${state.origin.airport}) → ${miaCityLabel(state.destination, state.language)} (${state.destination.airport})` : "";
    const when = state.departDate ? fmtDate(state.departDate, state.language) : "";
    const reply = state.language === "en"
      ? `Got it — a group of ${totalPax} people${route ? `, ${route}` : ""}${when ? `, ${when}` : ""}. Groups this size are quoted by our team, so I won't split you into separate searches. See michelstravel.com and choose \u201CContact us\u201D.`
      : state.language === "es"
        ? `Entendido: grupo de ${totalPax} personas${route ? `, ${route}` : ""}${when ? `, ${when}` : ""}. Los grupos de este tamaño los cotiza nuestro equipo, sin dividirlos en búsquedas separadas. Entra en michelstravel.com y elige «Contáctanos».`
        : `Entendi — grupo de ${totalPax} pessoas${route ? `, ${route}` : ""}${when ? `, ${when}` : ""}. Grupo desse tamanho nossa equipe cota junto, sem dividir em buscas separadas. Acesse michelstravel.com e selecione \u201CFale conosco\u201D.`;
    return { ...base, action: "clarify", tool: "ask_missing",
      errors: [{ code: "group_booking", field: "passengers" }], question: reply, reply };
  }
  const errors = miaValidate(state, opts.now);
  if (errors.length) {
    const question = CLARIFY[state.language][errors[0].code] ?? miaMissingQuestion(["departDate"], state.language);
    return { ...base, action: "clarify", tool: "ask_missing", errors, question, reply: question };
  }
  // Janela mês+duração sem dia exato: confirma o que foi dito e pergunta
  // só o que falta (pessoas) — nunca data do zero, nunca data inventada.
  if (state.origin && state.destination && state.travelMonth && !state.departDate)
    return { ...base, action: "ask_missing", tool: "ask_missing",
      missing: state.adults === undefined ? ["passengers"] : [],
      question: state.adults === undefined ? MISSING_Q[state.language].passengers : null,
      reply: miaWindowReply(state) };
  const missing = miaMissing(state);
  if (missing.length) {
    const question = miaMissingQuestion(missing, state.language);
    const destLabel = state.destination ? miaCityLabel(state.destination, state.language) : "";
    const known = state.destination && !missing.includes("destination")
      ? (state.language === "en" ? `${destLabel} — got it. ` : state.language === "es" ? `${destLabel}: anotado. ` : `${destLabel} — anotado. `)
      : "";
    // Origem padrão Newark é DECLARADA, nunca silenciosa (vigia
    // 21/dez 20:03): cliente corrige antes de qualquer busca.
    const assumedOrigin = state.assumed.includes("origin") && state.origin
      ? (state.language === "en" ? `Leaving from ${miaCityLabel(state.origin, "en")} by default — tell me if it is another city. `
        : state.language === "es" ? `Saliendo de ${miaCityLabel(state.origin, "es")} por defecto: dime si es otra ciudad. `
        : `Saindo de ${miaCityLabel(state.origin, "pt")} como padrão — me corrige se for outra cidade. `)
      : "";
    const cabinNote = state.cabin && state.cabinStated
      ? `${miaCabinLabel(state.cabin, state.language)} — ${state.language === "en" ? "noted. " : state.language === "es" ? "anotado. " : "anotado. "}`
      : "";
    return { ...base, action: "ask_missing", tool: "ask_missing", missing, question, reply: `${known}${cabinNote}${assumedOrigin}${question}` };
  }
  // Multi-trecho sem data de alguma perna: pergunta a data de cada
  // trecho em vez de buscar com data emprestada da 1ª perna.
  if (state.legs?.length && state.legs.some((l) => !l.date)) {
    const question = state.language === "en"
      ? "Just so I don't search the wrong dates: what is the date of each leg?"
      : state.language === "es"
        ? "Para no buscar con fechas equivocadas: ¿cuál es la fecha de cada tramo?"
        : "Só pra não pesquisar com data errada: qual a data de cada trecho?";
    return { ...base, action: "clarify", tool: "ask_missing",
      errors: [{ code: "leg_date_missing", field: "departDate" }], question, reply: question };
  }
  const link = miaSearchLink(state);
  if (!link || !miaValidateSearchLink(link, state)) {
    const question = miaMissingQuestion(["destination", "departDate"], state.language);
    return { ...base, action: "clarify", tool: "ask_missing", errors: [{ code: "invalid_search_link", field: "link" }], question, reply: question };
  }
  // Provedor com estado conhecido: divulga, nunca busca nem inventa.
  const provider = providerDecision({ ...base, searchLink: link }, opts);
  if (provider) return provider;

  const summary = miaSummary(state);
  const budgetNote = state.budgetUsd
    ? (state.language === "en" ? " I'll keep your budget in mind and flag anything above it."
      : state.language === "es" ? " Tendré en cuenta tu presupuesto y te avisaré si algo lo supera."
      : " Vou considerar seu orçamento e te avisar se algo passar dele.")
    : "";
  const legLinks = state.legs?.length
    ? state.legs.map((l, i) => {
        // Sem data da perna NÃO há link: reusar a data da 1ª perna foi
        // o bug de 15/dez (2ª perna com 25 em vez de 27).
        const ll = l.date ? miaSearchLink({ ...state, origin: l.origin, destination: l.destination, departDate: l.date, tripType: "one-way", returnDate: undefined, legs: undefined }) : null;
        return ll ? `${i + 1}) ${l.origin.airport}→${l.destination.airport}: ${ll}` : "";
      }).filter(Boolean).join(" ")
    : "";
  const reply = state.language === "en"
    ? `Perfect — ${summary}. Here are the live options and price for these exact dates: ${legLinks || link}${budgetNote}`
    : state.language === "es"
      ? `Perfecto: ${summary}. Aquí están las opciones y el precio en vivo para estas fechas exactas: ${legLinks || link}${budgetNote}`
      : `Perfeito — ${summary}. Veja as opções e o preço ao vivo nessas datas exatas aqui: ${legLinks || link}${budgetNote}`;
  return { ...base, action: "search", tool: "search_flights", searchLink: link, reply: miaGuardNoInventedFare(reply) };
}

/* ------------------------------------------------------------------ */
/* FISCAL / SUPERVISOR — valida a extração contra a mensagem original  */
/* antes de qualquer resposta/busca. Inconsistência = bloqueia a      */
/* busca e pede confirmação; nunca deixa sair rota errada.             */
/* ------------------------------------------------------------------ */
export function miaFiscalCheck(content: string, state: MiaTripState, prior?: MiaTripState | null, now: Date = new Date()): string[] {
  const violations: string[] = [];
  const norm = depluralize(miaNorm(content));
  const places = findPlaces(norm, depluralize(String(content || "")));
  const distinct = [...new Set(places.map((h) => h.place.airport))];
  // Mesmo "agora" da extração: sem propagar, data dita sem ano
  // ("25 de dezembro") rolava p/ o ano seguinte no fiscal e a
  // perna certa era bloqueada (27/dez/2026).
  const saidDates = miaExtractDates(norm, now, state.language);
  // Mesmo sinal estrutural do parser (segmentos encadeados, ordinais,
  // 2+ datas sem volta): paráfrase sem "depois/then" também é fiscalizada.
  if (!state.legs?.length && state.intent === "flight_search"
      && miaMultiLegSignal(norm, places, saidDates.length))
    violations.push("multi_leg_not_extracted");
  if (state.origin && state.destination && state.origin.airport === state.destination.airport && distinct.length >= 2)
    violations.push("origin_equals_destination_with_alternatives");
  if (/\b(so ida|so de ida|somente ida|apenas ida|sem volta|one way|solo ida|sin regreso)\b/.test(norm)
      && state.tripType === "round-trip")
    violations.push("one_way_phrase_but_round_trip");
  if (state.legs?.length) {
    const openJawFiscal = state.legs.length === 2
      && state.legs[1].destination.airport === state.legs[0].origin.airport
      && state.legs[1].origin.airport !== state.legs[0].destination.airport;
    for (let i = 0; i + 1 < state.legs.length; i++)
      if (!openJawFiscal && state.legs[i].destination.airport !== state.legs[i + 1].origin.airport)
        violations.push("leg_chain_broken");
    if (state.returnDate) violations.push("legs_with_return_date");
    const legAirports = state.legs.flatMap((l) => [l.origin.airport, l.destination.airport]);
    if (distinct.length >= 3 && !distinct.every((a) => legAirports.includes(a)))
      violations.push("leg_missing_mentioned_city");
    // Data de cada perna conferida contra a mensagem: perna sem data,
    // fora de ordem, ou com data que ninguém disse (sem "N dias
    // depois" que a justifique) bloqueia a busca.
    if (state.legs.some((l) => !l.date)) violations.push("leg_date_missing");
    for (let i = 0; i + 1 < state.legs.length; i++)
      if (state.legs[i].date && state.legs[i + 1].date && state.legs[i + 1].date! < state.legs[i].date!)
        violations.push("leg_dates_out_of_order");
    const offsetSaid = new RegExp(`\\b${NUM_RE}\\s+(?:dias|days)\\s+(?:depois|despues|later)\\b`).test(norm);
    if (saidDates.length >= 2 && !offsetSaid
        && state.legs.some((l) => l.date && !saidDates.some((d) => d.date === l.date)))
      violations.push("leg_date_not_in_message");
    if (state.departDate && state.legs[0].date && state.departDate !== state.legs[0].date)
      violations.push("depart_date_not_first_leg");
    // Data dita que não virou perna nem volta registrada não é ignorada.
    if (saidDates.some((d) => !state.legs!.some((l) => l.date === d.date) && d.date !== state.returnDate))
      violations.push("said_date_ignored_with_legs");
  }
  // Origem/destino novos precisam ter sido ditos (ou vir do estado).
  const said = new Set([...distinct, prior?.origin?.airport, prior?.destination?.airport,
    ...(prior?.legs ?? []).flatMap((l) => [l.origin.airport, l.destination.airport])].filter(Boolean));
  if (state.origin && !state.assumed.includes("origin") && said.size && !said.has(state.origin.airport))
    violations.push("origin_not_in_message");
  if (state.destination && said.size && !said.has(state.destination.airport))
    violations.push("destination_not_in_message");
  if (state.departDate && state.returnDate && state.returnDate < state.departDate)
    violations.push("return_before_depart");
  // Inversão origem/destino: cidade com pista de origem ("saindo do Rio")
  // não pode virar destino, nem a de destino ("pra Barcelona") origem.
  const cueBefore = (h: { index: number }) => norm.slice(Math.max(0, h.index - 34), h.index);
  const originCueHit = places.find((h) => /\b(saindo|saio|partindo|parto|saliendo|salgo|leaving|departing|from|desde|origem|origen|origin)\b[^.,;]{0,18}$/.test(cueBefore(h)));
  const destCueHit = places.find((h) => h !== originCueHit && /\b(para|pra|pro|to|hacia|voy a|vou pra|vou para|destino|destination)\s*$/.test(cueBefore(h)));
  if (originCueHit && state.destination?.airport === originCueHit.place.airport
      && state.origin?.airport !== originCueHit.place.airport)
    violations.push("origin_destination_inverted");
  if (originCueHit && destCueHit && state.origin?.airport === destCueHit.place.airport
      && state.destination?.airport === originCueHit.place.airport)
    violations.push("origin_destination_inverted");
  // Origem inventada: Newark assumido quando outra origem foi dita.
  if (originCueHit && state.origin && state.assumed.includes("origin")
      && state.origin.airport !== originCueHit.place.airport)
    violations.push("invented_origin");
  return [...new Set(violations)];
}

/** Fiscal de SAÍDA: recusa de produto que a agência vende nunca chega
 * ao cliente ("não consigo cruzeiro, sou especializado em voos"). */
export function miaFiscalReplyCheck(content: string, reply: string | null, state?: MiaTripState): string[] {
  if (!reply) return [];
  const violations: string[] = [];
  const productWord = /\b(cruzeiro|cruise|crucero|hotel|pacote|package|paquete|universal|parque|trem|train|tren|passeio|tour|excursao|transfer|traslado|seguro viagem|travel insurance|aluguel de carro|car rental|disney)\b/i;
  const refusal = /(nao consigo|não consigo|nao faco|não faço|especializado em voos|so (faco|trabalho com) voos|s[oó] voos|only (flights|flight)|speciali[sz]ed in flights|can'?t (book|search|help with)|no puedo|especializado en vuelos|solo vuelos)/i;
  if ((productWord.test(content) || (state && MIA_AGENCY_PRODUCTS.includes(state.intent))) && refusal.test(reply))
    violations.push("product_refused");
  // Pergunta redundante: destino já dito e resposta pede destino de novo.
  if (state?.destination && /(para onde|pra onde|where.*travel|adonde|a donde)/i.test(reply)
      && !reply.includes(state.destination.city)
      && !reply.includes(miaCityLabel(state.destination, state.language)))
    violations.push("redundant_destination_question");
  if ((state?.departDate || state?.travelMonth) && /(em que dia|quais as datas|what dates|que fechas|qué fechas)/i.test(reply))
    violations.push("redundant_date_question");
  return violations;
}

const FISCAL_Q: Record<MiaLang, string> = {
  pt: "Só pra não pesquisar a rota errada: me confirma a ordem das cidades e as datas de cada trecho?",
  en: "Just so I don't search the wrong route: could you confirm the order of the cities and the date of each leg?",
  es: "Para no buscar la ruta equivocada: ¿me confirmas el orden de las ciudades y la fecha de cada tramo?",
};

/** Atalho usado pelas rotas: extrai, atualiza estado, decide.
 * reply=null => fluxo existente (BV/LLM) segue sem interferência. */
export function miaSemanticTurn(
  content: string,
  prior?: MiaTripState | null,
  opts: MiaTurnOpts = {},
): { extraction: MiaExtraction; decision: MiaDecision } {
  const extraction = miaExtract(content, prior, opts);
  let decision = miaDecide(extraction.state, opts);
  // FISCAL: nenhuma busca/resposta sai inconsistente com a mensagem.
  const fiscal = miaFiscalCheck(content, decision.state, prior, opts.now ?? new Date());
  decision.state.fiscal = fiscal;
  const replyFiscal = miaFiscalReplyCheck(content, decision.reply, decision.state);
  if (replyFiscal.includes("product_refused") && INTERNAL_PAGE[decision.state.intent]) {
    decision = { ...decision, reply: miaProductReply(decision.state),
      errors: [...decision.errors, { code: "fiscal:product_refused", field: "product" }] };
    decision.state.fiscal = [...fiscal, ...replyFiscal];
  }
  if (fiscal.length && decision.action === "search") {
    const question = FISCAL_Q[decision.state.language];
    decision = { ...decision, action: "clarify", tool: "ask_missing",
      errors: fiscal.map((code) => ({ code: `fiscal:${code}`, field: "route" })),
      searchLink: null, question, reply: question };
  }
  miaSemanticLog({
    intent: decision.state.intent, action: decision.action, tool: decision.tool,
    mentioned: extraction.mentioned, missing: decision.missing,
    errors: decision.errors.map((e) => e.code),
    origin: decision.state.origin?.airport, destination: decision.state.destination?.airport,
    departDate: decision.state.departDate, tripType: decision.state.tripType,
    adults: decision.state.adults, children: decision.state.children ?? 0, infants: decision.state.infants ?? 0,
  });
  // Sem nenhum campo de viagem dito e sem estado prévio: não sequestra a
  // conversa — exceto trava de segurança/operação/pagamento, que respondem.
  const hasTripSignal = extraction.mentioned.some((m) => ["origin", "destination", "departDate", "returnDate", "tripType", "adults", "children", "infants", "budget", "security", "unauthorizedOp", "paymentInfo", "memoryRecall", "flexibleDates", "baggage", "cabin", "intent", "travelMonth", "stayDays", "productRegion"].includes(m));
  if (!hasTripSignal && !prior?.destination && decision.action !== "handoff")
    decision.reply = null;
  if (decision.action === "pass_through" || decision.action === "handoff")
    decision.reply = null;
  return { extraction, decision };
}

/* ------------------------------------------------------------------ */
/* Log interno do motor (sem conteúdo da mensagem)                     */
/* ------------------------------------------------------------------ */

export interface MiaSemanticLogEntry {
  at: string;
  intent: MiaIntent;
  action: MiaDecision["action"];
  tool: MiaDecision["tool"];
  mentioned: string[];
  missing: MiaMissingField[];
  errors: string[];
  origin?: string;
  destination?: string;
  departDate?: string;
  tripType?: MiaTripType;
  adults?: number;
  children: number;
  infants: number;
  provider?: string;
}
const logRing: MiaSemanticLogEntry[] = [];
export function miaSemanticLog(entry: Omit<MiaSemanticLogEntry, "at">): void {
  const full = { at: new Date().toISOString(), ...entry };
  logRing.push(full);
  if (logRing.length > 200) logRing.shift();
  console.info("[mia-v2]", JSON.stringify(full));
}
export function miaSemanticLogSnapshot(): MiaSemanticLogEntry[] { return [...logRing]; }

/* ------------------------------------------------------------------ */
/* Abstração de provedores: Gemini -> Groq -> local, estado preservado */
/* ------------------------------------------------------------------ */

export interface MiaProvider {
  name: "gemini" | "groq" | "local";
  complete: (messages: Array<{ role: string; content: string }>) => Promise<string>;
}

export interface MiaProviderResult {
  text: string;
  provider: MiaProvider["name"];
  attempts: Array<{ provider: string; ok: boolean; error?: string }>;
  state: MiaTripState;
}

export async function miaRunProviderChain(
  providers: MiaProvider[],
  messages: Array<{ role: string; content: string }>,
  decision: MiaDecision,
): Promise<MiaProviderResult> {
  const attempts: MiaProviderResult["attempts"] = [];
  for (const provider of providers) {
    try {
      const raw = await provider.complete(messages);
      const text = miaGuardNoInventedFare(String(raw || "").trim());
      if (!text) throw new Error("empty response");
      const finalText = decision.action === "search" && decision.searchLink && !text.includes(decision.searchLink)
        ? `${text} ${decision.searchLink}` : text;
      attempts.push({ provider: provider.name, ok: true });
      miaSemanticLog({
        intent: decision.state.intent, action: decision.action, tool: decision.tool,
        mentioned: [], missing: decision.missing, errors: [], provider: provider.name,
        origin: decision.state.origin?.airport, destination: decision.state.destination?.airport,
        departDate: decision.state.departDate, tripType: decision.state.tripType,
        adults: decision.state.adults, children: decision.state.children ?? 0, infants: decision.state.infants ?? 0,
      });
      return { text: finalText, provider: provider.name, attempts, state: decision.state };
    } catch (error) {
      attempts.push({ provider: provider.name, ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  }
  const fallback = decision.reply
    ?? (decision.state.language === "en"
      ? "Tell me the destination and dates and I check the live price for you."
      : decision.state.language === "es"
        ? "Dime el destino y las fechas y reviso el precio en vivo para ti."
        : "Me conta destino e datas que eu confiro o preço ao vivo pra você.");
  return { text: fallback, provider: "local", attempts, state: decision.state };
}

export function miaDefaultProviders(decision: MiaDecision): MiaProvider[] {
  const providers: MiaProvider[] = getChatbotAiChain().map((cfg) => ({
    name: cfg.provider,
    complete: async (messages) => {
      const res: any = await cfg.client.chat.completions.create({
        model: cfg.primaryModel,
        messages: messages as any,
        max_tokens: cfg.provider === "groq" ? 300 : 512,
      } as any);
      return res?.choices?.[0]?.message?.content ?? "";
    },
  }));
  providers.push({
    name: "local",
    complete: async () => decision.reply ?? "",
  });
  return providers;
}

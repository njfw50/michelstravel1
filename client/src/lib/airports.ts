/* ────────────────────────────────────────────────────────────────────
   P0-2 (Rodada 9 — VENDAS): cache curado de aeroportos p/ o
   autocomplete. A rota /api/places/search depende do token Duffel e
   devolve [] quando o token não está ativo (caso do preview) — o
   cliente digitava e nunca via sugestão nenhuma. Este cache local
   garante sugestões instantâneas para os aeroportos que a agência
   mais vende; os resultados da API, quando respondem, vêm primeiro
   e são mesclados (sem duplicar IATA).
   Busca insensível a acento sobre nome/cidade/IATA/país/aliases.
   ──────────────────────────────────────────────────────────────────── */

export interface CuratedAirport {
  iata: string;
  city: string;
  name: string;
  country: string;
  /** Grafias alternativas que o cliente pode digitar (ex. "São Francisco" p/ SFO). */
  aliases?: string[];
}

export interface PlaceSuggestion {
  id: string;
  name: string;
  iataCode: string;
  cityName: string;
  countryName: string;
  type: string;
}

export const CURATED_AIRPORTS: CuratedAirport[] = [
  { iata: "EWR", city: "Newark", name: "Newark Liberty International", country: "Estados Unidos" },
  { iata: "JFK", city: "New York", name: "John F. Kennedy International", country: "Estados Unidos", aliases: ["Nova York", "Nova Iorque"] },
  { iata: "LGA", city: "New York", name: "LaGuardia", country: "Estados Unidos", aliases: ["Nova York", "Nova Iorque"] },
  { iata: "BOS", city: "Boston", name: "Boston Logan International", country: "Estados Unidos" },
  { iata: "PHL", city: "Philadelphia", name: "Philadelphia International", country: "Estados Unidos", aliases: ["Filadélfia"] },
  { iata: "BWI", city: "Baltimore", name: "Baltimore/Washington International", country: "Estados Unidos" },
  { iata: "IAD", city: "Washington", name: "Washington Dulles International", country: "Estados Unidos" },
  { iata: "DCA", city: "Washington", name: "Ronald Reagan Washington National", country: "Estados Unidos" },
  { iata: "CLT", city: "Charlotte", name: "Charlotte Douglas International", country: "Estados Unidos" },
  { iata: "ATL", city: "Atlanta", name: "Hartsfield-Jackson Atlanta International", country: "Estados Unidos" },
  { iata: "MIA", city: "Miami", name: "Miami International", country: "Estados Unidos" },
  { iata: "FLL", city: "Fort Lauderdale", name: "Fort Lauderdale-Hollywood International", country: "Estados Unidos" },
  { iata: "MCO", city: "Orlando", name: "Orlando International", country: "Estados Unidos" },
  { iata: "TPA", city: "Tampa", name: "Tampa International", country: "Estados Unidos" },
  { iata: "ORD", city: "Chicago", name: "Chicago O'Hare International", country: "Estados Unidos" },
  { iata: "DFW", city: "Dallas", name: "Dallas/Fort Worth International", country: "Estados Unidos" },
  { iata: "IAH", city: "Houston", name: "George Bush Intercontinental", country: "Estados Unidos" },
  { iata: "DEN", city: "Denver", name: "Denver International", country: "Estados Unidos" },
  { iata: "LAS", city: "Las Vegas", name: "Harry Reid International", country: "Estados Unidos" },
  { iata: "LAX", city: "Los Angeles", name: "Los Angeles International", country: "Estados Unidos" },
  { iata: "SFO", city: "San Francisco", name: "San Francisco International", country: "Estados Unidos", aliases: ["São Francisco"] },
  { iata: "SEA", city: "Seattle", name: "Seattle-Tacoma International", country: "Estados Unidos" },
  { iata: "GRU", city: "São Paulo", name: "São Paulo/Guarulhos International", country: "Brasil", aliases: ["Sao Paulo"] },
  { iata: "CGH", city: "São Paulo", name: "São Paulo/Congonhas", country: "Brasil", aliases: ["Sao Paulo"] },
  { iata: "GIG", city: "Rio de Janeiro", name: "Rio de Janeiro/Galeão International", country: "Brasil" },
  { iata: "SDU", city: "Rio de Janeiro", name: "Rio de Janeiro/Santos Dumont", country: "Brasil" },
  { iata: "BSB", city: "Brasília", name: "Brasília International", country: "Brasil", aliases: ["Brasilia"] },
  { iata: "CNF", city: "Belo Horizonte", name: "Belo Horizonte/Confins International", country: "Brasil" },
  { iata: "SSA", city: "Salvador", name: "Salvador International", country: "Brasil" },
  { iata: "REC", city: "Recife", name: "Recife/Guararapes International", country: "Brasil" },
  { iata: "FOR", city: "Fortaleza", name: "Fortaleza International", country: "Brasil" },
  { iata: "POA", city: "Porto Alegre", name: "Porto Alegre/Salgado Filho International", country: "Brasil" },
  { iata: "CWB", city: "Curitiba", name: "Curitiba/Afonso Pena International", country: "Brasil" },
  { iata: "FLN", city: "Florianópolis", name: "Florianópolis International", country: "Brasil", aliases: ["Florianopolis"] },
  { iata: "VIX", city: "Vitória", name: "Vitória International", country: "Brasil", aliases: ["Vitoria"] },
  { iata: "MAO", city: "Manaus", name: "Manaus/Eduardo Gomes International", country: "Brasil" },
  { iata: "BEL", city: "Belém", name: "Belém International", country: "Brasil", aliases: ["Belem"] },
  { iata: "MCZ", city: "Maceió", name: "Maceió/Zumbi dos Palmares International", country: "Brasil", aliases: ["Maceio"] },
  { iata: "NAT", city: "Natal", name: "Natal International", country: "Brasil" },
  { iata: "SLZ", city: "São Luís", name: "São Luís International", country: "Brasil", aliases: ["Sao Luis"] },
  { iata: "JPA", city: "João Pessoa", name: "João Pessoa International", country: "Brasil", aliases: ["Joao Pessoa"] },
  { iata: "LIS", city: "Lisboa", name: "Lisboa Humberto Delgado", country: "Portugal", aliases: ["Lisbon"] },
  { iata: "OPO", city: "Porto", name: "Porto Francisco Sá Carneiro", country: "Portugal", aliases: ["Oporto"] },
  { iata: "MAD", city: "Madri", name: "Madri-Barajas", country: "Espanha", aliases: ["Madrid"] },
  { iata: "BCN", city: "Barcelona", name: "Barcelona-El Prat", country: "Espanha" },
  { iata: "LHR", city: "Londres", name: "Londres Heathrow", country: "Reino Unido", aliases: ["London"] },
  { iata: "CDG", city: "Paris", name: "Paris Charles de Gaulle", country: "França" },
  { iata: "AMS", city: "Amsterdã", name: "Amsterdã Schiphol", country: "Países Baixos", aliases: ["Amsterdam"] },
  { iata: "FRA", city: "Frankfurt", name: "Frankfurt am Main", country: "Alemanha" },
  { iata: "FCO", city: "Roma", name: "Roma Fiumicino", country: "Itália", aliases: ["Rome"] },
  { iata: "MXP", city: "Milão", name: "Milão Malpensa", country: "Itália", aliases: ["Milan", "Milao"] },
  { iata: "VCE", city: "Veneza", name: "Veneza Marco Polo", country: "Itália", aliases: ["Venice", "Venezia"] },
  { iata: "ZRH", city: "Zurique", name: "Zurique", country: "Suíça", aliases: ["Zurich"] },
  { iata: "DUB", city: "Dublin", name: "Dublin", country: "Irlanda" },
  { iata: "ATH", city: "Atenas", name: "Atenas Eleftherios Venizelos", country: "Grécia", aliases: ["Athens"] },
  { iata: "MEX", city: "Cidade do México", name: "Cidade do México International", country: "México", aliases: ["Mexico City"] },
  { iata: "CUN", city: "Cancún", name: "Cancún International", country: "México", aliases: ["Cancun"] },
  { iata: "PUJ", city: "Punta Cana", name: "Punta Cana International", country: "República Dominicana" },
  { iata: "SDQ", city: "Santo Domingo", name: "Santo Domingo/Las Américas International", country: "República Dominicana" },
  { iata: "PTY", city: "Cidade do Panamá", name: "Panamá/Tocumen International", country: "Panamá", aliases: ["Panama City"] },
  { iata: "BOG", city: "Bogotá", name: "Bogotá El Dorado International", country: "Colômbia", aliases: ["Bogota"] },
  { iata: "MDE", city: "Medellín", name: "Medellín José María Córdova International", country: "Colômbia", aliases: ["Medellin"] },
  { iata: "LIM", city: "Lima", name: "Lima Jorge Chávez International", country: "Peru" },
  { iata: "SCL", city: "Santiago", name: "Santiago Arturo Merino Benítez International", country: "Chile" },
  { iata: "EZE", city: "Buenos Aires", name: "Buenos Aires Ezeiza International", country: "Argentina" },
  { iata: "YYZ", city: "Toronto", name: "Toronto Pearson International", country: "Canadá" },
  // Interior do Brasil (MIA Sênior completa, 13/dez/2026): destinos que o
  // idoso pede pelo nome da cidade — sem isto a MIA não resolvia o trecho.
  { iata: "VCP", city: "Campinas", name: "Campinas/Viracopos International", country: "Brasil" },
  { iata: "CGR", city: "Campo Grande", name: "Campo Grande International", country: "Brasil" },
  { iata: "GYN", city: "Goiânia", name: "Goiânia/Santa Genoveva", country: "Brasil", aliases: ["Goiania"] },
  { iata: "CGB", city: "Cuiabá", name: "Cuiabá/Marechal Rondon International", country: "Brasil", aliases: ["Cuiaba"] },
  { iata: "PMW", city: "Palmas", name: "Palmas/Brigadeiro Lysias Rodrigues", country: "Brasil" },
  { iata: "AJU", city: "Aracaju", name: "Aracaju/Santa Maria", country: "Brasil" },
  { iata: "THE", city: "Teresina", name: "Teresina/Senador Petrônio Portella", country: "Brasil" },
  { iata: "BPS", city: "Porto Seguro", name: "Porto Seguro", country: "Brasil" },
  { iata: "IOS", city: "Ilhéus", name: "Ilhéus/Jorge Amado", country: "Brasil", aliases: ["Ilheus"] },
  { iata: "UDI", city: "Uberlândia", name: "Uberlândia/Tenente Coronel Aviador César Bombonato", country: "Brasil", aliases: ["Uberlandia"] },
  { iata: "RAO", city: "Ribeirão Preto", name: "Ribeirão Preto/Leite Lopes", country: "Brasil", aliases: ["Ribeirao Preto"] },
  { iata: "SJP", city: "São José do Rio Preto", name: "São José do Rio Preto/Prof. Eribelto Manoel Reino", country: "Brasil" },
  { iata: "LDB", city: "Londrina", name: "Londrina/Governador José Richa", country: "Brasil" },
  { iata: "MGF", city: "Maringá", name: "Maringá/Sílvio Name Júnior", country: "Brasil", aliases: ["Maringa"] },
  { iata: "JOI", city: "Joinville", name: "Joinville/Lauro Carneiro de Loyola", country: "Brasil" },
  { iata: "NVT", city: "Navegantes", name: "Navegantes/Ministro Victor Konder International", country: "Brasil" },
  { iata: "XAP", city: "Chapecó", name: "Chapecó/Serafin Enoss Bertaso", country: "Brasil", aliases: ["Chapeco"] },
  { iata: "CXJ", city: "Caxias do Sul", name: "Caxias do Sul/Hugo Cantergiani", country: "Brasil" },
  { iata: "JDO", city: "Juazeiro do Norte", name: "Juazeiro do Norte/Orlando Bezerra de Menezes", country: "Brasil" },
  { iata: "CPV", city: "Campina Grande", name: "Campina Grande/João Suassuna", country: "Brasil" },
  { iata: "PNZ", city: "Petrolina", name: "Petrolina/Senador Nilo Coelho", country: "Brasil" },
  { iata: "STM", city: "Santarém", name: "Santarém/Maestro Wilson Fonseca", country: "Brasil", aliases: ["Santarem"] },
  { iata: "PVH", city: "Porto Velho", name: "Porto Velho/Governador Jorge Teixeira de Oliveira International", country: "Brasil" },
  { iata: "RBR", city: "Rio Branco", name: "Rio Branco/Plácido de Castro International", country: "Brasil" },
  { iata: "MCP", city: "Macapá", name: "Macapá/Alberto Alcolumbre International", country: "Brasil", aliases: ["Macapa"] },
  { iata: "BVB", city: "Boa Vista", name: "Boa Vista/Atlas Brasil Cantanhede International", country: "Brasil" },
];

const BY_IATA = new Map(CURATED_AIRPORTS.map((a) => [a.iata, a]));

/** Minúsculas, sem acento — "São Paulo" e "sao paulo" viram a mesma chave. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function getAirportByIata(iata: string): CuratedAirport | undefined {
  return BY_IATA.get(iata.trim().toUpperCase());
}

export function isKnownIata(code: string): boolean {
  return BY_IATA.has(code.trim().toUpperCase());
}

function toPlace(a: CuratedAirport): PlaceSuggestion {
  return {
    id: `local-${a.iata}`,
    name: a.name,
    iataCode: a.iata,
    cityName: a.city,
    countryName: a.country,
    type: "airport",
  };
}

/** Busca local no cache curado. IATA exato primeiro, depois cidade/
    nome que começa com a busca, depois substring em qualquer campo. */
export function searchLocalAirports(query: string, limit = 8): PlaceSuggestion[] {
  const q = normalizeSearchText(query);
  if (q.length < 2) return [];
  const scored: Array<{ airport: CuratedAirport; score: number }> = [];
  for (const airport of CURATED_AIRPORTS) {
    const haystacks = [airport.iata, airport.city, airport.name, airport.country, ...(airport.aliases || [])].map(normalizeSearchText);
    if (normalizeSearchText(airport.iata) === q) {
      scored.push({ airport, score: 0 });
      continue;
    }
    if (haystacks.some((h) => h.startsWith(q))) {
      scored.push({ airport, score: 1 });
      continue;
    }
    if (haystacks.some((h) => h.includes(q))) {
      scored.push({ airport, score: 2 });
    }
  }
  scored.sort((a, b) => a.score - b.score || a.airport.city.localeCompare(b.airport.city));
  return scored.slice(0, limit).map((s) => toPlace(s.airport));
}

/** Extrai um IATA de texto livre digitado: "EWR", "Newark (EWR)" ou o
    nome exato de uma cidade sem ambiguidade ("Newark" → EWR).
    "São Paulo" é ambíguo (GRU/CGH) e devolve null — o cliente escolhe
    na lista. Devolve null quando não dá p/ resolver com certeza. */
export function resolveAirportCode(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const text = raw.trim();
  if (!text) return null;
  const paren = text.match(/\(([A-Za-z]{3})\)/);
  if (paren && isKnownIata(paren[1])) return paren[1].toUpperCase();
  if (/^[A-Za-z]{3}$/.test(text) && isKnownIata(text)) return text.toUpperCase();
  const normalized = normalizeSearchText(text);
  const exactCity = CURATED_AIRPORTS.filter(
    (a) => normalizeSearchText(a.city) === normalized || normalizeSearchText(a.name) === normalized,
  );
  const unique = new Map(exactCity.map((a) => [a.iata, a]));
  if (unique.size === 1) return [...unique.keys()][0];
  return null;
}

const SPOKEN_IATA_HOMOPHONES: Record<string, string> = {
  "were ewe": "EWR",
  "ewe r": "EWR",
  "ew r": "EWR",
  "e w r": "EWR",
  "you are": "EWR",
  "newark": "EWR",
  "j f k": "JFK",
  "jeff k": "JFK",
  "l g a": "LGA",
  "g r u": "GRU",
  "g i g": "GIG",
  "m c o": "MCO",
  "m i a": "MIA",
  "l i s": "LIS",
  "c d g": "CDG",
};

/** Resolve alternativas de reconhecimento de voz (ex.: "were ewe", "e w r",
    "Newark") para um aeroporto do cache curado. */
export function resolveSpokenAirport(transcripts: string[]): PlaceSuggestion | null {
  for (const raw of transcripts) {
    if (!raw) continue;
    const cleaned = normalizeSearchText(raw).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    if (!cleaned) continue;

    // 1. Dicionário de homófonos de soletração IATA
    const homophoneIata = SPOKEN_IATA_HOMOPHONES[cleaned];
    if (homophoneIata) {
      const hit = CURATED_AIRPORTS.find((a) => a.iata === homophoneIata);
      if (hit) return toPlace(hit);
    }

    // 2. Letras soletradas separadas por espaço ("e w r" -> "EWR")
    const collapsed = cleaned.replace(/\s+/g, "");
    if (/^[a-z]{3}$/.test(collapsed) && isKnownIata(collapsed)) {
      const hit = CURATED_AIRPORTS.find((a) => a.iata === collapsed.toUpperCase());
      if (hit) return toPlace(hit);
    }

    // 3. Resolução exata por código ou nome de cidade
    const directCode = resolveAirportCode(cleaned);
    if (directCode) {
      const hit = CURATED_AIRPORTS.find((a) => a.iata === directCode);
      if (hit) return toPlace(hit);
    }

    // 4. Match único de alta confiança no cache local
    const matches = searchLocalAirports(cleaned, 2);
    if (matches.length === 1) return matches[0];
  }
  return null;
}

/** Returns all curated airports matching an ambiguous multi-airport city
    (e.g., "São Paulo" -> [GRU, CGH], "New York" -> [JFK, LGA],
    "London" -> [LHR, LGW]) without guessing silently. */
export function findAmbiguousAirports(transcripts: string[]): PlaceSuggestion[] {
  for (const raw of transcripts) {
    if (!raw) continue;
    const cleaned = normalizeSearchText(raw)
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (cleaned.length < 2) continue;

    // Exact city or alias match across CURATED_AIRPORTS
    const cityMatches = CURATED_AIRPORTS.filter(
      (a) =>
        normalizeSearchText(a.city) === cleaned ||
        (a.aliases || []).some((al) => normalizeSearchText(al) === cleaned),
    );
    const uniqueByIata = new Map<string, CuratedAirport>();
    for (const a of cityMatches) {
      if (!uniqueByIata.has(a.iata)) uniqueByIata.set(a.iata, a);
    }
    if (uniqueByIata.size >= 2) {
      return Array.from(uniqueByIata.values()).map(toPlace);
    }

    // Broad local search fallback when multiple airports share the same city
    const broad = searchLocalAirports(cleaned, 6);
    if (broad.length >= 2) {
      const cities = new Set(broad.map((b) => normalizeSearchText(b.cityName || b.name)));
      if (cities.size === 1) return broad;
    }
  }
  return [];
}

/** Unified voice resolver: returns either a single resolved airport,
    an ambiguous multi-airport list for user disambiguation, or none. */
export function resolveSpokenAirports(transcripts: string[]):
  | { kind: "single"; place: PlaceSuggestion }
  | { kind: "ambiguous"; cityLabel: string; options: PlaceSuggestion[] }
  | { kind: "none" } {
  const single = resolveSpokenAirport(transcripts);
  if (single) return { kind: "single", place: single };

  const ambiguous = findAmbiguousAirports(transcripts);
  if (ambiguous.length >= 2) {
    const cityLabel = ambiguous[0].cityName || ambiguous[0].name;
    return { kind: "ambiguous", cityLabel, options: ambiguous };
  }
  return { kind: "none" };
}

/** O que o formulário de busca aceita como aeroporto: o IATA resolvido
    do texto digitado, ou o próprio texto quando já são 3 letras (a API
    de tarifas valida o restante). Null = não resolvível — o cliente
    precisa escolher na lista de sugestões. */
export function resolveSearchAirportCode(raw: string | undefined | null): string | null {
  const resolved = resolveAirportCode(raw);
  if (resolved) return resolved;
  const text = (raw || "").trim();
  if (/^[A-Za-z]{3}$/.test(text)) return text.toUpperCase();
  return null;
}

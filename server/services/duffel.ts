import { Duffel } from "@duffel/api";
import { type FlightOffer, type FlightSearchParams, type FlightSlice, type FlightSegment, type FlightPassengerInfo, type SeatMap, type SeatMapCabin, type OrderSyncResult, type FlightAvailableService } from "@shared/schema";
import { db } from "../db";
import { buildCustomerCardPayment } from "./duffelCustomerCard";
import { validPassengerCounts, validSearchAges } from "./flightCheckout";
import { siteSettings } from "@shared/schema";

const DUFFEL_BASE = "https://api.duffel.com";

const CITY_NAME_FALLBACK: Record<string, string> = {
  JFK: "New York", EWR: "Newark", LGA: "New York",
  LAX: "Los Angeles", SFO: "San Francisco", ORD: "Chicago",
  MIA: "Miami", ATL: "Atlanta", DFW: "Dallas", DEN: "Denver",
  SEA: "Seattle", BOS: "Boston", IAD: "Washington", DCA: "Washington",
  MCO: "Orlando", PHL: "Philadelphia", IAH: "Houston", MSP: "Minneapolis",
  DTW: "Detroit", CLT: "Charlotte", PHX: "Phoenix", SAN: "San Diego",
  TPA: "Tampa", FLL: "Fort Lauderdale", BWI: "Baltimore", SLC: "Salt Lake City",
  ONT: "Ontario", BUR: "Burbank", LGB: "Long Beach", SNA: "Santa Ana",
  GRU: "São Paulo", GIG: "Rio de Janeiro", BSB: "Brasília",
  CNF: "Belo Horizonte", SSA: "Salvador", REC: "Recife",
  FOR: "Fortaleza", CWB: "Curitiba", POA: "Porto Alegre",
  LHR: "London", LGW: "London", STN: "London", LTN: "London",
  CDG: "Paris", ORY: "Paris",
  FCO: "Rome", MXP: "Milan", LIN: "Milan",
  MAD: "Madrid", BCN: "Barcelona",
  LIS: "Lisbon", OPO: "Porto",
  AMS: "Amsterdam", FRA: "Frankfurt", MUC: "Munich",
  ZRH: "Zurich", VIE: "Vienna", BRU: "Brussels",
  CPH: "Copenhagen", OSL: "Oslo", ARN: "Stockholm", HEL: "Helsinki",
  IST: "Istanbul", ATH: "Athens", DUB: "Dublin",
  NRT: "Tokyo", HND: "Tokyo", KIX: "Osaka",
  ICN: "Seoul", GMP: "Seoul",
  PEK: "Beijing", PVG: "Shanghai", HKG: "Hong Kong",
  SIN: "Singapore", BKK: "Bangkok", KUL: "Kuala Lumpur",
  DEL: "New Delhi", BOM: "Mumbai",
  DXB: "Dubai", DOH: "Doha", AUH: "Abu Dhabi",
  JNB: "Johannesburg", CPT: "Cape Town", CAI: "Cairo",
  SYD: "Sydney", MEL: "Melbourne", AKL: "Auckland",
  CUN: "Cancún", MEX: "Mexico City", GDL: "Guadalajara",
  BOG: "Bogotá", SCL: "Santiago", LIM: "Lima", EZE: "Buenos Aires",
  PTY: "Panama City", SJO: "San José", HAV: "Havana",
  YYZ: "Toronto", YVR: "Vancouver", YUL: "Montreal",
};

function getCityName(iataCode: string, airportLookup?: { cityName?: string | null }, duffelCityName?: string | null): string {
  if (airportLookup?.cityName) return airportLookup.cityName;
  if (duffelCityName) return duffelCityName;
  return CITY_NAME_FALLBACK[iataCode] || iataCode;
}

function safeFlightNumber(carrierCode: string | null | undefined, flightNum: string | null | undefined): string {
  const code = carrierCode || "";
  const num = flightNum || "";
  if (!code && !num) return "";
  if (!num) return code;
  return `${code}${num}`;
}


/** Bagagem incluída por perna: mínimo por tipo entre todos os
 *  segmentos/passageiros da slice (conservador, nunca promete a mais).
 *  Antes só o 1º segmento da 1ª perna era lido — volta diferente sumia. */
export function sliceBaggages(slice: any): { type: string; quantity: number }[] {
  const byType = new Map<string, number>();
  for (const seg of slice?.segments || []) {
    for (const pax of seg.passengers || []) {
      const totals = new Map<string, number>();
      for (const b of pax.baggages || []) {
        totals.set(b.type || "checked", (totals.get(b.type || "checked") || 0) + (b.quantity ?? 0));
      }
      for (const [type, qty] of totals) {
        byType.set(type, Math.min(byType.get(type) ?? qty, qty));
      }
    }
  }
  return [...byType.entries()].map(([type, quantity]) => ({ type, quantity }));
}

function getTestToken(): string {
  return process.env.DUFFEL_API_TOKEN || '';
}

function getLiveToken(): string {
  return process.env.DUFFEL_LIVE_TOKEN || '';
}

let _currentTestMode: boolean = true;

export async function loadTestModeSetting(): Promise<boolean> {
  try {
    const [settings] = await db.select().from(siteSettings).limit(1);
    _currentTestMode = settings?.testMode ?? true;
    return _currentTestMode;
  } catch {
    return true;
  }
}

export function setTestModeCache(value: boolean) {
  _currentTestMode = value;
}

export type DuffelProviderErrorCode =
  | "missing_api_token"
  | "invalid_access_token"
  | "validation_error"
  | "rate_limit_exceeded"
  | "http_5xx"
  | "network_error";

export type FlightSearchResult =
  | {
      status: "ok";
      offers: FlightOffer[];
      offerRequestId: string;
      liveMode: boolean;
    }
  | {
      status: "no_offers";
      offers: [];
      offerRequestId: string;
      liveMode: boolean;
    }
  | {
      status: "invalid_query";
      offers: [];
      offerRequestId: null;
      liveMode: boolean;
      code: string;
      field?: string;
      message: string;
    }
  | {
      status: "provider_error";
      offers: [];
      offerRequestId: null;
      liveMode: boolean;
      code: DuffelProviderErrorCode;
      retryable: boolean;
      requestId?: string;
      message: string;
    };

export type PlaceSearchResult =
  | {
      status: "ok";
      places: any[];
      liveMode: boolean;
    }
  | {
      status: "no_offers";
      places: [];
      liveMode: boolean;
    }
  | {
      status: "invalid_query";
      places: [];
      liveMode: boolean;
      code: string;
      field?: string;
      message: string;
    }
  | {
      status: "provider_error";
      places: [];
      liveMode: boolean;
      code: DuffelProviderErrorCode;
      retryable: boolean;
      requestId?: string;
      message: string;
    };

export function getActiveToken(): string {
  if (_currentTestMode) {
    return getTestToken();
  }
  const live = getLiveToken();
  if (live) return live;
  console.warn("[WARNING] Production mode active but no DUFFEL_LIVE_TOKEN found - Duffel calls will fail");
  return '';
}

function getActiveDuffelClient(): Duffel {
  const token = getActiveToken();
  if (!token) throw new Error("Duffel token is not configured.");
  return new Duffel({ token });
}

function classifyDuffelError(error: any): {
  code: DuffelProviderErrorCode;
  retryable: boolean;
  requestId?: string;
  message: string;
} {
  const status: number | undefined =
    error?.meta?.status ?? error?.status ?? error?.response?.status;
  const requestId: string | undefined =
    error?.meta?.request_id ??
    error?.headers?.["x-request-id"] ??
    error?.response?.headers?.get?.("x-request-id");

  if (status === 401 || status === 403) {
    return {
      code: "invalid_access_token",
      retryable: false,
      requestId,
      message: "Flight provider authentication failed.",
    };
  }
  if (status === 422) {
    return {
      code: "validation_error",
      retryable: false,
      requestId,
      message: "Invalid flight search parameters rejected by provider.",
    };
  }
  if (status === 429) {
    return {
      code: "rate_limit_exceeded",
      retryable: true,
      requestId,
      message: "Flight provider rate limit exceeded. Please retry shortly.",
    };
  }
  if (typeof status === "number" && status >= 500 && status <= 599) {
    return {
      code: "http_5xx",
      retryable: status === 503 || status === 504 || status === 502 || status === 500,
      requestId,
      message: "Flight provider temporarily unavailable.",
    };
  }
  return {
    code: "network_error",
    retryable: true,
    requestId,
    message: "Network or timeout error while contacting flight provider.",
  };
}

const headers = () => ({
  'Accept': 'application/json',
  'Accept-Encoding': 'gzip',
  'Duffel-Version': 'v2',
  'Authorization': `Bearer ${getActiveToken()}`
});

export function isTestMode(): boolean {
  return _currentTestMode;
}

export function activeTokenIsTest(): boolean {
  const token = getActiveToken();
  return token.startsWith('duffel_test_') || !token;
}

export function hasLiveToken(): boolean {
  const live = getLiveToken();
  return !!live && live.startsWith('duffel_live_');
}

export function hasTestToken(): boolean {
  const test = getTestToken();
  return !!test && test.startsWith('duffel_test_');
}

export interface DuffelAirline {
  id: string;
  name: string;
  iataCode: string | null;
  logoUrl: string | null;
  logoSymbolUrl: string | null;
  conditionsUrl: string | null;
}

export interface DuffelAirport {
  id: string;
  name: string;
  iataCode: string | null;
  icaoCode: string | null;
  cityName: string | null;
  countryName: string | null;
  latitude: number | null;
  longitude: number | null;
  timeZone: string | null;
}

export interface DuffelAircraft {
  id: string;
  name: string;
  iataCode: string | null;
}

let airlinesCache: DuffelAirline[] = [];
let airlinesCacheTime = 0;
let airportsCacheMap: Map<string, DuffelAirport> = new Map();
let airportsCacheTime = 0;
let aircraftCache: DuffelAircraft[] = [];
let aircraftCacheTime = 0;
let placeSuggestionsCache: Map<string, { timestamp: number; results: any[] }> = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000;
const PLACE_SUGGESTIONS_TTL = 6 * 60 * 60 * 1000;
const OFFER_EXPIRY_GRACE_MS = 45 * 1000;
const CATALOG_VALIDATION_BATCH_SIZE = 6;
const CATALOG_DEFAULT_LIMIT = 50;
const CATALOG_REFRESH_LIMIT = 14;
const SPIRIT_PRICE_WINDOW_ABSOLUTE = 35;
const SPIRIT_PRICE_WINDOW_RATIO = 0.08;

async function duffelGet(path: string) {
  const res = await fetch(`${DUFFEL_BASE}${path}`, { headers: headers() });
  if (!res.ok) {
    const body = await res.text();
    console.error(`Duffel API error ${path}: ${res.status}`, body);
    throw new Error(`Duffel API error: ${res.status}`);
  }
  return res.json();
}

async function duffelPaginate(path: string, limit = 200): Promise<any[]> {
  const all: any[] = [];
  let after: string | null = null;
  
  while (true) {
    const url = after 
      ? `${path}?limit=${limit}&after=${after}` 
      : `${path}?limit=${limit}`;
    
    const data = await duffelGet(url);
    all.push(...data.data);
    
    if (data.meta?.after) {
      after = data.meta.after;
    } else {
      break;
    }
    
    if (all.length > 5000) break;
  }
  
  return all;
}

export async function getAirlines(): Promise<DuffelAirline[]> {
  if (airlinesCache.length > 0 && Date.now() - airlinesCacheTime < CACHE_TTL) {
    return airlinesCache;
  }
  
  if (!getActiveToken()) return [];
  
  try {
    console.log(`Fetching airlines from Duffel API (${_currentTestMode ? 'TEST' : 'LIVE'} mode)...`);
    const raw = await duffelPaginate("/air/airlines");
    
    airlinesCache = raw.map((a: any) => ({
      id: a.id,
      name: a.name,
      iataCode: a.iata_code,
      logoUrl: a.logo_lockup_url || null,
      logoSymbolUrl: a.logo_symbol_url || null,
      conditionsUrl: a.conditions_of_carriage_url || null,
    }));
    airlinesCacheTime = Date.now();
    
    console.log(`Cached ${airlinesCache.length} airlines`);
    return airlinesCache;
  } catch (error) {
    console.error("Failed to fetch airlines:", error);
    return airlinesCache;
  }
}

export async function getAirports(): Promise<DuffelAirport[]> {
  if (airportsCacheMap.size > 0 && Date.now() - airportsCacheTime < CACHE_TTL) {
    return Array.from(airportsCacheMap.values());
  }

  if (!getActiveToken()) return [];

  try {
    console.log(`Fetching airports from Duffel API (${_currentTestMode ? 'TEST' : 'LIVE'} mode)...`);
    const raw = await duffelPaginate("/air/airports");
    
    airportsCacheMap = new Map();
    for (const a of raw) {
      const airport: DuffelAirport = {
        id: a.id,
        name: a.name,
        iataCode: a.iata_code,
        icaoCode: a.icao_code,
        cityName: a.city_name || a.city?.name || null,
        countryName: a.iata_country_code || null,
        latitude: a.latitude ? parseFloat(a.latitude) : null,
        longitude: a.longitude ? parseFloat(a.longitude) : null,
        timeZone: a.time_zone || null,
      };
      if (airport.iataCode) {
        airportsCacheMap.set(airport.iataCode, airport);
      }
    }
    airportsCacheTime = Date.now();
    
    console.log(`Cached ${airportsCacheMap.size} airports`);
    return Array.from(airportsCacheMap.values());
  } catch (error) {
    console.error("Failed to fetch airports:", error);
    return Array.from(airportsCacheMap.values());
  }
}

export function getAirportByIata(iata: string): DuffelAirport | undefined {
  return airportsCacheMap.get(iata);
}

export async function getAircraft(): Promise<DuffelAircraft[]> {
  if (aircraftCache.length > 0 && Date.now() - aircraftCacheTime < CACHE_TTL) {
    return aircraftCache;
  }

  if (!getActiveToken()) return [];

  try {
    console.log(`Fetching aircraft from Duffel API (${_currentTestMode ? 'TEST' : 'LIVE'} mode)...`);
    const raw = await duffelPaginate("/air/aircraft");
    
    aircraftCache = raw.map((a: any) => ({
      id: a.id,
      name: a.name,
      iataCode: a.iata_code,
    }));
    aircraftCacheTime = Date.now();
    
    console.log(`Cached ${aircraftCache.length} aircraft types`);
    return aircraftCache;
  } catch (error) {
    console.error("Failed to fetch aircraft:", error);
    return aircraftCache;
  }
}

export function getAirlineByIata(iata: string): DuffelAirline | undefined {
  return airlinesCache.find(a => a.iataCode === iata);
}

export function getAircraftByIata(iata: string): DuffelAircraft | undefined {
  return aircraftCache.find(a => a.iataCode === iata);
}

export function clearReferenceDataCache() {
  airlinesCache = [];
  airlinesCacheTime = 0;
  airportsCacheMap = new Map();
  airportsCacheTime = 0;
  aircraftCache = [];
  aircraftCacheTime = 0;
  placeSuggestionsCache = new Map();
  console.log("Duffel reference data cache cleared (token switch)");
}

let _testModeLastChecked = 0;
const TEST_MODE_CHECK_TTL = 10000;

export async function ensureTestModeLoaded(): Promise<boolean> {
  if (Date.now() - _testModeLastChecked < TEST_MODE_CHECK_TTL) {
    return _currentTestMode;
  }
  _testModeLastChecked = Date.now();
  return await loadTestModeSetting();
}

export async function initializeReferenceData() {
  await loadTestModeSetting();
  _testModeLastChecked = Date.now();
  console.log(`Duffel initializing in ${_currentTestMode ? 'TEST' : 'LIVE'} mode`);

  if (!getActiveToken()) {
    console.warn("Skipping reference data initialization - no API token for current mode");
    return;
  }
  
  try {
    await Promise.all([
      getAirlines(),
      getAirports(),
      getAircraft(),
    ]);
    console.log("Duffel reference data initialized successfully");
  } catch (error) {
    console.error("Failed to initialize reference data:", error);
  }
}

function formatCabinClass(cabinClass: string): string {
  const map: Record<string, string> = {
    economy: "Economy",
    premium_economy: "Premium Economy",
    business: "Business",
    first: "First Class",
  };
  return map[cabinClass] || cabinClass;
}

function parseIsoDurationToMinutes(duration?: string | null): number {
  if (!duration) return Number.MAX_SAFE_INTEGER;

  const match = duration.match(/^P(?:\d+D)?T(?:(\d+)H)?(?:(\d+)M)?/);
  if (!match) return Number.MAX_SAFE_INTEGER;

  const hours = Number.parseInt(match[1] || "0", 10);
  const minutes = Number.parseInt(match[2] || "0", 10);
  return (hours * 60) + minutes;
}

function isSpiritAirlines(offer: FlightOffer): boolean {
  const airline = (offer.airline || "").toLowerCase();
  return airline.includes("spirit");
}

function hasFreshAvailabilityWindow(offer: FlightOffer): boolean {
  if (!offer.expiresAt) return true;

  const expiresAtMs = new Date(offer.expiresAt).getTime();
  if (!Number.isFinite(expiresAtMs)) return true;
  return expiresAtMs > Date.now() + OFFER_EXPIRY_GRACE_MS;
}

function buildFlightCatalogOrder(offers: FlightOffer[]): FlightOffer[] {
  const validOffers = offers.filter((offer) => Number.isFinite(offer.price) && offer.price > 0 && hasFreshAvailabilityWindow(offer));
  if (validOffers.length === 0) return [];

  const cheapestPrice = Math.min(...validOffers.map((offer) => offer.price));
  const spiritWindow = cheapestPrice + Math.max(SPIRIT_PRICE_WINDOW_ABSOLUTE, cheapestPrice * SPIRIT_PRICE_WINDOW_RATIO);

  return [...validOffers].sort((left, right) => {
    const leftSpiritPreferred = isSpiritAirlines(left) && left.price <= spiritWindow;
    const rightSpiritPreferred = isSpiritAirlines(right) && right.price <= spiritWindow;

    if (leftSpiritPreferred !== rightSpiritPreferred) {
      return leftSpiritPreferred ? -1 : 1;
    }

    if (left.price !== right.price) {
      return left.price - right.price;
    }

    if (left.stops !== right.stops) {
      return left.stops - right.stops;
    }

    const leftDuration = parseIsoDurationToMinutes(left.duration);
    const rightDuration = parseIsoDurationToMinutes(right.duration);
    if (leftDuration !== rightDuration) {
      return leftDuration - rightDuration;
    }

    return new Date(left.departureTime).getTime() - new Date(right.departureTime).getTime();
  });
}

export async function catalogAvailableOffers(
  offers: FlightOffer[],
  options?: { limit?: number; validationLimit?: number },
): Promise<FlightOffer[]> {
  const limit = options?.limit ?? CATALOG_DEFAULT_LIMIT;
  const rankedOffers = buildFlightCatalogOrder(offers);
  const validationLimit = Math.min(
    Math.max(options?.validationLimit ?? CATALOG_REFRESH_LIMIT, 0),
    rankedOffers.length,
    limit,
  );
  const validatedOffers: FlightOffer[] = [];

  for (let index = 0; index < validationLimit && validatedOffers.length < validationLimit; index += CATALOG_VALIDATION_BATCH_SIZE) {
    const batch = rankedOffers.slice(index, Math.min(index + CATALOG_VALIDATION_BATCH_SIZE, validationLimit));
    const results = await Promise.allSettled(
      batch.map(async (offer) => {
        const refreshed = await refreshOffer(offer.id);
        if (!refreshed.valid) {
          return null;
        }

        return {
          ...offer,
          price: refreshed.price ?? offer.price,
          currency: refreshed.currency ?? offer.currency,
          expiresAt: refreshed.expiresAt ?? offer.expiresAt ?? null,
        } satisfies FlightOffer;
      }),
    );

    for (const result of results) {
      if (result.status !== "fulfilled" || !result.value) continue;
      if (!hasFreshAvailabilityWindow(result.value)) continue;
      validatedOffers.push(result.value);
    }
  }

  const trustedTail = rankedOffers.slice(validationLimit, limit).filter(hasFreshAvailabilityWindow);
  return buildFlightCatalogOrder([...validatedOffers, ...trustedTail]).slice(0, limit);
}

export async function searchFlights(params: FlightSearchParams): Promise<FlightSearchResult> {
  const liveMode = !_currentTestMode;
  const origin = (params.origin || "").trim().toUpperCase();
  const destination = (params.destination || "").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(origin)) {
    return {
      status: "invalid_query",
      offers: [],
      offerRequestId: null,
      liveMode,
      code: "invalid_iata",
      field: "origin",
      message: "Origin must be a valid 3-letter IATA airport code.",
    };
  }
  if (!/^[A-Z]{3}$/.test(destination)) {
    return {
      status: "invalid_query",
      offers: [],
      offerRequestId: null,
      liveMode,
      code: "invalid_iata",
      field: "destination",
      message: "Destination must be a valid 3-letter IATA airport code.",
    };
  }

  // Validação própria (auditoria 15/dez/2026): entrada inválida é
  // 400 invalid_query nosso — nunca erro/campo do provedor vazado.
  const invalid = (field: string, message: string): FlightSearchResult => ({
    status: "invalid_query" as const, offers: [], offerRequestId: null,
    liveMode, code: "invalid_query", field, message,
  });
  const isIsoDate = (v?: string) =>
    !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`))
    && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v;
  if (params.legs && params.legs.length > 0) {
    for (const leg of params.legs) {
      if (!/^[A-Z]{3}$/.test((leg.origin || "").trim().toUpperCase())
        || !/^[A-Z]{3}$/.test((leg.destination || "").trim().toUpperCase()))
        return invalid("legs", "Each leg needs valid 3-letter IATA airport codes.");
      if (!isIsoDate(leg.date)) return invalid("legs", "Each leg needs a valid departure date (YYYY-MM-DD).");
    }
  } else {
    if (!isIsoDate(params.date)) return invalid("date", "Departure date must be a valid date (YYYY-MM-DD).");
    if (params.returnDate && !isIsoDate(params.returnDate))
      return invalid("returnDate", "Return date must be a valid date (YYYY-MM-DD).");
    if (params.returnDate && params.date && params.returnDate < params.date)
      return invalid("returnDate", "Return date cannot be before the departure date.");
  }
  const count = (v: string | undefined, fallback: number) =>
    v === undefined || v === "" ? fallback : Number(v);
  const adults = count(params.adults ?? params.passengers, 1);
  const children = count(params.children, 0);
  const infants = count(params.infants, 0);
  if (!validPassengerCounts(adults, children, infants))
    return invalid("passengers", "Passenger counts must be whole numbers, with at least 1 adult, infants no more than adults, and at most 9 passengers.");
  // Contagem sem idade não passa: criança 2–11, bebê 0–1, uma idade
  // por passageiro — sem isso a tarifa upstream é chute/fail-closed.
  if (!validSearchAges(params.childAges ?? [], params.infantAges ?? [], children, infants))
    return invalid("childAges", "Child and infant ages are required (child 2-11, infant 0-1, one age per passenger).");
  if (params.cabinClass && !["economy", "premium_economy", "business", "first"].includes(params.cabinClass))
    return invalid("cabinClass", "Cabin class is not recognized.");

  const token = getActiveToken();
  // Sem rejeicao por catalogo: catalogo Duffel em teste e parcial e
  // rejeitava aeroporto real (EWR). Formato IATA ja validado acima.
  if (!token) {
    console.warn("No Duffel token available");
    return {
      status: "provider_error",
      offers: [],
      offerRequestId: null,
      liveMode,
      code: "missing_api_token",
      retryable: false,
      message: "Flight search provider token is not configured.",
    };
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {

    console.log(`Searching Duffel (${_currentTestMode ? 'TEST' : 'LIVE'} mode) with params:`, params);

    const duffel = getActiveDuffelClient();

    const passengers = [
      ...Array(adults).fill({ type: "adult" }),
      ...(params.childAges ?? []).map((age) => ({ age })),
      ...(params.infantAges ?? []).map((age) => ({ age })),
    ];

    const slices = params.legs && params.legs.length > 0
      ? params.legs.map((leg) => ({
          origin: leg.origin,
          destination: leg.destination,
          departure_date: leg.date,
        } as any))
      : [
          {
            origin: params.origin,
            destination: params.destination,
            departure_date: params.date,
          } as any,
          ...(params.returnDate
            ? [
                {
                  origin: params.destination,
                  destination: params.origin,
                  departure_date: params.returnDate,
                } as any,
              ]
            : []),
        ];

    const offerRequest = await duffel.offerRequests.create({
      slices,
      passengers,
      cabin_class: (params.cabinClass as any) || "economy",
    });

    /* A resposta do offer request já traz as ofertas; listar de novo
       era uma 2ª ida à Duffel na busca (latência ~12s medida 17/dez). */
    const returnedOffers = (offerRequest.data as any).offers;
    const offersData = Array.isArray(returnedOffers) && returnedOffers.length > 0
      ? returnedOffers.slice(0, 50)
      : (await duffel.offers.list({
          offer_request_id: offerRequest.data.id,
          limit: 50,
        })).data;

    const allOffers = offersData.map((offer: any) => {
      const slice = offer.slices[0];
      const segment = slice.segments[0];
      const lastSegment = slice.segments[slice.segments.length - 1];
      const airline = offer.owner.name;
      const logoUrl = offer.owner.logo_symbol_url;

      const aircraftIata = (segment as any).aircraft?.iata_code || null;
      const aircraftInfo = aircraftIata ? getAircraftByIata(aircraftIata) : null;

      const originAirport = getAirportByIata(segment.origin.iata_code || "");
      const destAirport = getAirportByIata(lastSegment.destination.iata_code || "");

      const slices: FlightSlice[] = offer.slices.map((s: any) => {
        const firstSeg = s.segments[0];
        const lastSeg = s.segments[s.segments.length - 1];
        const originAp = getAirportByIata(firstSeg.origin.iata_code || "");
        const destAp = getAirportByIata(lastSeg.destination.iata_code || "");

        const segments: FlightSegment[] = s.segments.map((seg: any) => {
          const segAircraftIata = seg.aircraft?.iata_code || null;
          const segAircraft = segAircraftIata ? getAircraftByIata(segAircraftIata) : null;
          const segOrigin = getAirportByIata(seg.origin.iata_code || "");
          const segDest = getAirportByIata(seg.destination.iata_code || "");

          return {
            segmentId: seg.id,
            carrierCode: seg.operating_carrier.iata_code || seg.marketing_carrier?.iata_code || "",
            carrierName: seg.operating_carrier.name || airline,
            flightNumber: safeFlightNumber(seg.operating_carrier.iata_code, seg.operating_carrier_flight_number),
            aircraftType: segAircraft?.name || null,
            departureTime: seg.departing_at,
            arrivalTime: seg.arriving_at,
            duration: seg.duration || "PT0H",
            originCode: seg.origin.iata_code || "",
            originName: seg.origin.name || "",
            originCity: getCityName(seg.origin.iata_code || "", segOrigin, seg.origin.city_name),
            originTerminal: seg.origin_terminal || null,
            destinationCode: seg.destination.iata_code || "",
            destinationName: seg.destination.name || "",
            destinationCity: getCityName(seg.destination.iata_code || "", segDest, seg.destination.city_name),
            destinationTerminal: seg.destination_terminal || null,
          };
        });

        return {
          duration: s.duration || "PT0H",
          originCode: firstSeg.origin.iata_code || "",
          originCity: getCityName(firstSeg.origin.iata_code || "", originAp),
          destinationCode: lastSeg.destination.iata_code || "",
          destinationCity: getCityName(lastSeg.destination.iata_code || "", destAp),
          segments,
          baggages: sliceBaggages(s),
        };
      });

      const passengers: FlightPassengerInfo[] = (offer.passengers || []).map((pax: any) => {
        const paxSlice = slice as any;
        const paxSegment = paxSlice?.segments?.[0];
        const paxCabin = paxSegment?.passengers?.find((p: any) => p.passenger_id === pax.id);

        return {
          passengerId: pax.id,
          passengerType: pax.type || "adult",
          cabinClass: paxCabin?.cabin_class || (params.cabinClass as string) || "economy",
          cabinClassName: paxCabin?.cabin_class_marketing_name || formatCabinClass(paxCabin?.cabin_class || params.cabinClass || "economy"),
          baggages: (paxCabin?.baggages || []).map((b: any) => ({
            type: b.type || "checked",
            quantity: b.quantity ?? 0,
          })),
          fareBrandName: paxCabin?.fare_brand_name || null,
        };
      });

      const conditions = (offer as any).conditions || null;
      
      return {
        id: offer.id,
        airline,
        flightNumber: safeFlightNumber(segment.operating_carrier.iata_code, segment.operating_carrier_flight_number),
        departureTime: segment.departing_at,
        arrivalTime: lastSegment.arriving_at,
        duration: slice.duration || "PT0H", 
        price: parseFloat(offer.total_amount),
        currency: offer.total_currency,
        stops: slice.segments.length - 1,
        expiresAt: (offer as any).expires_at || null,
        logoUrl,
        aircraftType: aircraftInfo?.name || null,
        originCity: getCityName(segment.origin.iata_code || params.origin, originAirport),
        destinationCity: getCityName(lastSegment.destination.iata_code || params.destination, destAirport),
        originCode: segment.origin.iata_code || params.origin,
        destinationCode: lastSegment.destination.iata_code || params.destination,
        cabinClass: passengers[0]?.cabinClass || (params.cabinClass as string) || "economy",
        slices,
        passengers,
        passengerIdentityDocumentsRequired: (offer as any).passenger_identity_documents_required ?? false,
        taxAmount: (offer as any).tax_amount || null,
        baseAmount: (offer as any).base_amount || null,
        totalEmissionsKg: (offer as any).total_emissions_kg || null,
        supportedLoyaltyProgrammes: (offer as any).supported_loyalty_programmes || [],
        conditions: conditions ? {
          changeBeforeDeparture: conditions.change_before_departure ? {
            allowed: conditions.change_before_departure.allowed ?? false,
            penaltyAmount: conditions.change_before_departure.penalty_amount || undefined,
            penaltyCurrency: conditions.change_before_departure.penalty_currency || undefined,
          } : null,
          refundBeforeDeparture: conditions.refund_before_departure ? {
            allowed: conditions.refund_before_departure.allowed ?? false,
            penaltyAmount: conditions.refund_before_departure.penalty_amount || undefined,
            penaltyCurrency: conditions.refund_before_departure.penalty_currency || undefined,
          } : null,
        } : null,
      };
    });

    const deduped = new Map<string, FlightOffer>();
    for (const flight of allOffers) {
      const allSegIds = flight.slices
        ? flight.slices.map(s => s.segments.map(seg => `${seg.flightNumber}-${seg.departureTime}`).join('|')).join('||')
        : `${flight.flightNumber}-${flight.departureTime}-${flight.arrivalTime}`;
      const key = `${allSegIds}-${flight.stops}`;
      const existing = deduped.get(key);
      if (!existing || flight.price < existing.price) {
        deduped.set(key, flight);
      }
    }

      const finalOffers = Array.from(deduped.values());
      const reqId = (offerRequest as any)?.data?.id || "";
      if (finalOffers.length === 0) {
        return {
          status: "no_offers",
          offers: [],
          offerRequestId: reqId,
          liveMode,
        };
      }
      return {
        status: "ok",
        offers: finalOffers,
        offerRequestId: reqId,
        liveMode,
      };
    } catch (error) {
      const classified = classifyDuffelError(error);
      console.error(`Duffel API Error (attempt ${attempt + 1}):`, classified.code, classified.requestId || "");
      if (classified.retryable && attempt === 0) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      return {
        status: "provider_error",
        offers: [],
        offerRequestId: null,
        liveMode,
        code: classified.code,
        retryable: classified.retryable,
        requestId: classified.requestId,
        message: classified.message,
      };
    }
  }

  return {
    status: "provider_error",
    offers: [],
    offerRequestId: null,
    liveMode,
    code: "network_error",
    retryable: true,
    message: "Flight search provider failed after retry.",
  };
}

/** Internal callers that still want a plain FlightOffer[] (featured/promo,
    assistant flow, live-session search, deals automation). Non-ok results
    unwrap to [] — same fail-silent behavior as before P0. */
export async function searchFlightOffers(params: FlightSearchParams): Promise<FlightOffer[]> {
  const result = await searchFlights(params);
  return result.status === "ok" ? result.offers : [];
}

export async function getFlight(id: string): Promise<FlightOffer | null> {
  try {
    const token = getActiveToken();
    if (!token) return null;

    const duffel = getActiveDuffelClient();
    const offer = await duffel.offers.get(id, { return_available_services: true });
    const offerData = offer.data as any;
    
    const slice = offerData.slices[0];
    const segment = slice.segments[0];
    const lastSegment = slice.segments[slice.segments.length - 1];
    const airline = offerData.owner.name;
    const logoUrl = offerData.owner.logo_symbol_url;

    const aircraftIata = segment.aircraft?.iata_code || null;
    const aircraftInfo = aircraftIata ? getAircraftByIata(aircraftIata) : null;

    const originAirport = getAirportByIata(segment.origin.iata_code || "");
    const destAirport = getAirportByIata(lastSegment.destination.iata_code || "");

    const slices: FlightSlice[] = offerData.slices.map((s: any) => {
      const firstSeg = s.segments[0];
      const lastSeg = s.segments[s.segments.length - 1];
      const originAp = getAirportByIata(firstSeg.origin.iata_code || "");
      const destAp = getAirportByIata(lastSeg.destination.iata_code || "");

      const segments: FlightSegment[] = s.segments.map((seg: any) => {
        const segAircraftIata = seg.aircraft?.iata_code || null;
        const segAircraft = segAircraftIata ? getAircraftByIata(segAircraftIata) : null;
        const segOrigin = getAirportByIata(seg.origin.iata_code || "");
        const segDest = getAirportByIata(seg.destination.iata_code || "");

        return {
          segmentId: seg.id,
          carrierCode: seg.operating_carrier.iata_code || seg.marketing_carrier?.iata_code || "",
          carrierName: seg.operating_carrier.name || airline,
          flightNumber: safeFlightNumber(seg.operating_carrier.iata_code, seg.operating_carrier_flight_number),
          aircraftType: segAircraft?.name || null,
          departureTime: seg.departing_at,
          arrivalTime: seg.arriving_at,
          duration: seg.duration || "PT0H",
          originCode: seg.origin.iata_code || "",
          originName: seg.origin.name || "",
          originCity: getCityName(seg.origin.iata_code || "", segOrigin, seg.origin.city_name),
          originTerminal: seg.origin_terminal || null,
          destinationCode: seg.destination.iata_code || "",
          destinationName: seg.destination.name || "",
          destinationCity: getCityName(seg.destination.iata_code || "", segDest, seg.destination.city_name),
          destinationTerminal: seg.destination_terminal || null,
        };
      });

      return {
        duration: s.duration || "PT0H",
        originCode: firstSeg.origin.iata_code || "",
        originCity: getCityName(firstSeg.origin.iata_code || "", originAp),
        destinationCode: lastSeg.destination.iata_code || "",
        destinationCity: getCityName(lastSeg.destination.iata_code || "", destAp),
        segments,
        baggages: sliceBaggages(s),
      };
    });

    const passengers: FlightPassengerInfo[] = (offerData.passengers || []).map((pax: any) => {
      const paxSegment = slice.segments?.[0];
      const paxCabin = paxSegment?.passengers?.find((p: any) => p.passenger_id === pax.id);

      return {
        passengerId: pax.id,
        passengerType: pax.type || "adult",
        cabinClass: paxCabin?.cabin_class || "economy",
        cabinClassName: paxCabin?.cabin_class_marketing_name || formatCabinClass(paxCabin?.cabin_class || "economy"),
        baggages: (paxCabin?.baggages || []).map((b: any) => ({
          type: b.type || "checked",
          quantity: b.quantity ?? 0,
        })),
        fareBrandName: paxCabin?.fare_brand_name || null,
      };
    });

    const conditions = offerData.conditions || null;

    const availableServices: FlightAvailableService[] = (offerData.available_services || []).map((svc: any) => ({
      id: svc.id,
      type: svc.type,
      totalAmount: svc.total_amount,
      totalCurrency: svc.total_currency,
      maxQuantity: svc.maximum_quantity || 1,
      passengerIds: svc.passenger_ids || [],
      segmentIds: svc.segment_ids || [],
      metadata: svc.metadata || {},
    }));

    return {
      id: offerData.id,
      airline,
      flightNumber: safeFlightNumber(segment.operating_carrier.iata_code, segment.operating_carrier_flight_number),
      departureTime: segment.departing_at,
      arrivalTime: lastSegment.arriving_at,
      duration: slice.duration || "PT0H",
      price: parseFloat(offerData.total_amount),
      currency: offerData.total_currency,
      stops: slice.segments.length - 1,
      expiresAt: offerData.expires_at || null,
      logoUrl,
      aircraftType: aircraftInfo?.name || null,
      originCity: getCityName(segment.origin.iata_code || "", originAirport),
      destinationCity: getCityName(lastSegment.destination.iata_code || "", destAirport),
      originCode: segment.origin.iata_code || "",
      destinationCode: lastSegment.destination.iata_code || "",
      cabinClass: passengers[0]?.cabinClass || "economy",
      slices,
      passengers,
      passengerIdentityDocumentsRequired: offerData.passenger_identity_documents_required ?? false,
      taxAmount: offerData.tax_amount || null,
      baseAmount: offerData.base_amount || null,
      totalEmissionsKg: offerData.total_emissions_kg || null,
      supportedLoyaltyProgrammes: offerData.supported_loyalty_programmes || [],
      availableServices: availableServices.length > 0 ? availableServices : undefined,
      conditions: conditions ? {
        changeBeforeDeparture: conditions.change_before_departure ? {
          allowed: conditions.change_before_departure.allowed ?? false,
          penaltyAmount: conditions.change_before_departure.penalty_amount || undefined,
          penaltyCurrency: conditions.change_before_departure.penalty_currency || undefined,
        } : null,
        refundBeforeDeparture: conditions.refund_before_departure ? {
          allowed: conditions.refund_before_departure.allowed ?? false,
          penaltyAmount: conditions.refund_before_departure.penalty_amount || undefined,
          penaltyCurrency: conditions.refund_before_departure.penalty_currency || undefined,
        } : null,
      } : null,
    };
  } catch (error) {
    console.error("Duffel getFlight Error:", error);
    return null;
  }
}

export async function searchPlaces(query: string): Promise<PlaceSearchResult> {
  const liveMode = !_currentTestMode;
  const trimmed = (query || "").trim();
  if (!trimmed) {
    return {
      status: "invalid_query",
      places: [],
      liveMode,
      code: "empty_query",
      field: "query",
      message: "Search query is required.",
    };
  }
  const token = getActiveToken();
  if (!token) {
    return {
      status: "provider_error",
      places: [],
      liveMode,
      code: "missing_api_token",
      retryable: false,
      message: "Places provider token is not configured.",
    };
  }
  try {
    const normalizedQuery = trimmed.toLowerCase();
    const cached = placeSuggestionsCache.get(normalizedQuery);
    if (cached && Date.now() - cached.timestamp < PLACE_SUGGESTIONS_TTL) {
      return cached.results.length > 0
        ? { status: "ok", places: cached.results, liveMode }
        : { status: "no_offers", places: [], liveMode };
    }

    const response = await fetch(
      `https://api.duffel.com/places/suggestions?query=${encodeURIComponent(trimmed)}`,
      { headers: headers() }
    );

    const requestId = response.headers.get("x-request-id") || undefined;
    if (!response.ok) {
      console.error(`Duffel Places API error: ${response.status} ${response.statusText}`);
      const body = await response.text();
      console.error("Duffel Response Body:", body);
      const classified = classifyDuffelError({ status: response.status, requestId });
      return {
        status: "provider_error",
        places: [],
        liveMode,
        code: classified.code,
        retryable: classified.retryable,
        requestId,
        message: classified.message,
      };
    }

    const data = await response.json();
    const results = (Array.isArray(data?.data) ? data.data : []).map((place: any) => ({
      id: place.id,
      name: place.name,
      iataCode: place.iata_code,
      cityName: place.city_name,
      countryName: place.country_name,
      type: place.type,
    }));
    placeSuggestionsCache.set(normalizedQuery, { timestamp: Date.now(), results });
    if (results.length === 0) {
      return {
        status: "no_offers",
        places: [],
        liveMode,
      };
    }
    return {
      status: "ok",
      places: results,
      liveMode,
    };
  } catch (error) {
    const classified = classifyDuffelError(error);
    console.error("Duffel searchPlaces Error:", classified.code);
    return {
      status: "provider_error",
      places: [],
      liveMode,
      code: classified.code,
      retryable: classified.retryable,
      requestId: classified.requestId,
      message: classified.message,
    };
  }
}

export async function getOfferServices(offerId: string): Promise<any[]> {
  try {
    const token = getActiveToken();
    if (!token) return [];

    const duffel = getActiveDuffelClient();
    const response = await fetch(
      `${DUFFEL_BASE}/air/offers/${offerId}/available_services`,
      { headers: headers() }
    );

    if (!response.ok) {
      const body = await response.text();
      console.error(`Duffel Services API error: ${response.status}`, body);
      return [];
    }

    const data = await response.json();
    return (data.data || []).map((service: any) => ({
      id: service.id,
      type: service.type,
      totalAmount: service.total_amount,
      totalCurrency: service.total_currency,
      maxQuantity: service.maximum_quantity || 1,
      passengerIds: service.passenger_ids || [],
      segmentIds: service.segment_ids || [],
      metadata: service.metadata || {},
    }));
  } catch (error) {
    console.error("Duffel getOfferServices Error:", error);
    return [];
  }
}

export async function cancelDuffelOrder(orderId: string): Promise<{ refundAmount?: string; refundCurrency?: string; success: boolean }> {
  try {
    const token = getActiveToken();
    if (!token) return { success: false };

    const duffel = getActiveDuffelClient();

    const cancellation = await duffel.orderCancellations.create({
      order_id: orderId,
    });

    const refundAmount = (cancellation.data as any).refund_amount;
    const refundCurrency = (cancellation.data as any).refund_currency;

    await duffel.orderCancellations.confirm(cancellation.data.id);

    return {
      success: true,
      refundAmount,
      refundCurrency,
    };
  } catch (error: any) {
    console.error("Duffel cancelOrder Error:", error?.errors || error?.message || error);
    return { success: false };
  }
}

export async function getRefundQuote(orderId: string): Promise<{ refundAmount?: string; refundCurrency?: string; allowed: boolean }> {
  try {
    const token = getActiveToken();
    if (!token) return { allowed: false };

    const duffel = getActiveDuffelClient();
    const cancellation = await duffel.orderCancellations.create({
      order_id: orderId,
    });

    return {
      allowed: true,
      refundAmount: (cancellation.data as any).refund_amount,
      refundCurrency: (cancellation.data as any).refund_currency,
    };
  } catch (error: any) {
    console.error("Duffel getRefundQuote Error:", error?.errors || error?.message || error);
    return { allowed: false };
  }
}

export interface DuffelPassenger {
  passengerId: string;
  title?: string;
  givenName: string;
  familyName: string;
  bornOn: string;
  gender: "m" | "f";
  email: string;
  phoneNumber: string;
  documentType?: string;
  documentNumber?: string;
  documentExpiryDate?: string;
  documentIssuingCountry?: string;
  passportNumber?: string;
  passportExpiryDate?: string;
  passportIssuingCountry?: string;
  nationality?: string;
  type: string;
}

export async function refreshOffer(offerId: string): Promise<{ valid: boolean; price?: number; currency?: string; expiresAt?: string; baseAmount?: string | null; taxAmount?: string | null }> {
  try {
    const token = getActiveToken();
    if (!token) return { valid: false };

    const duffel = getActiveDuffelClient();
    const offer = await duffel.offers.get(offerId);
    const data = offer.data as any;

    const expiresAt = data.expires_at;
    if (expiresAt && new Date(expiresAt) < new Date()) {
      console.log(`[DUFFEL] Offer ${offerId} has expired (${expiresAt})`);
      return { valid: false };
    }

    return {
      valid: true,
      price: parseFloat(data.total_amount),
      currency: data.total_currency,
      baseAmount: data.base_amount || null,
      taxAmount: data.tax_amount || null,
      expiresAt: expiresAt || undefined,
    };
  } catch (error: any) {
    console.error("Duffel refreshOffer Error:", error?.errors || error?.message || error);
    return { valid: false };
  }
}

/**
 * Resolve o id do passageiro NA OFERTA Duffel. A busca normaliza
 * `passengers[].passengerId` (duffel.ts searchFlights); o cliente
 * costuma copiar esse id p/ passengerDetails, mas o servidor NUNCA
 * pode depender disso — prova gate 18/dez/2026 (MT-UQ5KNM): sem o
 * id no detalhe, webhook inventava `pax_0` e verify lia `.id`
 * (undefined), a Duffel recusava e o bilhete não emitia após o
 * pagamento. Sem id resolvível: undefined — quem chama falha
 * fechado com erro visível, nunca inventa id.
 */
export function resolveOfferPassengerId(
  offerPassengers: any[] | undefined,
  index: number,
  passengerDetail?: any,
): string | undefined {
  const fromDetail = passengerDetail?.passengerId || passengerDetail?.id;
  if (typeof fromDetail === "string" && fromDetail.startsWith("pas_")) return fromDetail;
  const offerPax = Array.isArray(offerPassengers) ? offerPassengers[index] : undefined;
  const fromOffer = offerPax?.passengerId || offerPax?.id;
  return typeof fromOffer === "string" && fromOffer ? fromOffer : undefined;
}

export interface DuffelOrderServiceSelection {
  serviceId: string;
  quantity: number;
}

export interface DuffelOrderResult {
  orderId: string;
  bookingReference: string;
  /** Números de e-ticket VERIFICADOS nos documents da ordem.
   *  Vazio = ordem existe mas bilhete ainda não consta — nunca
   *  marcar "issued" sem isto (fail-closed, Frente 2 17/dez/2026). */
  ticketNumbers: string[];
  paymentStatus: string | null;
}

/**
 * Cria a ordem instant na Duffel seguindo a estrutura oficial:
 * recuperar a oferta (preço atualizado), pagar EXATAMENTE o
 * total_amount da oferta + serviços selecionados (balance), com os
 * mesmos serviços precificados. Antes pagávamos o total com markup
 * da agência (webhook) ou "0" (verify-payment) — a Duffel exige o
 * total da oferta, então a emissão real falharia.
 * O markup/taxa da agência fica no Stripe, fora da ordem Duffel.
 */
export async function createDuffelOrder(
  offerId: string,
  passengers: DuffelPassenger[],
  services: DuffelOrderServiceSelection[] = [],
  customerCard?: { threeDSecureSessionId: string; threeDSecureStatus: string }
): Promise<DuffelOrderResult | null> {
  try {
    const token = getActiveToken();
    if (!token) {
      throw new Error("No Duffel token available for order creation");
    }
    const missingPax = passengers.findIndex((p) => !p.passengerId);
    if (missingPax >= 0) {
      throw new Error(`Passenger ${missingPax} has no Duffel offer passenger id — order not attempted`);
    }

    const duffel = getActiveDuffelClient();

    const validTitles = ["mr", "mrs", "ms", "miss", "dr"];

    const infantIds = passengers
      .filter((p) => p.type === "infant_without_seat")
      .map((p) => p.passengerId);
    let infantIdx = 0;
    const duffelPassengers = passengers.map(pax => {
      const paxTitle = pax.title && validTitles.includes(pax.title.toLowerCase()) ? pax.title.toLowerCase() : (pax.gender === "f" ? "ms" : "mr");
      
      const passenger: any = {
        id: pax.passengerId,
        title: paxTitle,
        given_name: pax.givenName,
        family_name: pax.familyName,
        born_on: pax.bornOn,
        gender: pax.gender,
        email: pax.email,
        phone_number: pax.phoneNumber.startsWith("+") ? pax.phoneNumber : `+${pax.phoneNumber}`,
        type: pax.type || "adult",
      };

      /* Bebê sem assento vai vinculado ao adulto responsável
         (infant_passenger_id na estrutura Duffel). */
      if ((pax.type || "adult") === "adult" && infantIdx < infantIds.length) {
        passenger.infant_passenger_id = infantIds[infantIdx++];
      }

      const docNumber = String(pax.documentNumber || pax.passportNumber || "").trim();
      if (docNumber) {
        const docTypeMap: Record<string, "passport" | "tax_id"> = {
          "passport": "passport",
          "travel_document": "passport",
          "tax_id": "tax_id",
        };
        const duffelDocType = docTypeMap[pax.documentType || "passport"];
        const expiresOn = String(pax.documentExpiryDate || pax.passportExpiryDate || "").trim() || undefined;
        const issuingCountry = String(pax.documentIssuingCountry || pax.passportIssuingCountry || "")
          .trim()
          .toUpperCase() || undefined;
        if (duffelDocType && (!issuingCountry || /^[A-Z]{2}$/.test(issuingCountry))) {
          passenger.identity_documents = [{
            type: duffelDocType,
            unique_identifier: docNumber,
            expires_on: expiresOn,
            issuing_country_code: issuingCountry,
          }];
        }
      }

      return passenger;
    });

    /* Preço exato da oferta agora (docs Duffel: recuperar a oferta
       antes de reservar; payments deve igualar o total da oferta
       + serviços). Serviço desconhecido = falha fechada, nunca
       cobrar bagagem que não entra na ordem. */
    const offer = await duffel.offers.get(offerId);
    const offerData: any = offer.data;
    const availableServices: any[] = offerData.available_services || [];
    let servicesTotal = 0;
    const orderServices = services
      .filter((sel) => sel.quantity > 0)
      .map((sel) => {
        const svc = availableServices.find((a) => a.id === sel.serviceId);
        if (!svc) {
          throw new Error(`Selected service ${sel.serviceId} is not available on offer ${offerId}`);
        }
        servicesTotal += parseFloat(svc.total_amount) * sel.quantity;
        return { id: sel.serviceId, quantity: sel.quantity };
      });
    const paymentAmount = (parseFloat(offerData.total_amount) + servicesTotal).toFixed(2);
    const paymentCurrency = offerData.total_currency || "USD";

    const order = await duffel.orders.create({
      type: "instant",
      selected_offers: [offerId],
      passengers: duffelPassengers,
      ...(orderServices.length > 0 ? { services: orderServices } : {}),
      payments: [customerCard
        ? buildCustomerCardPayment({
            amount: paymentAmount,
            currency: paymentCurrency,
            threeDSecureSessionId: customerCard.threeDSecureSessionId,
            threeDSecureStatus: customerCard.threeDSecureStatus,
          })
        : {
            type: "balance",
            amount: paymentAmount,
            currency: paymentCurrency,
          }],
    } as any);

    const orderData: any = order.data;
    const ticketNumbers: string[] = (orderData.documents || [])
      .filter((doc: any) => doc.type === "electronic_ticket" && doc.unique_identifier)
      .map((doc: any) => doc.unique_identifier);

    return {
      orderId: orderData.id,
      bookingReference: orderData.booking_reference || orderData.id,
      ticketNumbers,
      paymentStatus: typeof orderData.payment_status === "string" ? orderData.payment_status : null,
    };
  } catch (error: any) {
    /* Erro PROPAGA (gate 18/dez/2026): engolir p/ null deixava
       ticketError=null e "unknown error" no log — impossível
       diagnosticar emissão falha após pagamento. Callers
       (webhook/verify) já tratam throw como ticketStatus failed
       com a mensagem real. */
    const detail = Array.isArray(error?.errors)
      ? error.errors.map((e: any) => e?.message || e?.code).filter(Boolean).join("; ")
      : "";
    console.error("Duffel createOrder Error:", error?.errors || error?.message || error);
    throw new Error(detail || error?.message || "Duffel order creation failed");
  }
}

export async function syncDuffelOrder(orderId: string): Promise<OrderSyncResult> {
  try {
    const token = getActiveToken();
    if (!token) return { synced: false };

    const duffel = getActiveDuffelClient();
    const order = await duffel.orders.get(orderId);
    const data = order.data as any;

    const ticketNumbers: string[] = [];
    if (data.documents) {
      for (const doc of data.documents) {
        if (doc.type === 'electronic_ticket' && doc.unique_identifier) {
          ticketNumbers.push(doc.unique_identifier);
        }
      }
    }

    const documents = (data.documents || []).map((doc: any) => ({
      type: doc.type,
      uniqueIdentifier: doc.unique_identifier || undefined,
    }));

    return {
      synced: true,
      status: data.cancelled_at ? 'cancelled' : (typeof data.payment_status === 'string' ? (data.payment_status === 'awaiting_payment' ? 'awaiting_payment' : data.payment_status) : 'confirmed'),
      bookingReference: data.booking_reference || undefined,
      ticketNumbers,
      documents,
      availableActions: data.available_actions || [],
      conditions: data.conditions || undefined,
      airlineInitiatedChanges: data.airline_initiated_changes || [],
      slices: data.slices?.map((s: any) => ({
        origin: s.origin?.iata_code,
        destination: s.destination?.iata_code,
        departureDate: s.segments?.[0]?.departing_at,
        arrivalDate: s.segments?.[s.segments.length - 1]?.arriving_at,
        segments: s.segments?.map((seg: any) => ({
          flightNumber: safeFlightNumber(seg.operating_carrier?.iata_code, seg.operating_carrier_flight_number),
          departureTime: seg.departing_at,
          arrivalTime: seg.arriving_at,
          origin: seg.origin?.iata_code,
          destination: seg.destination?.iata_code,
        })),
      })) || [],
      paymentStatus: data.payment_status || undefined,
    };
  } catch (error: any) {
    console.error("Duffel syncOrder Error:", error?.errors || error?.message || error);
    return { synced: false };
  }
}

export async function getSeatMaps(offerId: string): Promise<SeatMap[]> {
  try {
    const token = getActiveToken();
    if (!token) return [];

    const response = await fetch(
      `${DUFFEL_BASE}/air/seat_maps?offer_id=${encodeURIComponent(offerId)}`,
      { headers: headers() }
    );

    if (!response.ok) {
      const body = await response.text();
      console.error(`Duffel Seat Maps API error: ${response.status}`, body);
      return [];
    }

    const result = await response.json();

    return (result.data || []).map((seatMap: any) => {
      const segmentId = seatMap.segment_id || '';

      const cabins: SeatMapCabin[] = (seatMap.cabins || []).map((cabin: any) => ({
        cabinClass: cabin.cabin_class || 'economy',
        aisles: cabin.aisles_count || 1,
        wings: cabin.wings ? {
          firstRowIndex: cabin.wings.first_row_index,
          lastRowIndex: cabin.wings.last_row_index,
        } : null,
        rows: (cabin.rows || []).map((row: any) => ({
          sections: (row.sections || []).map((section: any) => ({
            elements: (section.elements || []).map((el: any) => {
              const element: any = {
                type: el.type || 'empty',
              };
              if (el.type === 'seat') {
                element.designator = el.designator || '';
                element.name = el.name || undefined;
                element.disclosures = el.disclosures || [];
                if (el.available_services && el.available_services.length > 0) {
                  const svc = el.available_services[0];
                  element.available = true;
                  element.totalAmount = svc.total_amount || '0';
                  element.totalCurrency = svc.total_currency || 'USD';
                  element.serviceId = svc.id || undefined;
                } else {
                  element.available = false;
                }
              }
              return element;
            }),
          })),
        })),
      }));

      return { segmentId, cabins };
    });
  } catch (error: any) {
    console.error("Duffel getSeatMaps Error:", error?.errors || error?.message || error);
    return [];
  }
}

export async function getOrderSeatMaps(orderId: string): Promise<SeatMap[]> {
  try {
    const token = getActiveToken();
    if (!token) return [];

    const response = await fetch(
      `${DUFFEL_BASE}/air/seat_maps?order_id=${encodeURIComponent(orderId)}`,
      { headers: headers() }
    );

    if (!response.ok) {
      const body = await response.text();
      console.error(`Duffel Order Seat Maps API error: ${response.status}`, body);
      return [];
    }

    const result = await response.json();

    return (result.data || []).map((seatMap: any) => {
      const segmentId = seatMap.segment_id || '';

      const cabins: SeatMapCabin[] = (seatMap.cabins || []).map((cabin: any) => ({
        cabinClass: cabin.cabin_class || 'economy',
        aisles: cabin.aisles_count || 1,
        wings: cabin.wings ? {
          firstRowIndex: cabin.wings.first_row_index,
          lastRowIndex: cabin.wings.last_row_index,
        } : null,
        rows: (cabin.rows || []).map((row: any) => ({
          sections: (row.sections || []).map((section: any) => ({
            elements: (section.elements || []).map((el: any) => {
              const element: any = {
                type: el.type || 'empty',
              };
              if (el.type === 'seat') {
                element.designator = el.designator || '';
                element.name = el.name || undefined;
                element.disclosures = el.disclosures || [];
                if (el.available_services && el.available_services.length > 0) {
                  const svc = el.available_services[0];
                  element.available = true;
                  element.totalAmount = svc.total_amount || '0';
                  element.totalCurrency = svc.total_currency || 'USD';
                  element.serviceId = svc.id || undefined;
                } else {
                  element.available = false;
                }
              }
              return element;
            }),
          })),
        })),
      }));

      return { segmentId, cabins };
    });
  } catch (error: any) {
    console.error("Duffel getOrderSeatMaps Error:", error?.errors || error?.message || error);
    return [];
  }
}

export async function addOrderServices(orderId: string, services: Array<{ id: string; quantity: number }>): Promise<boolean> {
  try {
    const token = getActiveToken();
    if (!token) return false;

    const response = await fetch(`${DUFFEL_BASE}/air/orders/${orderId}/services`, {
      method: 'POST',
      headers: {
        ...headers(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data: {
          services: services.map(s => ({
            id: s.id,
            quantity: s.quantity,
          })),
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      console.error(`Duffel Add Services Error: ${response.status}`, body);
      return false;
    }

    return true;
  } catch (error: any) {
    console.error("Duffel addOrderServices Error:", error?.errors || error?.message || error);
    return false;
  }
}

export async function createOrderChangeRequest(
  orderId: string,
  slicesToRemove: string[],
  slicesToAdd: Array<{ origin: string; destination: string; departureDate: string; cabinClass?: string }>
): Promise<{ id: string; changeOffers: any[] } | null> {
  try {
    const token = getActiveToken();
    if (!token) return null;

    const response = await fetch(`${DUFFEL_BASE}/air/order_change_requests`, {
      method: 'POST',
      headers: {
        ...headers(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data: {
          order_id: orderId,
          slices: {
            remove: slicesToRemove.map(id => ({ slice_id: id })),
            add: slicesToAdd.map(s => ({
              origin: s.origin,
              destination: s.destination,
              departure_date: s.departureDate,
              cabin_class: s.cabinClass || 'economy',
            })),
          },
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      console.error(`Duffel Order Change Request error: ${response.status}`, body);
      return null;
    }

    const result = await response.json();
    const data = result.data;

    return {
      id: data.id,
      changeOffers: (data.order_change_offers || []).map((offer: any) => ({
        id: offer.id,
        changeTotalAmount: offer.change_total_amount,
        changeTotalCurrency: offer.change_total_currency,
        newTotalAmount: offer.new_total_amount,
        newTotalCurrency: offer.new_total_currency,
        penaltyTotalAmount: offer.penalty_total_amount,
        penaltyTotalCurrency: offer.penalty_total_currency,
        refundTo: offer.refund_to,
        expiresAt: offer.expires_at,
        slicesAdd: offer.slices?.add?.map((s: any) => ({
          origin: s.origin?.iata_code,
          destination: s.destination?.iata_code,
          duration: s.duration,
          segments: s.segments?.map((seg: any) => ({
            flightNumber: safeFlightNumber(seg.operating_carrier?.iata_code, seg.operating_carrier_flight_number),
            departureTime: seg.departing_at,
            arrivalTime: seg.arriving_at,
            origin: seg.origin?.iata_code,
            destination: seg.destination?.iata_code,
            airline: seg.operating_carrier?.name,
          })),
        })) || [],
      })),
    };
  } catch (error: any) {
    console.error("Duffel createOrderChangeRequest Error:", error?.errors || error?.message || error);
    return null;
  }
}

export async function confirmOrderChange(orderChangeOfferId: string): Promise<boolean> {
  try {
    const token = getActiveToken();
    if (!token) return false;

    const response = await fetch(`${DUFFEL_BASE}/air/order_changes`, {
      method: 'POST',
      headers: {
        ...headers(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data: {
          selected_order_change_offer: orderChangeOfferId,
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      console.error(`Duffel Confirm Order Change error: ${response.status}`, body);
      return false;
    }

    return true;
  } catch (error: any) {
    console.error("Duffel confirmOrderChange Error:", error?.errors || error?.message || error);
    return false;
  }
}

export async function updateOrderPassengers(orderId: string, passengers: any[]): Promise<boolean> {
  try {
    const token = getActiveToken();
    if (!token) return false;

    const response = await fetch(`${DUFFEL_BASE}/air/orders/${orderId}`, {
      method: 'PATCH',
      headers: {
        ...headers(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        data: {
          passengers: passengers.map(pax => {
            const safeDocs = Array.isArray(pax.identityDocuments)
              ? pax.identityDocuments.filter(
                  (d: any) =>
                    d &&
                    (d.type === "passport" || d.type === "tax_id") &&
                    typeof d.unique_identifier === "string" &&
                    d.unique_identifier.trim().length > 0 &&
                    (!d.issuing_country_code || /^[A-Z]{2}$/.test(String(d.issuing_country_code).toUpperCase())),
                )
              : undefined;
            return {
              id: pax.id,
              given_name: pax.givenName,
              family_name: pax.familyName,
              email: pax.email,
              phone_number: pax.phoneNumber,
              born_on: pax.bornOn,
              gender: pax.gender,
              ...(safeDocs && safeDocs.length > 0 ? { identity_documents: safeDocs } : {}),
            };
          }),
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      console.error(`Duffel Update Order Error: ${response.status}`, body);
      return false;
    }

    return true;
  } catch (error: any) {
    console.error("Duffel updateOrderPassengers Error:", error?.errors || error?.message || error);
    return false;
  }
}

export async function getDuffelOrder(orderId: string): Promise<any | null> {
  try {
    const token = getActiveToken();
    if (!token) return null;

    const duffel = getActiveDuffelClient();
    const order = await duffel.orders.get(orderId);
    return order.data;
  } catch (error: any) {
    console.error("Duffel getDuffelOrder Error:", error?.errors || error?.message || error);
    return null;
  }
}

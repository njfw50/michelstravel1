// Cliente Nuitee Connect / LiteAPI (presidente 21/dez/2026 19:55 EST:
// "Segue no site" — preview apenas, atrás do gate do registro de provedores).
//
// Conta aberta em michelstravelus@gmail.com; a chave sand_ existe no
// dashboard mas ainda NÃO foi copiada para o secret NUITEE_SANDBOX_API_KEY.
// Sem chave e/ou com o interruptor desligado, NADA aqui chama a Nuitee:
// fail-closed, igual ao gate da Duffel. Modo teste nunca cobra real;
// produção só com o interruptor em production + chave prod_ presente.
//
// Fluxos (docs oficiais docs.nuitee.com, conferidos 21/dez/2026):
//  Voo:   POST /flights/rates → /flights/verify → /flights/prebooks
//         → pagamento do cliente (Stripe SDK da Nuitee, merchant of record)
//         → POST /flights/bookings
//  Hotel: POST /hotels/rates (margin = comissão da agência)
//         → POST book.liteapi.travel/v3.0/rates/prebook (usePaymentSdk)
//         → POST book.liteapi.travel/v3.0/rates/book
//  Experiências: GET /experiences/tours → /{id} → /{id}/availability
//         → POST /{id}/booking-options → POST /{id}/prebooks
//         → pagamento Stripe SDK (TRANSACTION_ID) → POST /experiences/bookings
//         → GET /experiences/bookings/{id} (voucher) / cancel-preview / cancel
//  Pós-venda voo: GET /flights/bookings/{id}, quote GET .../cancellations,
//         cancel POST .../cancellations (202 = pendente, webhook confirma).
//  Pós-venda hotel: GET/PUT book.liteapi.travel/v3.0/bookings/{id}.
// Auth: header X-API-Key, sempre server-side (chave nunca vai ao cliente).
//
// Regra permanente de APIs externas: fila única, cadência respeitada,
// cache de busca e backoff em 429/5xx — nunca chamadas paralelas em rajada.
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { embeddedPriceUsd, type ApiProvider } from "@shared/providers";
import { getProviderRegistry } from "./providerRegistry";
import { providerGate } from "@shared/providers";
import { validPassengerCounts, validSearchAges } from "./flightCheckout";

const API_BASE = "https://api.liteapi.travel/v3.0";
const BOOK_BASE = "https://book.liteapi.travel/v3.0";

export type NuiteeErrorCode =
  | "provider_disabled"
  | "missing_key"
  | "missing_margin"
  | "unknown_provider"
  | "product_not_enabled"
  | "account_suspended"
  | "invalid_request"
  | "offer_expired"
  | "search_failed_untrackable"
  | "rate_limited"
  | "provider_error"
  | "network_error"
  | "invalid_response";

/** Classificação estável do desfecho upstream (Igor/George §1, NB6-N):
 *  HTTP e error.code são separados; nunca parsear texto de mensagem.
 *  401/40301 = produto/chave não habilitado (não repetir); 40302 = conta
 *  suspensa (escalar); 400 = payload nosso (nunca repetir igual);
 *  51099 = falha de busca não rastreável (1 retry); 429/5xx transitório. */
export function classifyNuiteeFailure(httpStatus: number | null, errorCode: number | null):
  { code: NuiteeErrorCode; retryable: boolean; classe: string; maxAttempts: number } {
  if (errorCode === 40302) return { code: "account_suspended", retryable: false, classe: "conta_suspensa", maxAttempts: 1 };
  if (httpStatus === 401 || errorCode === 401 || errorCode === 40301)
    return { code: "product_not_enabled", retryable: false, classe: "produto_nao_habilitado", maxAttempts: 1 };
  if (errorCode === 51099) return { code: "search_failed_untrackable", retryable: true, classe: "falha_busca_nao_rastreavel", maxAttempts: 2 };
  if (httpStatus === 429 || errorCode === 429 || errorCode === 4290 || errorCode === 4291)
    return { code: "rate_limited", retryable: true, classe: "rate_limited", maxAttempts: 3 };
  if (httpStatus === 400 || httpStatus === 422) return { code: "invalid_request", retryable: false, classe: "payload_invalido", maxAttempts: 1 };
  if (httpStatus === 404) return { code: "offer_expired", retryable: false, classe: "oferta_expirada", maxAttempts: 1 };
  if (httpStatus === null) return { code: "network_error", retryable: true, classe: "timeout_ou_rede", maxAttempts: 3 };
  if (httpStatus >= 500) return { code: "provider_error", retryable: true, classe: "transitorio_upstream", maxAttempts: 3 };
  return { code: "provider_error", retryable: false, classe: "erro_upstream", maxAttempts: 1 };
}

export type NuiteeResult<T> =
  | { status: "ok"; data: T; mode: "test" | "production"; chargesRealMoney: boolean }
  | { status: "provider_error"; code: NuiteeErrorCode; retryable: boolean; message: string };

export interface NuiteeTransport {
  (url: string, init: { method: string; headers: Record<string, string>; body?: string }): Promise<{
    status: number;
    headers?: { get?: (name: string) => string | null } | Record<string, string>;
    json: () => Promise<any>;
  }>;
}

const defaultTransport: NuiteeTransport = async (url, init) => {
  const res = await fetch(url, init);
  return { status: res.status, headers: res.headers, json: () => res.json().catch(() => null) };
};

// Fila única: toda chamada externa à Nuitee passa por aqui, uma por vez.
let queue: Promise<unknown> = Promise.resolve();
export function enqueueNuitee<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

// Cache curto só de busca (rates): mesma consulta não bate de novo na API.
const searchCache = new Map<string, { at: number; value: unknown }>();
const SEARCH_CACHE_MS = 60_000;
const SEARCH_CACHE_MAX = 200;
// Circuit breaker por produto+modo: 401/40301/40302 abre 5 min e as
// chamadas seguintes nem batem no upstream (NB1-N). Sucesso fecha.
const breakerUntil = new Map<string, number>();
const BREAKER_MS = 5 * 60_000;
// Cadência mínima entre inícios upstream (sandbox 5 req/s = 200ms).
const MIN_INTERVAL_MS = 210;
let lastUpstreamStart = 0;

export function clearNuiteeSearchCache() {
  searchCache.clear();
  breakerUntil.clear();
}

async function resolveNuitee(registry?: ApiProvider[]): Promise<
  | { ok: true; provider: ApiProvider; apiKey: string; mode: "test" | "production"; chargesRealMoney: boolean }
  | { ok: false; code: NuiteeErrorCode }
> {
  const providers = registry ?? (await getProviderRegistry());
  const provider = providers.find((p) => p.id === "nuitee");
  const keyPresent = (env: string) => Boolean(process.env[env] && process.env[env] !== "undefined");
  const gate = providerGate(provider, keyPresent);
  if (!gate.canSell || !provider || !gate.mode) {
    return { ok: false, code: gate.reason === "ok" ? "provider_error" : gate.reason };
  }
  const env = gate.mode === "test" ? provider.testKeyEnv : provider.productionKeyEnv;
  return { ok: true, provider, apiKey: process.env[env]!, mode: gate.mode, chargesRealMoney: gate.chargesRealMoney };
}

// Log interno com allowlist fechada (NB6-N §1.1): só estes campos.
// Nunca chave, PII, cartão, corpo bruto, valor digitado ou query string.
function logNuiteeCall(fields: Record<string, unknown>) {
  console.info(JSON.stringify({ ts: new Date().toISOString(), ...fields }));
}
function produtoDoPath(path: string): string {
  if (path.startsWith("/flights")) return "flights";
  if (path.startsWith("/hotels") || path.startsWith("/rates") || path.startsWith("/bookings")) return "hotels";
  if (path.startsWith("/experiences")) return "experiences";
  return "outro";
}
function endpointLogico(method: string, path: string): string {
  return `${method} ${path.replace(/\/[A-Za-z0-9_-]{8,}(?=\/|$)/g, "/:id")}`;
}
function shapeRedigido(body: unknown): Record<string, unknown> | null {
  const b: any = body ?? {};
  if (!Array.isArray(b.legs)) return null;
  return {
    legs: b.legs.map((l: any) => ({ origin: l?.origin ?? null, destination: l?.destination ?? null, date: l?.date ?? null })),
    adults: b.adults ?? null, children: b.children ?? 0, infants: b.infants ?? 0,
    cabinClass: b.cabinClass ?? null, currency: b.currency ?? null,
  };
}
const sanitizeErrorKey = (v: unknown): string | null =>
  typeof v === "string" && /^[A-Za-z0-9_.\[\]]{1,64}$/.test(v) ? v : null;

async function callNuitee<T>(
  base: string,
  path: string,
  body: unknown,
  opts: { transport?: NuiteeTransport; cacheKey?: string; sleep?: (ms: number) => Promise<void>; method?: "GET" | "POST" | "PUT"; query?: Record<string, string | number | boolean | undefined>; registry?: ApiProvider[] } = {},
): Promise<NuiteeResult<T>> {
  const resolved = await resolveNuitee(opts.registry);
  if (!resolved.ok) {
    return { status: "provider_error", code: resolved.code, retryable: false, message: "Nuitee unavailable (gate closed)." };
  }
  const method = opts.method ?? "POST";
  const produto = produtoDoPath(path);
  const breakerKey = `${produto}:${resolved.mode}`;
  const correlacao = randomUUID();
  const mock = Boolean(opts.transport);
  // Retry só em leitura idempotente (busca com cache ou GET). Mutação
  // (prebook/book/cancel) nunca repete cega: 5xx/rede pode ter processado.
  const idempotent = Boolean(opts.cacheKey) || method === "GET";
  const transport = opts.transport ?? defaultTransport;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  return enqueueNuitee(async () => {
    // Cache dentro da fila: busca idêntica concorrente não duplica upstream.
    // Chave inclui o modo: oferta de teste nunca é servida como produção.
    const cacheKey = opts.cacheKey ? `${resolved.mode}:${opts.cacheKey}` : null;
    if (cacheKey) {
      const hit = searchCache.get(cacheKey);
      if (hit && Date.now() - hit.at < SEARCH_CACHE_MS) {
        return { status: "ok" as const, data: hit.value as T, mode: resolved.mode, chargesRealMoney: resolved.chargesRealMoney };
      }
    }
    const breakerOpenUntil = breakerUntil.get(breakerKey) ?? 0;
    if (Date.now() < breakerOpenUntil) {
      logNuiteeCall({ produto, ambiente: resolved.mode, endpoint: endpointLogico(method, path), http_status_upstream: null, error_code: null, error_key: null, latencia_ms: 0, tentativa: 0, correlacao, shape_redigido: shapeRedigido(body), resultado: "circuit_breaker_aberto", circuit_breaker: `aberto_ate_${new Date(breakerOpenUntil).toISOString()}`, mock });
      return { status: "provider_error" as const, code: "product_not_enabled" as const, retryable: false, message: "Nuitee unavailable (circuit breaker)." };
    }
    let last: { code: NuiteeErrorCode; retryable: boolean } = { code: "network_error", retryable: true };
    for (let attempt = 1; attempt <= 3; attempt++) {
      // Cadência: fila única + intervalo mínimo entre inícios upstream.
      const waitMs = lastUpstreamStart + MIN_INTERVAL_MS - Date.now();
      if (waitMs > 0) await sleep(waitMs);
      lastUpstreamStart = Date.now();
      const started = Date.now();
      try {
        const qs = opts.query ? "?" + new URLSearchParams(Object.entries(opts.query).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString() : "";
        const res = await transport(`${base}${path}${qs}`, {
          method,
          headers: { "X-API-Key": resolved.apiKey, accept: "application/json", ...(method === "GET" ? {} : { "content-type": "application/json" }) },
          ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }),
        });
        const json = await res.json().catch(() => null);
        const errorCode = typeof json?.error?.code === "number" ? json.error.code : null;
        const errorKey = sanitizeErrorKey(json?.error?.key);
        if (res.status < 400 && json != null) {
          breakerUntil.delete(breakerKey);
          const data = (Array.isArray(json.data) && Array.isArray(json.hotels) ? { data: json.data, hotels: json.hotels } : (json.data ?? json)) as T;
          const count = Array.isArray((data as any)?.[0]?.journeys) ? (data as any).reduce((a: number, b: any) => a + (Array.isArray(b?.journeys) ? b.journeys.length : 0), 0)
            : Array.isArray(data) ? data.length : null;
          logNuiteeCall({ produto, ambiente: resolved.mode, endpoint: endpointLogico(method, path), http_status_upstream: res.status, error_code: null, error_key: null, latencia_ms: Date.now() - started, tentativa: attempt, correlacao, shape_redigido: shapeRedigido(body), resultado: count === 0 ? "vazio" : "ok", ...(count != null ? { contagem: count } : {}), circuit_breaker: "fechado", mock });
          if (cacheKey) {
            if (searchCache.size >= SEARCH_CACHE_MAX) searchCache.delete(searchCache.keys().next().value as string);
            searchCache.set(cacheKey, { at: Date.now(), value: data });
          }
          return { status: "ok" as const, data, mode: resolved.mode, chargesRealMoney: resolved.chargesRealMoney };
        }
        const cls = classifyNuiteeFailure(res.status, errorCode);
        last = { code: cls.code, retryable: cls.retryable };
        const opensBreaker = cls.code === "product_not_enabled" || cls.code === "account_suspended";
        if (opensBreaker) breakerUntil.set(breakerKey, Date.now() + BREAKER_MS);
        logNuiteeCall({ produto, ambiente: resolved.mode, endpoint: endpointLogico(method, path), http_status_upstream: res.status, error_code: errorCode, error_key: errorKey, latencia_ms: Date.now() - started, tentativa: attempt, correlacao, shape_redigido: shapeRedigido(body), resultado: cls.classe, circuit_breaker: opensBreaker ? `aberto_ate_${new Date(Date.now() + BREAKER_MS).toISOString()}` : "fechado", mock });
        if (!idempotent || !cls.retryable || attempt >= cls.maxAttempts) break;
        // Backoff exponencial com jitter; honra Retry-After até 5s.
        const raRaw = typeof (res.headers as any)?.get === "function" ? (res.headers as any).get("retry-after") : (res.headers as any)?.["retry-after"];
        const raSec = Number(raRaw);
        if (Number.isFinite(raSec) && raSec > 5) break;
        await sleep(Number.isFinite(raSec) && raSec > 0 ? raSec * 1000 : 500 * 2 ** (attempt - 1) + Math.floor(Math.random() * 250));
      } catch {
        const cls = classifyNuiteeFailure(null, null);
        last = { code: cls.code, retryable: true };
        logNuiteeCall({ produto, ambiente: resolved.mode, endpoint: endpointLogico(method, path), http_status_upstream: null, error_code: null, error_key: null, latencia_ms: Date.now() - started, tentativa: attempt, correlacao, shape_redigido: shapeRedigido(body), resultado: cls.classe, circuit_breaker: "fechado", mock });
        if (!idempotent || attempt >= 3) break;
        await sleep(500 * 2 ** (attempt - 1) + Math.floor(Math.random() * 250));
      }
    }
    return { status: "provider_error" as const, code: last.code, retryable: last.retryable, message: "Nuitee request failed." };
  });
}

/** Preço de vitrine embutido para uma oferta Nuitee: um número só.
 *  Hotel: a tarifa devolvida já vem com a margem da agência dentro
 *  (parâmetro `margin` do /hotels/rates, que prevalece sobre o padrão
 *  da conta no dashboard) — somar margem/taxa de voo de novo cobraria
 *  a comissão duas vezes do cliente. Hotel com comissão não leva taxa
 *  extra da agência (tabela oficial). */
export async function nuiteeEmbeddedPrice(args: {
  baseFareUsd: number;
  passengers?: number;
  international?: boolean;
  eurUsdRate?: number;
  vertical?: "flight" | "hotel" | "experience";
}) {
  const providers = await getProviderRegistry();
  const provider = providers.find((p) => p.id === "nuitee");
  if (!provider) return null;
  if (args.vertical === "experience") {
    // Dashboard Experiences markup = 0% de propósito (não duplicar).
    // A margem da agência do painel entra UMA vez aqui; sem taxa de
    // emissão de voo nem taxa extra. Confirmar contratualmente se o
    // preço devolvido já traz comissão — se trouxer, vira igual hotel.
    const marginPct = provider.tariffs.find((t) => t.id === "agency_margin_percent")?.value ?? 0;
    const margin = Math.round(args.baseFareUsd * marginPct) / 100;
    const totalUsd = Math.round((args.baseFareUsd + margin) * 100) / 100;
    return { totalUsd, components: { baseFareUsd: Math.round(args.baseFareUsd * 100) / 100, agency_margin_percent: margin } };
  }
  if (args.vertical === "hotel") {
    const totalUsd = Math.round(args.baseFareUsd * 100) / 100;
    return { totalUsd, components: { baseFareUsd: totalUsd, agency_margin_included_in_rate: 0 } };
  }
  return embeddedPriceUsd({ ...args, provider });
}

// ---- Voo: rates → verify → prebooks → (Stripe SDK do cliente) → bookings ----
// Schema oficial: itinerário SÓ em legs[]; origin/destination/departureDate/
// returnDate na raiz NÃO são suportados (400 upstream colapsado em 502 nosso
// era o defeito). Sem paginação no servidor: busca única, fatia local.
export interface FlightSearchInput {
  legs: Array<{ origin: string; destination: string; date: string }>;
  adults: number; children?: number; infants?: number;
  /** Idades na data da viagem, uma por criança/bebê — obrigatórias
   *  quando a contagem é > 0 (validadas aqui; o schema upstream
   *  conhecido precifica por contagem, campo de idade não confirmado
   *  não é inventado no payload). */
  childAges?: number[]; infantAges?: number[];
  cabinClass?: string; currency?: string;
}
const CABIN_MAP: Record<string, string> = { economy: "Economy", business: "Business", first: "First" };
export function buildNuiteeFlightRatesBody(input: FlightSearchInput): Record<string, unknown> | null {
  const iata = /^[A-Z]{3}$/; const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!Array.isArray(input.legs) || input.legs.length < 1 || input.legs.length > 6) return null;
  for (const l of input.legs) {
    if (!iata.test(l.origin) || !iata.test(l.destination) || l.origin === l.destination || !iso.test(l.date)) return null;
    const [y, m, d] = l.date.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  }
  // Criança/bebê: contagem válida (bebê ≤ adulto, total ≤ 9) E idade
  // de cada um já na busca — contagem sem idade não passa; a data de
  // nascimento é reconferida contra estas idades no prebook.
  if (!validPassengerCounts(input.adults, input.children ?? 0, input.infants ?? 0)) return null;
  if (!validSearchAges(input.childAges ?? [], input.infantAges ?? [], input.children ?? 0, input.infants ?? 0)) return null;
  // premium_economy: enum upstream não confirmado — fail-closed, nunca
  // vender econômica rotulada premium.
  let cabinClass: string | undefined;
  if (input.cabinClass) { cabinClass = CABIN_MAP[input.cabinClass]; if (!cabinClass) return null; }
  return {
    legs: input.legs.map((l, i) => ({ origin: l.origin, destination: l.destination, date: l.date,
      ...(input.legs.length === 2 ? { direction: i === 0 ? "OUTBOUND" : "INBOUND" } : {}) })),
    adults: input.adults,
    ...(input.children ? { children: input.children } : {}),
    ...(input.infants ? { infants: input.infants } : {}),
    ...(cabinClass ? { cabinClass } : {}),
    currency: input.currency ?? "USD", country: "US",
    sort: { sortBy: "price", sortOrder: "asc" },
  };
}
export function nuiteeFlightRates(input: FlightSearchInput, opts?: { transport?: NuiteeTransport; registry?: ApiProvider[] }) {
  const body = buildNuiteeFlightRatesBody(input);
  if (!body) return Promise.resolve({ status: "provider_error" as const, code: "invalid_request" as const, retryable: false, message: "Invalid flight search." });
  return callNuitee(API_BASE, "/flights/rates", body, { ...opts, cacheKey: `flights:${JSON.stringify(body)}` });
}
export function nuiteeFlightVerify(offerId: string, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, "/flights/verify", { offerId }, opts);
}
export function nuiteeFlightPrebook(body: unknown, opts?: { transport?: NuiteeTransport }) {
  // Retorna prebookId + transactionId/secretKey do Stripe da Nuitee;
  // o cliente confirma o pagamento no SDK embutido (merchant of record).
  return callNuitee(API_BASE, "/flights/prebooks", body, opts);
}
export function nuiteeFlightBook(body: unknown, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, "/flights/bookings", body, opts);
}

// ---- Hotel: rates (margin) → prebook → book ----
// Fail-closed de comissão (presidente 22/dez/2026, item 6 do lote Código
// Canônico): margin é a comissão da agência embutida na tarifa e o valor
// enviado prevalece sobre o padrão da conta no dashboard Nuitee. Margem
// ausente, ≤0 ou não-finita NÃO chama a Nuitee — sem margin no corpo
// valeria o padrão do dashboard (pode ser 0%) e o site venderia hotel
// sem margem em silêncio; margin:0 explícito idem. A margem do painel
// do site sobrescreve qualquer body.margin do chamador. Ver
// docs/nuitee-comissao-gate.md.
export async function nuiteeHotelRates(
  body: Record<string, unknown>,
  opts?: { transport?: NuiteeTransport; registry?: ApiProvider[] },
) {
  const providers = opts?.registry ?? (await getProviderRegistry());
  const provider = providers.find((p) => p.id === "nuitee");
  const margin = provider?.tariffs.find((t) => t.id === "agency_margin_percent")?.value;
  if (typeof margin !== "number" || !Number.isFinite(margin) || margin <= 0) {
    return {
      status: "provider_error" as const,
      code: "missing_margin" as const,
      retryable: false,
      message: "Hotel search unavailable: agency margin is not configured.",
    };
  }
  const withMargin = { ...body, margin };
  return callNuitee(API_BASE, "/hotels/rates", withMargin, { transport: opts?.transport, cacheKey: `hotels:${JSON.stringify(withMargin)}` });
}
export function nuiteeHotelPrebook(offerId: string, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(BOOK_BASE, "/rates/prebook", { offerId, usePaymentSdk: true }, opts);
}
export function nuiteeHotelBook(body: unknown, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(BOOK_BASE, "/rates/book", body, opts);
}

// ---- Pós-venda voo/hotel ----
const enc = encodeURIComponent;
export function nuiteeFlightBooking(bookingId: string, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, `/flights/bookings/${enc(bookingId)}`, null, { ...opts, method: "GET" });
}
export function nuiteeFlightCancelQuote(bookingId: string, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, `/flights/bookings/${enc(bookingId)}/cancellations`, null, { ...opts, method: "GET" });
}
export function nuiteeFlightCancel(bookingId: string, opts?: { transport?: NuiteeTransport }) {
  // 200 = final (CANCELLED[_WITH_CHARGES]); 202 = pendente da companhia.
  return callNuitee(API_BASE, `/flights/bookings/${enc(bookingId)}/cancellations`, {}, opts);
}
export function nuiteeHotelBooking(bookingId: string, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(BOOK_BASE, `/bookings/${enc(bookingId)}`, null, { ...opts, method: "GET" });
}
export function nuiteeHotelCancel(bookingId: string, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(BOOK_BASE, `/bookings/${enc(bookingId)}`, {}, { ...opts, method: "PUT" });
}

// ---- Experiências: tours → availability → options → prebook → book ----
export function nuiteeExperienceSearch(query: Record<string, string | number | boolean | undefined>, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, "/experiences/tours", null, { ...opts, method: "GET", query, cacheKey: `exp:${JSON.stringify(query)}` });
}
export function nuiteeExperienceDetail(tourId: string, query?: Record<string, string | undefined>, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, `/experiences/tours/${enc(tourId)}`, null, { ...opts, method: "GET", query });
}
export function nuiteeExperienceAvailability(tourId: string, query?: Record<string, string | undefined>, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, `/experiences/tours/${enc(tourId)}/availability`, null, { ...opts, method: "GET", query });
}
export function nuiteeExperienceBookingOptions(tourId: string, body: unknown, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, `/experiences/tours/${enc(tourId)}/booking-options`, body, opts);
}
export function nuiteeExperiencePrebook(tourId: string, body: Record<string, unknown>, opts?: { transport?: NuiteeTransport }) {
  // usePaymentSdk:true = cliente paga no Stripe da Nuitee (MoR);
  // nunca CREDIT/linha de crédito sem ordem expressa (sem depósito).
  return callNuitee(API_BASE, `/experiences/tours/${enc(tourId)}/prebooks`, { usePaymentSdk: true, ...body }, opts);
}
export function nuiteeExperienceBook(body: unknown, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, "/experiences/bookings", body, opts);
}
export function nuiteeExperienceBooking(bookingId: string, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, `/experiences/bookings/${enc(bookingId)}`, null, { ...opts, method: "GET" });
}
export function nuiteeExperienceCancelPreview(bookingId: string, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, `/experiences/bookings/${enc(bookingId)}/cancel-preview`, null, { ...opts, method: "GET" });
}
export function nuiteeExperienceCancel(bookingId: string, body: unknown = {}, opts?: { transport?: NuiteeTransport }) {
  return callNuitee(API_BASE, `/experiences/bookings/${enc(bookingId)}/cancel`, body, opts);
}

// ---- Webhook (docs.nuitee.com/docs/using-liteapi-webhooks, 21/dez/2026) ----
// Endpoint pronto p/ cadastrar em Developer tools → Webhooks:
//   POST https://michelstravel.com/api/webhooks/nuitee  (preview: mesmo path)
// Auth oficial: Authentication Token do dashboard chega no header
// `authorization` → guardar o mesmo valor no secret NUITEE_WEBHOOK_SECRET.
// Assinatura opcional (suporte habilita, segredo por endpoint):
//   X-Request-Signature = hex(sha512(rawBody + secret + timestamp))
//   → secret NUITEE_WEBHOOK_SIGNING_SECRET. Sem nenhum dos dois: fail-closed.
export const NUITEE_WEBHOOK_PATH = "/api/webhooks/nuitee";
export const NUITEE_WEBHOOK_EVENTS = [
  "booking.book", "booking.cancel", "booking.book.hotelConfirmationNumber",
  "booking.checkinInstruction", "booking.prebook_error", "booking.book_error",
  "flight.book.confirmed", "flight.book.cancelled",
] as const;

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a); const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function verifyNuiteeWebhook(
  headers: Record<string, string | string[] | undefined>,
  rawBody?: Buffer | string,
): boolean {
  const h = (name: string) => { const v = headers[name]; return Array.isArray(v) ? v[0] : v; };
  const token = process.env.NUITEE_WEBHOOK_SECRET;
  const signing = process.env.NUITEE_WEBHOOK_SIGNING_SECRET;
  if (!token && !signing) return false; // fail-closed
  if (token) {
    const provided = h("authorization") || h("x-nuitee-webhook-secret") || h("x-webhook-secret");
    if (provided && safeEqual(provided.replace(/^Bearer\s+/i, ""), token)) return true;
  }
  if (signing && rawBody !== undefined) {
    const ts = h("x-request-timestamp"); const sig = h("x-request-signature");
    if (!ts || !/^\d+$/.test(ts) || !sig) return false;
    // Retry reusa o timestamp original: tolerância larga + dedupe por event_id.
    if (Math.abs(Date.now() / 1000 - Number(ts)) > 7 * 24 * 3600) return false;
    const expected = createHash("sha512")
      .update(Buffer.concat([Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody), Buffer.from(signing + ts)]))
      .digest("hex");
    if (safeEqual(sig.toLowerCase(), expected)) return true;
  }
  return false;
}

export interface NuiteeWebhookEvent {
  eventId: string | null; eventName: string | null; sandbox: boolean;
  bookingId: string | null; clientReference: string | null; status: string | null;
}

function parseMaybeJson(v: unknown): any {
  if (typeof v !== "string") return v;
  try { return JSON.parse(v); } catch { return v; }
}

/** Envelope oficial: event_id/event_name/sandbox + request/response
 *  stringificados. Extrai só ids/status — nunca loga payload com PII. */
export function parseNuiteeWebhookEvent(body: unknown): NuiteeWebhookEvent {
  const b: any = parseMaybeJson(body) ?? {};
  const req = parseMaybeJson(b.request); const res = parseMaybeJson(b.response);
  const pick = (...vals: unknown[]) => { for (const v of vals) if (typeof v === "string" && v) return v; return null; };
  return {
    eventId: pick(b.event_id, b.eventId, b.id),
    eventName: pick(b.event_name, b.eventName, b.event, b.type),
    sandbox: b.sandbox === true,
    bookingId: pick(res?.bookingId, res?.data?.bookingId, typeof req === "string" ? req : req?.bookingId, b.bookingId),
    clientReference: pick(res?.clientReference, res?.data?.clientReference, req?.clientReference),
    status: pick(res?.status, res?.data?.status),
  };
}

// Dedupe em memória (retry da Nuitee não processa duas vezes na mesma
// instância; conciliação durável entra com a chave sandbox no cofre).
const seenWebhookEvents = new Set<string>();
export function handleNuiteeWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>):
  | { ok: true; duplicate: boolean; event: NuiteeWebhookEvent }
  | { ok: false; code: "unauthorized" | "invalid_json" } {
  if (!verifyNuiteeWebhook(headers, rawBody)) return { ok: false, code: "unauthorized" };
  let body: unknown;
  try { body = JSON.parse(rawBody.toString("utf8")); } catch { return { ok: false, code: "invalid_json" }; }
  const event = parseNuiteeWebhookEvent(body);
  const key = event.eventId ?? createHash("sha256").update(rawBody).digest("hex");
  const duplicate = seenWebhookEvents.has(key);
  if (!duplicate) {
    seenWebhookEvents.add(key);
    if (seenWebhookEvents.size > 5000) seenWebhookEvents.clear();
  }
  return { ok: true, duplicate, event };
}

/** Evento ignorado (modo divergente, sem reserva, tipo desconhecido)
 *  ou falha transitória NÃO queima o dedupe: a reentrega da Nuitee
 *  tem de poder processar quando o estado alcançar o evento. */
export function forgetNuiteeWebhookEvent(event: NuiteeWebhookEvent, rawBody?: Buffer): void {
  const key = event.eventId ?? (rawBody ? createHash("sha256").update(rawBody).digest("hex") : null);
  if (key) seenWebhookEvents.delete(key);
}

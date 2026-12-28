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
import { createHash, timingSafeEqual } from "node:crypto";
import { embeddedPriceUsd, type ApiProvider } from "@shared/providers";
import { getProviderRegistry } from "./providerRegistry";
import { providerGate } from "@shared/providers";

const API_BASE = "https://api.liteapi.travel/v3.0";
const BOOK_BASE = "https://book.liteapi.travel/v3.0";

export type NuiteeErrorCode =
  | "provider_disabled"
  | "missing_key"
  | "missing_margin"
  | "unknown_provider"
  | "rate_limited"
  | "provider_error"
  | "network_error"
  | "invalid_response";

export type NuiteeResult<T> =
  | { status: "ok"; data: T; mode: "test" | "production"; chargesRealMoney: boolean }
  | { status: "provider_error"; code: NuiteeErrorCode; retryable: boolean; message: string };

export interface NuiteeTransport {
  (url: string, init: { method: string; headers: Record<string, string>; body?: string }): Promise<{
    status: number;
    json: () => Promise<any>;
  }>;
}

const defaultTransport: NuiteeTransport = async (url, init) => {
  const res = await fetch(url, init);
  return { status: res.status, json: () => res.json().catch(() => null) };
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

export function clearNuiteeSearchCache() {
  searchCache.clear();
}

async function resolveNuitee(): Promise<
  | { ok: true; provider: ApiProvider; apiKey: string; mode: "test" | "production"; chargesRealMoney: boolean }
  | { ok: false; code: NuiteeErrorCode }
> {
  const providers = await getProviderRegistry();
  const provider = providers.find((p) => p.id === "nuitee");
  const keyPresent = (env: string) => Boolean(process.env[env] && process.env[env] !== "undefined");
  const gate = providerGate(provider, keyPresent);
  if (!gate.canSell || !provider || !gate.mode) {
    return { ok: false, code: gate.reason === "ok" ? "provider_error" : gate.reason };
  }
  const env = gate.mode === "test" ? provider.testKeyEnv : provider.productionKeyEnv;
  return { ok: true, provider, apiKey: process.env[env]!, mode: gate.mode, chargesRealMoney: gate.chargesRealMoney };
}

async function callNuitee<T>(
  base: string,
  path: string,
  body: unknown,
  opts: { transport?: NuiteeTransport; cacheKey?: string; sleep?: (ms: number) => Promise<void>; method?: "GET" | "POST" | "PUT"; query?: Record<string, string | number | boolean | undefined> } = {},
): Promise<NuiteeResult<T>> {
  const resolved = await resolveNuitee();
  if (!resolved.ok) {
    return { status: "provider_error", code: resolved.code, retryable: false, message: "Nuitee unavailable (gate closed)." };
  }
  if (opts.cacheKey) {
    const hit = searchCache.get(opts.cacheKey);
    if (hit && Date.now() - hit.at < SEARCH_CACHE_MS) {
      return { status: "ok", data: hit.value as T, mode: resolved.mode, chargesRealMoney: resolved.chargesRealMoney };
    }
  }
  const transport = opts.transport ?? defaultTransport;
  const sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  return enqueueNuitee(async () => {
    let lastCode: NuiteeErrorCode = "network_error";
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await sleep(500 * 2 ** (attempt - 1)); // backoff 500ms, 1s
      try {
        const qs = opts.query ? "?" + new URLSearchParams(Object.entries(opts.query).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString() : "";
        const method = opts.method ?? "POST";
        const res = await transport(`${base}${path}${qs}`, {
          method,
          headers: { "X-API-Key": resolved.apiKey, accept: "application/json", ...(method === "GET" ? {} : { "content-type": "application/json" }) },
          ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }),
        });
        if (res.status === 429) { lastCode = "rate_limited"; continue; }
        if (res.status >= 500) { lastCode = "provider_error"; continue; }
        const json = await res.json();
        if (res.status >= 400 || json == null) {
          return { status: "provider_error", code: "provider_error" as const, retryable: false, message: `Nuitee HTTP ${res.status}` };
        }
        const data = (Array.isArray(json.data) && Array.isArray(json.hotels) ? { data: json.data, hotels: json.hotels } : (json.data ?? json)) as T; // preserva hotels[] (includeHotelData)
        if (opts.cacheKey) searchCache.set(opts.cacheKey, { at: Date.now(), value: data });
        return { status: "ok" as const, data, mode: resolved.mode, chargesRealMoney: resolved.chargesRealMoney };
      } catch {
        lastCode = "network_error";
      }
    }
    return { status: "provider_error" as const, code: lastCode, retryable: true, message: "Nuitee request failed after retries." };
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
export function nuiteeFlightRates(body: unknown, opts?: { transport?: NuiteeTransport }) {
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

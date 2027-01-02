// Checkout direto de voo (30/dez/2026): a oferta escolhida é a oferta
// vendida. Snapshot no servidor fixa oferta exata, modo (teste/produção),
// composição de passageiros e total exibido entre busca → seleção →
// prebook. Nada aqui chama API externa: quem chama serializa na fila
// única do provedor. White-label: snapshot é interno; ao cliente só
// saem checkoutMode/offerRef (sem nome de fornecedor).
import { createHash } from "node:crypto";
import type { FlightOffer } from "@shared/schema";

export type FlightCheckoutMode = "test" | "production";

export interface DirectFlightSnapshot {
  offer: FlightOffer;
  mode: FlightCheckoutMode;
  adults: number;
  children: number;
  infants: number;
  /** Idades declaradas na busca (na data da viagem); prebook confere
   *  a data de nascimento contra elas — trocar idade depois do preço
   *  não passa. */
  childAges: number[];
  infantAges: number[];
  international: boolean;
  /** Total exibido ao cliente na busca (preço embutido, USD). */
  displayedTotalUsd: number;
  /** Última data de viagem (YYYY-MM-DD): idade vale nela, não na compra. */
  lastTravelDate: string;
  expiresAtMs: number;
}

const SNAPSHOT_TTL_MS = 15 * 60_000;
const SNAPSHOT_MAX = 500;
const snapshots = new Map<string, DirectFlightSnapshot>();

// Persistência (01/jan/2027): o container do preview roda em mais de
// uma instância e reinicia — snapshot só em memória fazia a seleção
// devolver "Voo Indisponível" logo após a busca. O banco (Neon do
// preview) é a fonte compartilhada; memória é só cache local.
let snapshotTableReady: Promise<void> | null = null;
async function snapshotPool() {
  const { getPool, isDatabaseConfigured } = await import("../db");
  if (!isDatabaseConfigured()) return null;
  const pool = getPool();
  if (!snapshotTableReady) {
    snapshotTableReady = pool.query(
      `CREATE TABLE IF NOT EXISTS flight_offer_snapshots (
         ref TEXT PRIMARY KEY,
         payload JSONB NOT NULL,
         expires_at TIMESTAMPTZ NOT NULL
       )`,
    ).then(() => undefined).catch((e) => { snapshotTableReady = null; throw e; });
  }
  await snapshotTableReady;
  return pool;
}

function persistSnapshot(ref: string, snap: DirectFlightSnapshot): void {
  void (async () => {
    try {
      const pool = await snapshotPool();
      if (!pool) return;
      await pool.query(
        `INSERT INTO flight_offer_snapshots (ref, payload, expires_at)
         VALUES ($1, $2::jsonb, to_timestamp($3 / 1000.0))
         ON CONFLICT (ref) DO UPDATE SET payload = EXCLUDED.payload, expires_at = EXCLUDED.expires_at`,
        [ref, JSON.stringify(snap), snap.expiresAtMs],
      );
      await pool.query(`DELETE FROM flight_offer_snapshots WHERE expires_at < now()`);
    } catch (e) {
      console.warn("[flightCheckout] persist snapshot failed:", (e as Error)?.message);
    }
  })();
}

export function rememberDirectFlightOffers(
  offers: FlightOffer[],
  meta: { mode: FlightCheckoutMode; adults: number; children: number; infants: number; childAges?: number[]; infantAges?: number[]; international: boolean },
  now = Date.now(),
): void {
  for (const offer of offers) {
    const ref = (offer as any).offerRef as string | undefined;
    if (!ref || (offer as any).checkoutMode !== "direct") continue;
    const offerExpiry = offer.expiresAt ? Date.parse(offer.expiresAt) : NaN;
    const expiresAtMs = Math.min(
      now + SNAPSHOT_TTL_MS,
      Number.isFinite(offerExpiry) && offerExpiry > now ? offerExpiry : now + SNAPSHOT_TTL_MS,
    );
    const dates = (offer.slices ?? [])
      .flatMap((s) => (s.segments ?? []).map((seg) => String(seg.departureTime ?? "").slice(0, 10)))
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort();
    if (snapshots.size >= SNAPSHOT_MAX) snapshots.delete(snapshots.keys().next().value as string);
    const snap: DirectFlightSnapshot = {
      offer: structuredClone(offer),
      mode: meta.mode,
      adults: meta.adults, children: meta.children, infants: meta.infants,
      childAges: [...(meta.childAges ?? [])], infantAges: [...(meta.infantAges ?? [])],
      international: meta.international,
      displayedTotalUsd: offer.price,
      lastTravelDate: dates[dates.length - 1] ?? String(offer.departureTime).slice(0, 10),
      expiresAtMs,
    };
    snapshots.set(ref, snap);
    persistSnapshot(ref, snap);
  }
}

/** Aceita "offer:<ref>" ou o ref cru. Expirado = ausente (fail-closed):
 *  nunca substitui pela oferta "parecida" mais barata. */
export async function getDirectFlightSnapshot(idOrRef: string, now = Date.now()): Promise<DirectFlightSnapshot | null> {
  const ref = idOrRef.replace(/^offer:/, "");
  const cached = snapshots.get(ref);
  if (cached) {
    if (now >= cached.expiresAtMs) { snapshots.delete(ref); return null; }
    return cached;
  }
  try {
    const pool = await snapshotPool();
    if (!pool) return null;
    const { rows } = await pool.query(
      `SELECT payload FROM flight_offer_snapshots WHERE ref = $1 AND expires_at > to_timestamp($2 / 1000.0)`,
      [ref, now],
    );
    const snap = rows[0]?.payload as DirectFlightSnapshot | undefined;
    if (!snap || now >= snap.expiresAtMs) return null;
    snapshots.set(ref, snap);
    return snap;
  } catch (e) {
    console.warn("[flightCheckout] load snapshot failed:", (e as Error)?.message);
    return null;
  }
}

export function clearDirectFlightSnapshots(): void { snapshots.clear(); }

// ---- Idades criança/bebê (na data da viagem) ----
export interface PassengerAgeInput { type?: unknown; bornOn?: unknown; dateOfBirth?: unknown }

function ageOn(bornOn: string, onDate: string): number | null {
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bornOn);
  const o = /^(\d{4})-(\d{2})-(\d{2})$/.exec(onDate);
  if (!b || !o) return null;
  const born = Date.UTC(+b[1], +b[2] - 1, +b[3]);
  const on = Date.UTC(+o[1], +o[2] - 1, +o[3]);
  if (Number.isNaN(born) || Number.isNaN(on) || born > on) return null;
  // Rejeita datas inexistentes (ex.: 2027-02-30 vira março no Date.UTC).
  const d = new Date(born);
  if (d.getUTCFullYear() !== +b[1] || d.getUTCMonth() !== +b[2] - 1 || d.getUTCDate() !== +b[3]) return null;
  let age = +o[1] - +b[1];
  if (+o[2] < +b[2] || (+o[2] === +b[2] && +o[3] < +b[3])) age--;
  return age;
}

/** Bebê (sem assento) < 2 anos, criança 2–11, adulto ≥ 12 — sempre na
 *  última data de viagem. Composição tem de ser a da busca precificada:
 *  trocar tipo/idade depois do preço não passa. */
export function validatePassengerAges(
  passengers: PassengerAgeInput[],
  expected: { adults: number; children: number; infants: number; childAges?: number[]; infantAges?: number[] },
  lastTravelDate: string,
): { ok: true } | { ok: false; code: "passenger_count_mismatch" | "passenger_age_mismatch"; index?: number } {
  const counts = { adult: 0, child: 0, infant_without_seat: 0 };
  for (const p of passengers) {
    if (p.type === "adult" || p.type === "child" || p.type === "infant_without_seat") counts[p.type]++;
    else return { ok: false, code: "passenger_count_mismatch" };
  }
  if (counts.adult !== expected.adults || counts.child !== expected.children || counts.infant_without_seat !== expected.infants)
    return { ok: false, code: "passenger_count_mismatch" };
  if (expected.infants > expected.adults) return { ok: false, code: "passenger_count_mismatch" };
  const dobChildAges: number[] = []; const dobInfantAges: number[] = [];
  for (let i = 0; i < passengers.length; i++) {
    const bornOn = String(passengers[i].bornOn ?? passengers[i].dateOfBirth ?? "");
    const age = ageOn(bornOn, lastTravelDate);
    if (age == null) return { ok: false, code: "passenger_age_mismatch", index: i };
    const type = passengers[i].type;
    const valid = type === "infant_without_seat" ? age < 2 : type === "child" ? age >= 2 && age <= 11 : age >= 12;
    if (!valid) return { ok: false, code: "passenger_age_mismatch", index: i };
    if (type === "child") dobChildAges.push(age);
    if (type === "infant_without_seat") dobInfantAges.push(age);
  }
  // Idade da data de nascimento tem de ser a idade precificada na busca.
  const sameAges = (a: number[], b?: number[]) =>
    !b || (a.length === b.length && [...a].sort((x, y) => x - y).join() === [...b].sort((x, y) => x - y).join());
  if (!sameAges(dobChildAges, expected.childAges) || !sameAges(dobInfantAges, expected.infantAges))
    return { ok: false, code: "passenger_age_mismatch" };
  return { ok: true };
}

/** Contagens da busca: inteiros, ≥1 adulto, bebê ≤ adulto, total ≤ 9. */
export function validPassengerCounts(adults: number, children: number, infants: number): boolean {
  return [adults, children, infants].every((n) => Number.isInteger(n) && n >= 0)
    && adults >= 1 && infants <= adults && adults + children + infants <= 9;
}

/** Contagem sem idade não passa (Léo/Marina 30/dez): criança exige
 *  idade 2–11 e bebê 0–1 (na data da viagem), uma por passageiro.
 *  Sem idades a tarifa é chute — fail-closed já na busca. */
export function validSearchAges(
  childAges: unknown, infantAges: unknown, children: number, infants: number,
): childAges is number[] {
  const ok = (ages: unknown, count: number, min: number, max: number) =>
    Array.isArray(ages) && ages.length === count
    && ages.every((a) => Number.isInteger(a) && a >= min && a <= max);
  return ok(childAges, children, 2, 11) && ok(infantAges, infants, 0, 1);
}

/** Query param de idades: JSON "[5,7]" ou lista "5,7". Inválido = null. */
export function parseAgesParam(v: unknown): number[] | null {
  if (v === undefined || v === null || v === "") return [];
  if (Array.isArray(v)) return v.every((a) => Number.isInteger(a)) ? v as number[] : null;
  if (typeof v !== "string") return null;
  try {
    const parsed = JSON.parse(v);
    if (Array.isArray(parsed)) return parsed.every((a) => Number.isInteger(a)) ? parsed : null;
  } catch { /* tenta lista separada por vírgula */ }
  const parts = v.split(",").map((s) => Number(s.trim()));
  return parts.every((a) => Number.isInteger(a)) ? parts : null;
}

// ---- Preço reconferido (verify/prebook), nunca o total do cliente ----
const PRICE_PATHS: Array<(d: any) => unknown> = [
  // Verify real (docs Nuitee 01/jan/2027): data[0] é a journey;
  // pricing.display.total é a base do cliente, changes.pricing.new
  // quando o preço mudou desde a busca.
  (d) => d?.changes?.pricing?.new?.display?.total,
  (d) => d?.journey?.pricing?.display?.total,
  (d) => d?.pricing?.display?.total,
  (d) => d?.pricing?.total,
  (d) => d?.price?.total,
  (d) => d?.totalPrice,
  (d) => d?.offer?.pricing?.display?.total,
  (d) => d?.offer?.pricing?.total,
  (d) => d?.offer?.price?.total,
  (d) => d?.offers?.[0]?.pricing?.display?.total,
  (d) => d?.offers?.[0]?.pricing?.total,
  (d) => d?.journeys?.[0]?.offers?.[0]?.pricing?.display?.total,
];
const CURRENCY_PATHS: Array<(d: any) => unknown> = [
  (d) => d?.changes?.pricing?.new?.display?.currency,
  (d) => d?.journey?.pricing?.display?.currency,
  (d) => d?.pricing?.display?.currency,
  (d) => d?.pricing?.currency,
  (d) => d?.price?.currency,
  (d) => d?.currency,
  (d) => d?.offer?.pricing?.display?.currency,
  (d) => d?.offers?.[0]?.pricing?.display?.currency,
];

/** Base USD reconferida upstream. Sem preço legível ou moeda ≠ USD:
 *  null (fail-closed — não cobra pelo número que o cliente mandou). */
export function extractVerifiedBaseUsd(data: any): number | null {
  const raw = data?.data ?? data ?? {};
  const d = Array.isArray(raw) ? (raw[0] ?? {}) : raw;
  for (const path of CURRENCY_PATHS) {
    const c = path(d);
    if (typeof c === "string" && c && c.toUpperCase() !== "USD") return null;
    if (typeof c === "string" && c) break;
  }
  for (const path of PRICE_PATHS) {
    const n = Number(path(d));
    if (Number.isFinite(n) && n > 0) return Math.round(n * 100) / 100;
  }
  return null;
}

// ---- Idempotência do prebook (processo único; TTL curto) ----
// Mesma chave + mesmo payload (dono+oferta+passageiros) = mesma resposta,
// sem segunda chamada upstream nem segunda reserva. Mesma chave com
// payload diferente = conflito. Falha não fica cacheada: retry real pode
// tentar de novo (prebook sem pagamento não cobra ninguém).
export interface PrebookOutcome { status: number; body: Record<string, unknown> }
interface IdemEntry { payloadHash: string; promise: Promise<PrebookOutcome>; expiresAtMs: number }
const idem = new Map<string, IdemEntry>();
const IDEM_TTL_MS = 30 * 60_000;
const IDEM_MAX = 500;

export function prebookPayloadHash(parts: unknown): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

// Duplo clique com chave nova também é 1 prebook: payload idêntico
// (dono+oferta+passageiros) em voo devolve a mesma promessa. Depois de
// concluir, só a chave repete a resposta (compra nova legítima com
// chave nova não fica bloqueada pelo payload).
const inFlightByPayload = new Map<string, Promise<PrebookOutcome>>();

export async function runIdempotentPrebook(
  key: string,
  payloadHash: string,
  run: () => Promise<PrebookOutcome>,
  now = Date.now(),
): Promise<PrebookOutcome> {
  const existing = idem.get(key);
  if (existing && now < existing.expiresAtMs) {
    if (existing.payloadHash !== payloadHash)
      return { status: 409, body: { error: "Pedido repetido com dados diferentes. Revise e tente novamente.", code: "idempotency_conflict", retryable: false } };
    return existing.promise;
  }
  const inFlight = inFlightByPayload.get(payloadHash);
  if (inFlight) return inFlight;
  if (idem.size >= IDEM_MAX) idem.delete(idem.keys().next().value as string);
  const promise = (async () => {
    try {
      const outcome = await run();
      if (outcome.status >= 400) idem.delete(key); // erro não trava retry
      return outcome;
    } finally {
      inFlightByPayload.delete(payloadHash);
    }
  })();
  idem.set(key, { payloadHash, promise, expiresAtMs: now + IDEM_TTL_MS });
  inFlightByPayload.set(payloadHash, promise);
  return promise;
}

export function clearPrebookIdempotency(): void { idem.clear(); inFlightByPayload.clear(); }

// ---- Trava do book: emissão concorrente da mesma reserva = 1 chamada ----
// Segunda chamada espera a primeira e relê a reserva já emitida
// (alreadyBooked), nunca emite duas vezes upstream.
const bookLocks = new Map<string, Promise<unknown>>();

export async function runExclusiveBook<T>(bookingId: string, run: () => Promise<T>): Promise<T> {
  const previous = bookLocks.get(bookingId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((r) => { release = r; });
  bookLocks.set(bookingId, previous.then(() => current));
  await previous.catch(() => {});
  try {
    return await run();
  } finally {
    release();
    // Limpa só se ninguém enfileirou depois de nós.
    const tail = bookLocks.get(bookingId)!;
    void tail.then(() => { if (bookLocks.get(bookingId) === tail) bookLocks.delete(bookingId); });
  }
}

/** Dono conferido no book: só quem fez o prebook emite. Sem dono na
 *  reserva ou dono diferente = não encontrada (não vaza existência). */
export function isBookingOwner(booking: { userId?: string | null }, userId: string | null): boolean {
  return Boolean(userId && booking.userId && booking.userId === userId);
}

// ---- Escopo da rota: doméstico x internacional (taxa da agência) ----
// A taxa sai da fórmula existente (shared/providers embeddedPriceUsd):
// internacional US$75/passageiro; doméstico US$40/passageiro, teto de
// 4 cobranças/reserva. O escopo é o país real de origem/destino de
// cada trecho buscado — nunca fixo. Aeroporto fora da tabela =
// internacional (conservador: mantém o comportamento anterior, nunca
// subcobra a taxa; ampliar a tabela é o caminho p/ doméstico novo).
// Territórios dos EUA (PR/VI/GU/AS/MP) contam como US: voo sem
// passaporte, escopo doméstico.
const AIRPORT_COUNTRIES: Record<string, string> = {
  US: "EWR JFK LGA BOS PVD BDL MHT PWM BTV ALB BUF ROC SYR ISP HPN SWF PHL PIT MDT ABE AVP TTN ACY BWI DCA IAD RIC ORF ROA CHO CLT RDU GSO AVL ILM CHS CAE MYR GSP ATL SAV AGS BHM HSV MOB JAN MEM BNA TYS CHA TRI LEX SDF CVG CMH DAY CLE CAK TOL DTW GRR LAN FNT IND FWA SBN ORD MDW MKE MSN GRB MSP RST DLH DSM CID DBQ OMA LNK MCI STL SGF ICT OKC TUL DFW DAL HOU IAH AUS SAT ELP LBB AMA MAF CRP HRL MSY BTR LFT SHV LIT XNA DEN COS ASE EGE HDN MTJ GJT SLC BOI IDA JAC BZN BIL MSO FCA GTF RAP FSD FAR BIS ABQ SAF TUS PHX AZA FLG LAS RNO LAX BUR LGB SNA ONT PSP SAN SBA SBP FAT SJC SFO OAK SMF RNO SEA PDX EUG MFR GEG PSC BOI ANC FAI JNU KTN SIT ADQ BET OME BRW HNL OGG KOA LIH ITO MIA FLL PBI RSW SRQ TPA PIE MCO SFB MLB DAB JAX PNS VPS ECP TLH GNV SJU BQN PSE STT STX GUM SPN PPG NYC WAS",
  BR: "GRU CGH VCP GIG SDU BSB CNF PLU VIX SSA FOR REC NAT MCZ JPA AJU POA CWB FLN IGU MAO BEL GYN CGB CGR PMW THE SLZ STM MCP BVB PVH RBR CZS IOS BPS VDC MOC GVR JDO PNZ LDB MGF JOI CXJ PFB RAO UDI SJP PPB AQA MII JTC BAU CAC DOU CMG BYO RVD ARU TBT SAO RIO",
  CA: "YYZ YUL YVR YYC YEG YOW YWG YHZ YQB YYT",
  MX: "MEX CUN GDL MTY TIJ PVR SJD CZM MID OAX TLC NLU",
  DO: "PUJ SDQ STI POP LRM", PA: "PTY PAC", CR: "SJO LIR",
  CO: "BOG MDE CTG CLO BAQ SMR ADZ", PE: "LIM CUZ AQP", CL: "SCL",
  AR: "EZE AEP COR MDZ ROS BRC SLA TUC", UY: "MVD", PY: "ASU",
  BO: "LPB VVI CBB", EC: "GYE UIO", VE: "CCS VLN", GT: "GUA",
  SV: "SAL", HN: "SAP TGU RTB", NI: "MGA", CU: "HAV VRA HOG",
  BS: "NAS FPO", JM: "MBJ KIN", AW: "AUA", CW: "CUR", TT: "POS",
  BB: "BGI", LC: "UVF", AG: "ANU", KY: "GCM", TC: "PLS",
  PT: "LIS OPO FAO", ES: "MAD BCN VLC SVQ PMI AGP BIO",
  FR: "CDG ORY NCE LYS MRS TLS BOD PAR", GB: "LHR LGW STN LTN MAN EDI BHX GLA LON",
  IE: "DUB SNN ORK", DE: "FRA MUC BER HAM DUS CGN STR",
  NL: "AMS EIN RTM", BE: "BRU CRL", CH: "ZRH GVA BSL",
  IT: "FCO MXP LIN VCE NAP BLQ PSA", AT: "VIE SZG", CZ: "PRG",
  GR: "ATH SKG HER", TR: "IST SAW AYT ESB", IL: "TLV",
  AE: "DXB AUH SHJ", QA: "DOH", SA: "RUH JED DMM", EG: "CAI HRG SSH",
  MA: "CMN RAK AGA", NG: "LOS ABV", KE: "NBO MBA", ET: "ADD",
  ZA: "JNB CPT DUR", AO: "LAD", MZ: "MPM", CV: "RAI SID",
  JP: "NRT HND KIX NGO FUK CTS", KR: "ICN GMP PUS",
  CN: "PEK PKX PVG SHA CAN SZX CTU", HK: "HKG", TW: "TPE TSA",
  SG: "SIN", TH: "BKK DMK HKT CNX", VN: "SGN HAN DAD",
  PH: "MNL CEB", ID: "CGK DPS SUB", MY: "KUL PEN",
  IN: "DEL BOM BLR HYD MAA CCU GOI", LK: "CMB", NP: "KTM",
  AU: "SYD MEL BNE PER ADL OOL CNS", NZ: "AKL WLG CHC ZQN",
  FJ: "NAN", IS: "KEF", NO: "OSL BGO", SE: "ARN GOT",
  DK: "CPH BLL", FI: "HEL", PL: "WAW KRK GDN", HU: "BUD",
  RO: "OTP CLJ", BG: "SOF VAR", HR: "ZAG DBV SPU", RS: "BEG",
  UA: "KBP LWO", RU: "SVO DME VKO LED",
};
const AIRPORT_COUNTRY = new Map<string, string>();
for (const [country, codes] of Object.entries(AIRPORT_COUNTRIES))
  for (const code of codes.split(" ")) if (!AIRPORT_COUNTRY.has(code)) AIRPORT_COUNTRY.set(code, country);

export function airportCountry(code: unknown): string | null {
  return AIRPORT_COUNTRY.get(String(code ?? "").trim().toUpperCase()) ?? null;
}

/** Internacional se qualquer trecho cruza fronteira, se a viagem
 *  envolve mais de um país, ou se algum aeroporto é desconhecido.
 *  Doméstico só com todos os aeroportos conhecidos no mesmo país
 *  (EWR→MCO, GRU→GIG). */
export function isInternationalRoute(legs: Array<{ origin?: unknown; destination?: unknown }>): boolean {
  if (!legs?.length) return true;
  const countries = new Set<string>();
  for (const leg of legs) {
    const from = airportCountry(leg.origin);
    const to = airportCountry(leg.destination);
    if (!from || !to) return true;
    if (from !== to) return true;
    countries.add(from);
  }
  return countries.size > 1;
}

// ---- Valor do PaymentIntent do prebook x total confirmado ----
// O clientSecret só sai p/ o cliente depois desta conferência: valor
// divergente, moeda ≠ USD ou valor ilegível/ausente = fail-closed,
// ninguém cobra por um número que o servidor não confirmou.
export function checkPrebookAmount(
  amountUsd: number | null | undefined,
  currency: string | null | undefined,
  confirmedTotalUsd: number,
): { ok: true } | { ok: false; code: "prebook_amount_unverified" | "prebook_amount_mismatch" } {
  if (currency && currency.toUpperCase() !== "USD") return { ok: false, code: "prebook_amount_unverified" };
  if (amountUsd == null || !Number.isFinite(amountUsd) || amountUsd <= 0)
    return { ok: false, code: "prebook_amount_unverified" };
  if (Math.abs(amountUsd - confirmedTotalUsd) > 0.01)
    return { ok: false, code: "prebook_amount_mismatch" };
  return { ok: true };
}

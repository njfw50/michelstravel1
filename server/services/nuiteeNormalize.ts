// Normalização Nuitee -> formato que as páginas já consomem (P1/P5/P6,
// presidente 21/dez/2026 23:07). Puro/testável. White-label: nenhum campo
// expõe o nome do provedor ao cliente além do código interno `provider`.
import type { FlightOffer } from "@shared/schema";
import { nuiteeEmbeddedPrice } from "./nuitee";

const arr = (v: any): any[] => Array.isArray(v) ? v : [];
const num = (v: any): number | null => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const str = (v: any): string | null => typeof v === "string" && v ? v : null;

export function extractList(data: any): any[] {
  if (Array.isArray(data)) return data;
  for (const k of ["offers","flights","results","tours","data","hotels","rates"]) if (Array.isArray(data?.[k])) return data[k];
  return [];
}

// Shape sandbox real (prova preview 30/dez/2026): journey pode trazer
// segments[] achatados (ida+volta+conexões numa lista só), companhia
// aninhada (airline/carrier/marketingCarrier {code,name}) ou campos
// alternativos, e duração ausente. Normalizador aceita todas as
// variantes conhecidas e agrupa segmentos por trecho esperado —
// nunca devolve só o 1º segmento como se fosse a oferta inteira.
const firstStr = (...vs: any[]): string | null => { for (const v of vs) { const x = str(v); if (x) return x; } return null; };
const carrierOf = (sg: any) => {
  const nested = [sg?.marketingCarrier, sg?.operatingCarrier, sg?.carrier, sg?.airline, sg?.airlineInfo].find((x: any) => x && typeof x === "object") ?? {};
  const code = firstStr(sg?.carrier?.marketingCode, sg?.carrier?.operatingCode, sg?.carrierCode, sg?.airlineCode, sg?.marketingCarrierCode, sg?.operatingCarrierCode, sg?.carrier_code, nested.code, nested.iataCode, nested.id, typeof sg?.airline === "string" ? sg.airline : null, typeof sg?.carrier === "string" ? sg.carrier : null);
  const name = firstStr(sg?.carrier?.marketingName, sg?.carrier?.operatingName, sg?.carrierName, sg?.airlineName, sg?.marketingCarrierName, sg?.operatingCarrierName, nested.name, nested.airlineName);
  return { code, name };
};
const flightNumberOf = (sg: any, code: string | null) => {
  const raw = firstStr(sg?.flight?.marketingNumber, sg?.flight?.operatingNumber, sg?.flightNumber, sg?.flight_number, sg?.flightNo, sg?.number, sg?.flight?.number, sg?.flight?.flightNumber);
  if (!raw) return code;
  return code && /^\d+$/.test(raw) ? `${code}${raw}` : raw;
};
const isoDuration = (minutes: number) => `PT${Math.floor(minutes / 60)}H${minutes % 60}M`;
const durationOf = (sg: any, dep: string | null, arv: string | null): string => {
  const d = firstStr(sg?.duration?.iso8601, sg?.duration, sg?.flightDuration, sg?.elapsedTime, sg?.durationIso);
  if (d && d !== "PT0M") return d;
  const mins = num(sg?.duration?.minutes ?? sg?.durationMinutes ?? sg?.durationInMinutes ?? sg?.elapsedMinutes ?? sg?.blockMinutes);
  if (mins && mins > 0) return isoDuration(Math.round(mins));
  // Sem duração do fornecedor: diferença dep→arr (horários locais;
  // mesmo fuso na rota doméstica da prova). Melhor que PT0M falso.
  if (dep && arv) { const diff = Math.round((Date.parse(arv) - Date.parse(dep)) / 60000); if (diff > 0 && diff < 3000) return isoDuration(diff); }
  return "PT0M";
};
const depOf = (sg: any) => firstStr(sg?.departureTime, sg?.departure, sg?.departingAt, sg?.departureDateTime, sg?.departureAt, sg?.from?.time, sg?.origin?.time);
const arvOf = (sg: any) => firstStr(sg?.arrivalTime, sg?.arrival, sg?.arrivingAt, sg?.arrivalDateTime, sg?.arrivalAt, sg?.to?.time, sg?.destination?.time);
const orgOf = (sg: any) => firstStr(sg?.originCode, sg?.departureAirportCode, sg?.departureAirport, sg?.fromCode, typeof sg?.origin === "string" ? sg.origin : null, sg?.origin?.code, sg?.from?.code, sg?.departure?.airportCode);
const dstOf = (sg: any) => firstStr(sg?.destinationCode, sg?.arrivalAirportCode, sg?.arrivalAirport, sg?.toCode, typeof sg?.destination === "string" ? sg.destination : null, sg?.destination?.code, sg?.to?.code, sg?.arrival?.airportCode);

// Agrupa segmentos em trechos: legs[]/slices[]/itineraries[] do
// fornecedor quando existem; senão lista achatada cortada quando o
// destino do trecho esperado é alcançado (EWR→ATL→MCO | MCO→EWR).
function segmentGroups(journey: any, o: any, expected: Array<{ origin: string; destination: string }>): any[][] {
  for (const src of [journey, o]) {
    for (const key of ["legs", "slices", "itineraries", "journeys"]) {
      const groups = arr(src?.[key]).map((g: any) => arr(g?.segments)).filter((g: any[]) => g.length);
      if (groups.length) return groups;
    }
    const dir = [arr(src?.outbound?.segments), arr(src?.inbound?.segments ?? src?.return?.segments)].filter((g: any[]) => g.length);
    if (dir.length) return dir;
  }
  const flat = arr(journey?.segments).length ? arr(journey.segments) : arr(o?.segments);
  if (!flat.length) return [];
  if (expected.length < 2) return [flat];
  const groups: any[][] = []; let cur: any[] = []; let leg = 0;
  for (const sg of flat) {
    cur.push(sg);
    if (leg < expected.length - 1 && dstOf(sg) === expected[leg].destination) { groups.push(cur); cur = []; leg++; }
  }
  if (cur.length) groups.push(cur);
  return groups;
}

export async function normalizeNuiteeFlights(data: any, q: { origin: string; destination: string; passengers?: number; international?: boolean; legs?: Array<{ origin: string; destination: string }> }): Promise<FlightOffer[]> {
  const eurUsdRate = num(process.env.NUITEE_EUR_USD_RATE) ?? undefined;
  const out: FlightOffer[] = [];
  const expected = q.legs?.length ? q.legs : [{ origin: q.origin, destination: q.destination }];
  const journeys: Array<{ journey: any; offer: any }> = [];
  for (const batch of arr(data)) {
    for (const j of arr(batch?.journeys)) for (const o of arr(j?.offers)) journeys.push({ journey: j, offer: o });
  }
  if (!journeys.length) for (const o of extractList(data)) journeys.push({ journey: o, offer: o });
  const seen = new Set<string>();
  for (const { journey, offer: o } of journeys) {
    const offerId = str(o.offerId ?? o.id ?? o.rateId); if (!offerId || seen.has(offerId)) continue;
    const base = num(o.pricing?.display?.total ?? o.pricing?.total ?? o.price?.total ?? o.totalPrice ?? o.price ?? o.amount);
    if (base == null || base <= 0) continue;
    const priced = await nuiteeEmbeddedPrice({ baseFareUsd: base, passengers: q.passengers ?? 1, international: q.international ?? true, eurUsdRate, vertical: "flight" });
    if (!priced) continue;
    const groups = segmentGroups(journey, o, expected);
    if (!groups.length) continue;
    const slices = groups.map((segs: any[], gi: number) => {
      const f = segs[0]; const l = segs[segs.length - 1];
      const dep = depOf(f); const arv = arvOf(l);
      return { duration: durationOf(arr(journey.legs)[gi] ?? {}, dep, arv) !== "PT0M" ? durationOf(arr(journey.legs)[gi] ?? {}, dep, arv) : durationOf({}, dep, arv),
        originCode: orgOf(f) ?? expected[gi]?.origin ?? q.origin, originCity: str(f.originCity),
        destinationCode: dstOf(l) ?? expected[gi]?.destination ?? q.destination, destinationCity: str(l.destinationCity),
        segments: segs.map((sg: any) => { const c = carrierOf(sg); const d = depOf(sg); const a = arvOf(sg); return { segmentId: str(sg.segmentKey ?? sg.segmentId ?? sg.id) ?? offerId,
          carrierCode: c.code ?? "", carrierName: c.name ?? c.code ?? "",
          flightNumber: flightNumberOf(sg, c.code) ?? "",
          aircraftType: firstStr(sg.aircraftType, sg.aircraft?.name, sg.equipment),
          departureTime: d ?? "", arrivalTime: a ?? "",
          duration: durationOf(sg, d, a),
          originCode: orgOf(sg) ?? q.origin,
          originName: firstStr(sg.originName, sg.departureAirportName, sg.origin?.name) ?? orgOf(sg) ?? q.origin, originCity: str(sg.originCity), originTerminal: firstStr(sg.originTerminal, sg.departureTerminal),
          destinationCode: dstOf(sg) ?? q.destination,
          destinationName: firstStr(sg.destinationName, sg.arrivalAirportName, sg.destination?.name) ?? dstOf(sg) ?? q.destination, destinationCity: str(sg.destinationCity),
          destinationTerminal: firstStr(sg.destinationTerminal, sg.arrivalTerminal) }; }) };
    });
    const seg = groups[0][0]; const dep = depOf(seg); const arv = arvOf(groups[0][groups[0].length - 1]);
    if (!dep || !arv) continue;
    // Ida+volta pedida e oferta sem volta = incompleta, não vende
    // como se fosse a viagem inteira (fail-closed).
    if (expected.length > 1 && slices.length < expected.length) continue;
    seen.add(offerId);
    const c0 = carrierOf(seg);
    out.push({
      id: `offer:${offerId}`, checkoutMode: "direct", offerRef: offerId,
      airline: c0.name ?? c0.code ?? firstStr(o.airlineName) ?? "Companhia aérea",
      flightNumber: flightNumberOf(seg, c0.code) ?? "",
      departureTime: dep, arrivalTime: arv,
      duration: slices[0].duration,
      price: priced.totalUsd, currency: "USD",
      stops: Math.max(0, slices[0].segments.length - 1),
      expiresAt: str(o.expiresAt ?? o.expiry), logoUrl: null, aircraftType: firstStr(seg.aircraftType, seg.equipment),
      originCity: str(seg.originCity), destinationCity: str(groups[0][groups[0].length - 1].destinationCity),
      originCode: slices[0].originCode, destinationCode: slices[0].destinationCode,
      cabinClass: str(o.cabinClass ?? seg.cabinClass) ?? "economy",
      slices,
    } as FlightOffer);
  }
  return out.sort((a, b) => a.price - b.price);
}

export function normalizeNuiteeHotels(data: any) {
  // Shape real LiteAPI (homologação 28/dez/2026): data[]={hotelId,roomTypes:[{offerId,
  // offerRetailRate:{amount,currency},rates:[{name,boardName,retailRate:{total:[{amount,
  // currency}],taxesAndFees:[{amount,currency,included,description}]},cancellationPolicies:
  // {refundableTag}}]}]} + hotels[] (includeHotelData) com nome/foto/endereço.
  const hotelInfo = new Map<string, any>();
  for (const h of arr(data?.hotels)) { const id = str(h.id ?? h.hotelId); if (id) hotelInfo.set(id, h); }
  return extractList(data).map((h: any) => {
    const info = hotelInfo.get(str(h.hotelId ?? h.id) ?? "") ?? {};
    const offers = arr(h.roomTypes).map((rt: any) => {
      const rate = arr(rt.rates)[0] ?? {};
      const totalArr = arr(rate.retailRate?.total);
      const amount = num(rt.offerRetailRate?.amount ?? totalArr[0]?.amount);
      const currency = str(rt.offerRetailRate?.currency ?? totalArr[0]?.currency) ?? "USD";
      const taxes = arr(rate.retailRate?.taxesAndFees);
      const excluded = taxes.filter((t: any) => t.included === false);
      const resortFees = excluded.filter((t: any) => /resort|destination|facility/i.test(String(t.description ?? t.name ?? "")));
      const sum = (xs: any[]) => Math.round(xs.reduce((a: number, t: any) => a + (num(t.amount) ?? 0), 0) * 100) / 100;
      return { rateId: str(rt.offerId ?? rate.offerId), total: { amount: amount != null ? String(amount) : "", currency },
        boardType: str(rate.boardName ?? rate.boardType), roomName: str(rate.name),
        paymentType: "prepaid", freeCancellation: rate.cancellationPolicies?.refundableTag === "RFN",
        taxesAndFeesExcluded: excluded.length ? { amount: String(sum(excluded)), currency } : null,
        resortFee: resortFees.length ? { amount: String(sum(resortFees)), currency } : null };
    }).filter((r: any) => r.rateId && Number(r.total.amount) > 0)
      .sort((a: any, b: any) => Number(a.total.amount) - Number(b.total.amount));
    // Legado (fixture antiga): rates direto no hotel.
    const legacy = arr(h.rates).map((r: any) => ({ rateId: str(r.offerId ?? r.rateId ?? r.id), total: { amount: String(num(r.price?.total ?? r.totalPrice ?? r.price) ?? ""), currency: str(r.price?.currency ?? r.currency) ?? "USD" }, boardType: str(r.boardType), roomName: null, paymentType: "prepaid", freeCancellation: Boolean(r.freeCancellation ?? r.cancellation?.free), taxesAndFeesExcluded: null, resortFee: null }))
      .filter((r: any) => r.rateId && Number(r.total.amount) > 0);
    const cheapest = offers[0] ?? legacy.sort((a: any, b: any) => Number(a.total.amount) - Number(b.total.amount))[0] ?? null;
    const name = str(info.name ?? h.name ?? h.hotelName);
    return { searchResultId: str(h.hotelId ?? h.id) ?? "", accommodationId: str(h.hotelId ?? h.id),
      name: name ?? "Hotel", stars: num(info.stars ?? info.starRating ?? h.stars ?? h.starRating),
      reviewScore: num(info.reviewScore ?? info.rating ?? h.reviewScore ?? h.rating), reviewCount: num(info.reviewCount ?? h.reviewCount),
      photo: str(info.main_photo ?? info.mainPhoto ?? info.photo ?? h.photo ?? h.mainPhoto ?? arr(info.hotelImages)[0]?.url ?? h.images?.[0]),
      photos: arr(info.hotelImages).map((x: any) => str(x?.url)).filter(Boolean),
      address: str(info.address ?? h.address), amenities: arr(info.hotelFacilities ?? h.amenities).filter((x: any) => typeof x === "string"),
      checkInTime: str(info.checkinCheckoutTimes?.checkin ?? h.checkInTime), checkOutTime: str(info.checkinCheckoutTimes?.checkout ?? h.checkOutTime),
      cheapestRate: cheapest, checkoutMode: "direct" };
  }).filter((h: any) => h.searchResultId && h.cheapestRate);
}

export async function normalizeNuiteeExperiences(data: any) {
  const out: any[] = [];
  for (const t of extractList(data)) {
    const id = str(t.id ?? t.tourId); if (!id) continue;
    const base = num(t.price?.total ?? t.priceFrom ?? t.price ?? t.amount);
    let price: number | null = null;
    if (base != null && base > 0) { const p = await nuiteeEmbeddedPrice({ baseFareUsd: base, vertical: "experience" }); price = p?.totalUsd ?? null; }
    out.push({ id, name: str(t.name ?? t.title) ?? "Experiência", description: str(t.description), photo: str(t.photo ?? t.mainPhoto ?? t.images?.[0]), duration: str(t.duration), rating: num(t.rating ?? t.reviewScore), price, currency: "USD" });
  }
  return out;
}

/** Extrai ids de pagamento do prebook sem nunca logar secretKey.
 *  amountUsd/currency: valor que o PaymentIntent vai cobrar, p/
 *  conferência contra o total confirmado ANTES de entregar o
 *  clientSecret (divergência/ausência = fail-closed no chamador).
 *  Campos do provedor são decimais na moeda; só paymentIntent.amount
 *  segue o padrão Stripe (centavos). */
export function extractPrebookPayment(data: any) {
  const raw = data?.data ?? data ?? {};
  const d = Array.isArray(raw) ? (raw[0] ?? {}) : raw;
  const piCents = num(d.paymentIntent?.amount ?? d.payment_intent?.amount);
  const amountUsd = piCents != null && piCents > 0
    ? Math.round(piCents) / 100
    : num(d.amount ?? d.totalAmount ?? d.amountDue ?? d.chargeAmount ?? d.total
        ?? (typeof d.price === "number" ? d.price : d.price?.total)
        ?? d.journey?.pricing?.display?.total ?? d.pricing?.display?.total ?? d.pricing?.total
        ?? d.payment?.amount ?? d.paymentAmount);
  const currency = str(d.currency ?? d.price?.currency ?? d.pricing?.display?.currency
    ?? d.pricing?.currency ?? d.payment?.currency ?? d.paymentIntent?.currency);
  return {
    prebookId: str(d.prebookId ?? d.id), transactionId: str(d.transactionId),
    secretKey: str(d.secretKey ?? d.clientSecret),
    expiresAt: str(d.reservationExpiresAt ?? d.expiresAt),
    amountUsd: amountUsd != null && amountUsd > 0 ? Math.round(amountUsd * 100) / 100 : null,
    currency,
  };
}
export function extractBookingRef(data: any) {
  const raw = data?.data ?? data ?? {};
  const d = Array.isArray(raw) ? (raw[0] ?? {}) : raw;
  const loc = Array.isArray(d.airlineLocators) ? d.airlineLocators[0] : undefined;
  return { bookingId: str(d.bookingId ?? d.id), reference: str(d.bookingRef ?? d.bookingReference ?? d.reference ?? d.confirmationNumber ?? d.hotelConfirmationNumber ?? loc?.airlinePnr), status: str(d.status), ticketNumber: str(d.ticketNumber ?? d.ticketNumbers?.[0]) };
}

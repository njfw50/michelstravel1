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

export async function normalizeNuiteeFlights(data: any, q: { origin: string; destination: string; passengers?: number; international?: boolean }): Promise<FlightOffer[]> {
  const eurUsdRate = num(process.env.NUITEE_EUR_USD_RATE) ?? undefined;
  const out: FlightOffer[] = [];
  // Shape oficial: data[] (lotes por provedor) -> journeys[] -> offers[],
  // preço em pricing.display.total; segmentos na journey. Legado
  // {offers:[...]} continua aceito p/ fixture antiga.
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
    const journeyLegs = arr(journey.legs);
    const segOf = (leg: any) => arr(leg?.segments)[0] ?? leg;
    const firstLeg = journeyLegs[0];
    const seg = segOf(firstLeg) ?? arr(journey.segments ?? o.segments ?? o.slices?.[0]?.segments)[0] ?? o;
    const dep = str(seg.departureTime ?? seg.departure ?? seg.departingAt ?? o.departureTime);
    const arv = str(seg.arrivalTime ?? seg.arrival ?? seg.arrivingAt ?? o.arrivalTime);
    if (!dep || !arv) continue;
    seen.add(offerId);
    const carrier = str(seg.carrierCode ?? seg.airlineCode ?? seg.marketingCarrierCode ?? o.carrierCode) ?? "";
    const slices = (journeyLegs.length ? journeyLegs : [null]).map((leg: any) => {
      const segs = arr(leg?.segments).length ? arr(leg.segments) : [seg];
      const f = segs[0]; const l = segs[segs.length - 1];
      return { duration: str(leg?.duration ?? journey.duration ?? o.duration) ?? "PT0M",
        originCode: str(f.originCode ?? f.origin ?? f.departureAirportCode) ?? q.origin, originCity: str(f.originCity),
        destinationCode: str(l.destinationCode ?? l.destination ?? l.arrivalAirportCode) ?? q.destination, destinationCity: str(l.destinationCity),
        segments: segs.map((sg: any) => ({ segmentId: str(sg.segmentId ?? sg.id) ?? offerId,
          carrierCode: str(sg.carrierCode ?? sg.airlineCode ?? sg.marketingCarrierCode) ?? carrier,
          carrierName: str(sg.carrierName ?? sg.airline ?? sg.marketingCarrierName) ?? carrier,
          flightNumber: str(sg.flightNumber) ?? carrier, aircraftType: str(sg.aircraftType),
          departureTime: str(sg.departureTime ?? sg.departure ?? sg.departingAt) ?? dep,
          arrivalTime: str(sg.arrivalTime ?? sg.arrival ?? sg.arrivingAt) ?? arv,
          duration: str(sg.duration) ?? "PT0M",
          originCode: str(sg.originCode ?? sg.origin ?? sg.departureAirportCode) ?? q.origin,
          originName: str(sg.originName) ?? q.origin, originCity: str(sg.originCity), originTerminal: str(sg.originTerminal),
          destinationCode: str(sg.destinationCode ?? sg.destination ?? sg.arrivalAirportCode) ?? q.destination,
          destinationName: str(sg.destinationName) ?? q.destination, destinationCity: str(sg.destinationCity),
          destinationTerminal: str(sg.destinationTerminal) })) };
    });
    out.push({
      id: `offer:${offerId}`, checkoutMode: "direct", offerRef: offerId,
      airline: str(seg.carrierName ?? seg.airline ?? seg.marketingCarrierName ?? o.airline) ?? carrier ?? "Companhia aérea",
      flightNumber: str(seg.flightNumber ?? o.flightNumber) ?? carrier,
      departureTime: dep, arrivalTime: arv,
      duration: str(journey.duration ?? o.duration ?? seg.duration) ?? "PT0M",
      price: priced.totalUsd, currency: "USD",
      stops: Math.max(0, (slices[0]?.segments.length ?? 1) - 1),
      expiresAt: str(o.expiresAt ?? o.expiry), logoUrl: null, aircraftType: str(seg.aircraftType),
      originCity: str(seg.originCity), destinationCity: str(seg.destinationCity),
      originCode: slices[0]?.originCode ?? q.origin,
      destinationCode: slices[0]?.destinationCode ?? q.destination,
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
  const d = data?.data ?? data ?? {};
  const piCents = num(d.paymentIntent?.amount ?? d.payment_intent?.amount);
  const amountUsd = piCents != null && piCents > 0
    ? Math.round(piCents) / 100
    : num(d.amount ?? d.totalAmount ?? d.amountDue ?? d.chargeAmount ?? d.total
        ?? d.price?.total ?? d.pricing?.display?.total ?? d.pricing?.total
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
  const d = data?.data ?? data ?? {};
  return { bookingId: str(d.bookingId ?? d.id), reference: str(d.bookingReference ?? d.reference ?? d.confirmationNumber ?? d.hotelConfirmationNumber), status: str(d.status), ticketNumber: str(d.ticketNumber ?? d.ticketNumbers?.[0]) };
}

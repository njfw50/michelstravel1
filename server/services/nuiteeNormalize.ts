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
  for (const o of extractList(data)) {
    const offerId = str(o.offerId ?? o.id ?? o.rateId); if (!offerId) continue;
    const base = num(o.price?.total ?? o.totalPrice ?? o.price ?? o.amount); if (base == null || base <= 0) continue;
    const priced = await nuiteeEmbeddedPrice({ baseFareUsd: base, passengers: q.passengers ?? 1, international: q.international ?? true, eurUsdRate, vertical: "flight" });
    if (!priced) continue;
    const seg = arr(o.segments ?? o.slices?.[0]?.segments)[0] ?? o;
    const dep = str(seg.departureTime ?? seg.departure ?? o.departureTime); const arv = str(seg.arrivalTime ?? seg.arrival ?? o.arrivalTime);
    if (!dep || !arv) continue;
    const carrier = str(seg.carrierCode ?? seg.airlineCode ?? o.carrierCode) ?? "";
    out.push({
      id: `nuitee:${offerId}`, provider: "nuitee", providerOfferId: offerId,
      airline: str(seg.carrierName ?? seg.airline ?? o.airline) ?? carrier ?? "Companhia aérea",
      flightNumber: str(seg.flightNumber ?? o.flightNumber) ?? carrier,
      departureTime: dep, arrivalTime: arv,
      duration: str(o.duration ?? seg.duration) ?? "PT0M",
      price: priced.totalUsd, currency: "USD",
      stops: Math.max(0, arr(o.segments).length - 1 || num(o.stops) || 0),
      expiresAt: str(o.expiresAt), logoUrl: null, aircraftType: str(seg.aircraftType),
      originCity: str(seg.originCity), destinationCity: str(seg.destinationCity),
      originCode: str(seg.originCode ?? seg.origin) ?? q.origin,
      destinationCode: str(seg.destinationCode ?? seg.destination) ?? q.destination,
      cabinClass: str(o.cabinClass ?? seg.cabinClass) ?? "economy",
      slices: [{ duration: str(o.duration) ?? "PT0M", originCode: str(seg.originCode ?? seg.origin) ?? q.origin, originCity: str(seg.originCity), destinationCode: str(seg.destinationCode ?? seg.destination) ?? q.destination, destinationCity: str(seg.destinationCity),
        segments: [{ segmentId: offerId, carrierCode: carrier, carrierName: str(seg.carrierName ?? seg.airline) ?? carrier, flightNumber: str(seg.flightNumber) ?? carrier, aircraftType: str(seg.aircraftType), departureTime: dep, arrivalTime: arv, duration: str(seg.duration) ?? "PT0M", originCode: str(seg.originCode ?? seg.origin) ?? q.origin, originName: str(seg.originName) ?? q.origin, originCity: str(seg.originCity), originTerminal: str(seg.originTerminal), destinationCode: str(seg.destinationCode ?? seg.destination) ?? q.destination, destinationName: str(seg.destinationName) ?? q.destination, destinationCity: str(seg.destinationCity), destinationTerminal: str(seg.destinationTerminal) }] }],
    } as FlightOffer);
  }
  return out;
}

export function normalizeNuiteeHotels(data: any) {
  return extractList(data).map((h: any) => {
    const rates = arr(h.rates ?? h.rooms?.flatMap((r: any) => arr(r.rates)) ?? []);
    const cheapest = rates.map((r: any) => ({ rateId: str(r.offerId ?? r.rateId ?? r.id), total: { amount: String(num(r.price?.total ?? r.totalPrice ?? r.price) ?? ""), currency: str(r.price?.currency ?? r.currency) ?? "USD" }, boardType: str(r.boardType), paymentType: "prepaid", freeCancellation: Boolean(r.freeCancellation ?? r.cancellation?.free) })).filter((r: any) => r.rateId && Number(r.total.amount) > 0).sort((a: any, b: any) => Number(a.total.amount) - Number(b.total.amount))[0] ?? null;
    return { searchResultId: str(h.hotelId ?? h.id) ?? "", accommodationId: str(h.hotelId ?? h.id), name: str(h.name ?? h.hotelName) ?? "Hotel", stars: num(h.stars ?? h.starRating), reviewScore: num(h.reviewScore ?? h.rating), reviewCount: num(h.reviewCount), photo: str(h.photo ?? h.mainPhoto ?? h.images?.[0]), photos: arr(h.photos ?? h.images).filter((x: any) => typeof x === "string"), address: str(h.address), amenities: arr(h.amenities).filter((x: any) => typeof x === "string"), checkInTime: str(h.checkInTime), checkOutTime: str(h.checkOutTime), cheapestRate: cheapest, provider: "nuitee" };
  }).filter((h: any) => h.searchResultId);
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

/** Extrai ids de pagamento do prebook sem nunca logar secretKey. */
export function extractPrebookPayment(data: any) {
  const d = data?.data ?? data ?? {};
  return { prebookId: str(d.prebookId ?? d.id), transactionId: str(d.transactionId), secretKey: str(d.secretKey ?? d.clientSecret), expiresAt: str(d.reservationExpiresAt ?? d.expiresAt) };
}
export function extractBookingRef(data: any) {
  const d = data?.data ?? data ?? {};
  return { bookingId: str(d.bookingId ?? d.id), reference: str(d.bookingReference ?? d.reference ?? d.confirmationNumber ?? d.hotelConfirmationNumber), status: str(d.status), ticketNumber: str(d.ticketNumber ?? d.ticketNumbers?.[0]) };
}

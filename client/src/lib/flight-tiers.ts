/* ────────────────────────────────────────────────────────────────────
   P0-1 (Rodada 9 — VENDAS): funil de cotação em 3 opções — lógica pura.
   Usa SÓ campos que já existem na resposta da API (FlightOffer:
   slices/segments, passengers/baggages, price, duration, conditions).
   O que não existe na resposta aparece como "não informado" no card —
   nunca inventado. Duração segue a convenção do FlightCard ("9h 42m",
   sem o "P1D" espúrio do ISO-8601).
   ──────────────────────────────────────────────────────────────────── */
import type { FlightOffer, FlightSlice } from "@shared/schema";
import type { QuoteTierKey } from "./contact";

export type { QuoteTierKey };

export function parseDurationToMinutes(duration: string): number {
  if (!duration) return 0;
  const hoursMatch = duration.match(/(\d+)H/);
  const minutesMatch = duration.match(/(\d+)M/);
  const hours = hoursMatch ? parseInt(hoursMatch[1], 10) : 0;
  const minutes = minutesMatch ? parseInt(minutesMatch[1], 10) : 0;
  return hours * 60 + minutes;
}

/** "PT9H42M" / "P1DT9H42M" → "9h 42m". Vazio/inválido → null. */
export function formatDurationISO(duration: string | undefined | null): string | null {
  if (!duration) return null;
  const hoursMatch = duration.match(/(\d+)H/);
  const minutesMatch = duration.match(/(\d+)M/);
  if (!hoursMatch && !minutesMatch) return null;
  return `${hoursMatch ? hoursMatch[1] : "0"}h ${minutesMatch ? minutesMatch[1] : "0"}m`;
}

export function sliceStops(slice: FlightSlice | undefined): number {
  if (!slice?.segments) return 0;
  return Math.max(slice.segments.length - 1, 0);
}

export function offerStops(offer: FlightOffer): number {
  if (offer.slices?.[0]) return sliceStops(offer.slices[0]);
  return offer.stops ?? 0;
}

export function offerDurationMinutes(offer: FlightOffer): number {
  return parseDurationToMinutes(offer.slices?.[0]?.duration || offer.duration || "");
}

/** Cidades das conexões da ida, na ordem (só dados da API). */
export function getConnectionCities(offer: FlightOffer): string[] {
  const segments = offer.slices?.[0]?.segments || [];
  return segments
    .slice(0, -1)
    .map((seg) => seg.destinationCity || seg.destinationName || seg.destinationCode || null)
    .filter((c): c is string => !!c);
}

/** Quantidade de bagagem do tipo p/ passageiro (mínimo entre os
    viajantes quando varia). Null = sem dado de bagagem na oferta. */
export function sumBaggageType(offer: FlightOffer, type: string): number | null {
  const passengers = (offer.passengers || []).filter((p) => p.passengerType !== "infant_without_seat");
  const list = passengers.length > 0 ? passengers : offer.passengers || [];
  if (list.length === 0) return null;
  const quantities = list.map((p) =>
    (p.baggages || []).filter((b) => b.type === type).reduce((t, b) => t + (b.quantity || 0), 0),
  );
  if (new Set(quantities).size !== 1) return Math.min(...quantities);
  return quantities[0];
}

export function offerHasCheckedBag(offer: FlightOffer): boolean {
  return (sumBaggageType(offer, "checked") ?? 0) > 0;
}

export function offerIsFlexible(offer: FlightOffer): boolean {
  return !!offer.conditions?.changeBeforeDeparture?.allowed || !!offer.conditions?.refundBeforeDeparture?.allowed;
}

export type TierReason = "cheapest" | "direct" | "fewer_stops" | "checked_bag" | "shorter" | "flexible";

export interface TierPick {
  key: QuoteTierKey;
  offer: FlightOffer;
  reasons: TierReason[];
  /** Diferença de preço vs. a mais barata (0 na Econômica). */
  priceDelta: number;
}

/** Ordena as ofertas em 3 tiers distintos (quando há ofertas p/ isso):
    Econômica = mais barata; Conforto = menos paradas, com mala e
    flexível quando houver; Custo-benefício = melhor valor até ~15%
    acima da mais barata, com menos paradas e/ou mala. */
export function selectTiers(offers: FlightOffer[]): TierPick[] {
  if (!offers || offers.length === 0) return [];
  const sorted = [...offers].sort((a, b) => a.price - b.price);
  const cheapest = sorted[0];
  const rest = sorted.slice(1);
  const picks: TierPick[] = [
    { key: "economica", offer: cheapest, reasons: ["cheapest"], priceDelta: 0 },
  ];
  if (rest.length === 0) return picks;

  const comfortRank = (o: FlightOffer): number[] => [
    offerStops(o),
    offerHasCheckedBag(o) ? 0 : 1,
    offerIsFlexible(o) ? 0 : 1,
    offerDurationMinutes(o),
    o.price,
  ];
  const compareRank = (a: number[], b: number[]) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  };
  const confortoOffer = [...rest].sort((a, b) => compareRank(comfortRank(a), comfortRank(b)))[0];
  const remaining = rest.filter((o) => o.id !== confortoOffer.id);

  if (remaining.length > 0) {
    const improvesOnCheapest = (o: FlightOffer) =>
      offerStops(o) < offerStops(cheapest) ||
      (offerHasCheckedBag(o) && !offerHasCheckedBag(cheapest)) ||
      offerDurationMinutes(o) < offerDurationMinutes(cheapest);
    const within15 = remaining.filter((o) => o.price <= cheapest.price * 1.15 && improvesOnCheapest(o));
    const pool = within15.length > 0 ? within15 : remaining;
    const valueOffer = [...pool].sort(
      (a, b) =>
        offerStops(a) - offerStops(b) ||
        (offerHasCheckedBag(b) ? 1 : 0) - (offerHasCheckedBag(a) ? 1 : 0) ||
        offerDurationMinutes(a) - offerDurationMinutes(b) ||
        a.price - b.price,
    )[0];
    picks.push({
      key: "custo-beneficio",
      offer: valueOffer,
      reasons: [
        ...(offerStops(valueOffer) < offerStops(cheapest) ? ["fewer_stops" as const] : []),
        ...(offerHasCheckedBag(valueOffer) && !offerHasCheckedBag(cheapest) ? ["checked_bag" as const] : []),
        ...(offerDurationMinutes(valueOffer) < offerDurationMinutes(cheapest) ? ["shorter" as const] : []),
      ],
      priceDelta: valueOffer.price - cheapest.price,
    });
  }

  const confortoReasons: TierReason[] = [
    ...(offerStops(confortoOffer) === 0 ? ["direct" as const] : []),
    ...(offerStops(confortoOffer) > 0 && offerStops(confortoOffer) < offerStops(cheapest) ? ["fewer_stops" as const] : []),
    ...(offerHasCheckedBag(confortoOffer) ? ["checked_bag" as const] : []),
    ...(offerIsFlexible(confortoOffer) ? ["flexible" as const] : []),
    ...(offerDurationMinutes(confortoOffer) < offerDurationMinutes(cheapest) ? ["shorter" as const] : []),
  ];
  picks.push({
    key: "conforto",
    offer: confortoOffer,
    reasons: confortoReasons,
    priceDelta: confortoOffer.price - cheapest.price,
  });
  return picks;
}

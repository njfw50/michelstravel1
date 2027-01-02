/* Departamento de Hotéis — busca do front.
   Fonte provisória: fornecedor parceiro package rates verificadas (hotels.json),
   frescor 36h fail-closed igual a pacotes. Quando a API Duffel
   Stays servir, ela substitui esta fonte sem mudar a vitrine. */
import hotelsData from "@/data/hotels.json";
import {
  hotelManifestSubject,
  isPriceManifestValid,
  type PriceManifest,
} from "@shared/priceManifest";

export interface VerifiedHotel {
  id: string; destination: string; destinationCode: string; country: string;
  name: string; stars: number | null; rating: number; reviews: number;
  checkIn: string; checkOut: string; nights: number; guests: number; rooms: number;
  total: number; currency: string; refundable: boolean;
  cancellationNote: { pt: string; en: string; es: string };
  manifest?: PriceManifest | null;
}
export const HOTELS_VERIFIED_AT: string = hotelsData.verifiedAt;
export const VERIFIED_HOTELS: VerifiedHotel[] = hotelsData.hotels as VerifiedHotel[];
/* Gate do manifesto por item (22/dez/2026): total só com manifesto
   válido e fresco (≤36h, hash confere); senão "a reconfirmar". */
export function hotelPriceFresh(h: VerifiedHotel, now = new Date()): boolean {
  return isPriceManifestValid(
    h.manifest,
    { subject: hotelManifestSubject(h), price: h.total, currency: h.currency },
    now,
  );
}
export function hotelsFresh(now = new Date()): boolean {
  return VERIFIED_HOTELS.some((h) => hotelPriceFresh(h, now));
}
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export interface HotelSearch { destination: string; checkIn: string; checkOut: string; guests: number; rooms: number }
export function searchVerifiedHotels(q: HotelSearch): VerifiedHotel[] {
  const d = norm(q.destination);
  return VERIFIED_HOTELS.filter((h) =>
    (!d || norm(h.destination).includes(d) || norm(h.country).includes(d) || norm(h.destinationCode) === d || norm(h.name).includes(d)) &&
    (!q.checkIn || h.checkIn >= q.checkIn) && (!q.checkOut || h.checkOut <= q.checkOut) &&
    q.guests <= h.guests * h.rooms && q.rooms <= h.rooms);
}

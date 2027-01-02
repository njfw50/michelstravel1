import { useQuery } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import type { FlightSearchParams } from "@shared/schema";
import { selectHomogeneousFreshDeals } from "@/lib/packages";

interface DuffelAirline {
  id: string;
  name: string;
  iataCode: string | null;
  logoUrl: string | null;
  logoSymbolUrl: string | null;
  conditionsUrl: string | null;
}

interface DuffelAirport {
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

interface DuffelAircraft {
  id: string;
  name: string;
  iataCode: string | null;
}

export interface PublicFeaturedDeal {
  id: number;
  origin: string;
  origin_city: string;
  destination: string;
  destination_city: string;
  departure_date: string;
  return_date: string;
  price: string;
  price_value: number | null;
  currency: string;
  airline: string;
  cabin_class: string;
  stops: number;
  duration: string;
  duration_days: number | null;
  headline: string;
  description: string;
  imageUrl?: string | null;
  isAutomatic?: boolean;
  booking_url: string;
  created_at: string;
  /* Fase 2 — origem/porquê do preço (fornecedor parceiro). Opcionais. */
  priceSource?: "duffel" | "taap";
  priceWhy?: string;
  /* Manifesto de preço (vigia 21/dez/2026): base provada do valor. */
  fare_basis?: import("@shared/dealManifest").DealFareBasis | null;
}

interface PublicFeaturedDealsResponse {
  deals: PublicFeaturedDeal[];
  count: number;
  site: string;
  generated_at: string;
}

export type FlightSearchQuery = Omit<Partial<FlightSearchParams>, "legs" | "childAges" | "infantAges"> & {
  legs?: string;
  childAges?: string;
  infantAges?: string;
  tripType?: string;
};

export function useFlightSearch(params: FlightSearchQuery) {
  const isEnabled = !!(params.origin && params.destination && params.date);

  return useQuery({
    queryKey: [api.flights.search.path, params],
    queryFn: async () => {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value) searchParams.append(key, String(value));
      });

      const url = `${api.flights.search.path}?${searchParams.toString()}`;

      const MIN_SEARCH_TIME = 3500;
      const startTime = Date.now();

      const res = await fetch(url, { credentials: "include" });

      const payload = await res.json();

      // P0 typed envelope: { status: "ok" | "no_offers" | "invalid_query" | "provider_error", offers, ... }.
      // provider_error / invalid_query arrive as HTTP 502/503/400 WITH a JSON body — parse before checking res.ok.
      // A legacy bare array is still accepted during rollout.
      if (!res.ok || payload?.status === "provider_error" || payload?.status === "invalid_query") {
        const message =
          payload?.message ||
          (res.status === 400 ? "Invalid search parameters" : "Failed to search flights");
        throw new Error(message);
      }

      // Validate with the Zod contract and return its offers — this restores
      // the typed FlightOffer[] the hook returned before P0. A legacy bare
      // array is still accepted: it is validated as an "ok" envelope.
      const data = Array.isArray(payload)
        ? api.flights.search.responses[200].parse({
            status: "ok",
            offers: payload,
            offerRequestId: null,
            liveMode: false,
          }).offers
        : api.flights.search.responses[200].parse(payload).offers;

      const elapsed = Date.now() - startTime;
      if (elapsed < MIN_SEARCH_TIME) {
        await new Promise(resolve => setTimeout(resolve, MIN_SEARCH_TIME - elapsed));
      }

      return data;
    },
    retry: 2, // Container frio (Parte 3-C): tenta de novo sozinho antes de mostrar erro.
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 8000),
    enabled: isEnabled,
  });
}

export function usePopularFlights() {
  return useQuery({
    queryKey: [api.flights.popular.path],
    queryFn: async () => {
      const res = await fetch(api.flights.popular.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch popular flights");
      return api.flights.popular.responses[200].parse(await res.json());
    },
  });
}

export function useAirlines(limit = 50) {
  return useQuery<DuffelAirline[]>({
    queryKey: ['/api/airlines', limit],
    queryFn: async () => {
      const res = await fetch(`/api/airlines?limit=${limit}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch airlines");
      return res.json();
    },
    staleTime: 1000 * 60 * 60,
  });
}

export function useFeaturedAirports() {
  return useQuery<DuffelAirport[]>({
    queryKey: ['/api/airports', 'featured'],
    queryFn: async () => {
      const res = await fetch('/api/airports?featured=true', { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch airports");
      return res.json();
    },
    staleTime: 1000 * 60 * 60,
  });
}

export function useFeaturedDeals(language?: string | null) {
  return useQuery<PublicFeaturedDeal[]>({
    queryKey: ["/api/public/flight-deals", language],
    queryFn: async () => {
      const url = language ? `/api/public/flight-deals?language=${language}` : "/api/public/flight-deals";
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch featured deals");
      const data = (await res.json()) as PublicFeaturedDealsResponse;
      // Vitrine fail-closed: um tipo de viagem só (nunca só-ida
      // misturado com ida-e-volta) e preço só com verificação
      // fresca. Sem deal válido, a home usa os pacotes.
      return selectHomogeneousFreshDeals(data.deals || []);
    },
    staleTime: 1000 * 60 * 10,
  });
}

export function useAircraft() {
  return useQuery<DuffelAircraft[]>({
    queryKey: ['/api/aircraft'],
    queryFn: async () => {
      const res = await fetch('/api/aircraft?limit=50', { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch aircraft");
      return res.json();
    },
    staleTime: 1000 * 60 * 60,
  });
}

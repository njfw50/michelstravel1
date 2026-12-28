import { useQuery } from "@tanstack/react-query";
import { api, buildUrl, flightOfferSchema } from "@shared/routes";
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
  /* Fase 2 — origem/porquê do preço (Duffel/TAAP). Opcionais. */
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

export type FlightSearchQuery = Omit<Partial<FlightSearchParams>, "legs"> & {
  legs?: string;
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

      // Deploy/container frio pode devolver HTML (503) em vez de JSON:
      // nunca deixar o SyntaxError cru virar a tela do cliente.
      const payload = await res.json().catch(() => null);

      // P0 typed envelope: { status: "ok" | "no_offers" | "invalid_query" | "provider_error", offers, ... }.
      // provider_error / invalid_query arrive as HTTP 502/503/400 WITH a JSON body — parse before checking res.ok.
      // A legacy bare array is still accepted during rollout.
      if (!payload || !res.ok || payload?.status === "provider_error" || payload?.status === "invalid_query") {
        const message =
          (typeof payload?.message === "string" && payload.message) || "provider_error";
        throw new Error(message);
      }

      // Validação oferta a oferta (28/dez/2026): uma oferta malformada de
      // um fornecedor não derruba a busca inteira — ela é descartada e as
      // válidas aparecem. Se nenhuma sobrar, a tela mostra o estado vazio
      // honesto. Envelope sem lista de ofertas = erro honesto, sem tela crua.
      const rawOffers = Array.isArray(payload) ? payload : payload.offers;
      if (!Array.isArray(rawOffers)) {
        throw new Error("provider_error");
      }
      const data = rawOffers.flatMap((offer) => {
        const parsed = flightOfferSchema.safeParse(offer);
        return parsed.success ? [parsed.data] : [];
      });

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

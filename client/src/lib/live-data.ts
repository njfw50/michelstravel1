/* ────────────────────────────────────────────────────────────────────
   live-data — FONTE ÚNICA de câmbio e clima (Rodada 9, higiene).
   A home mostrava "1 USD = 5.04 BRL" e "GRU 24°C" fixos enquanto o
   Toolbox mostrava "1 USD = 5.4984 BRL (Frankfurter, 2026-11-27)" e
   "GRU 19°C" — dois números diferentes para o mesmo fato. Agora
   Home e Toolbox leem daqui, com a MESMA queryKey do react-query
   (uma busca por sessão, cache de 1h p/ câmbio e 30min p/ clima) e
   o MESMO proxy do backend (/api/external/*, Frankfurter p/ câmbio
   e wttr.in p/ clima). Nada aqui inventa número: sem dado ao vivo,
   o chamador mostra "taxa a confirmar" / "clima a confirmar" —
   nunca um valor vencido como se fosse atual.
   ──────────────────────────────────────────────────────────────────── */
import { useQuery } from "@tanstack/react-query";

export interface CurrencyData {
  amount: number;
  base: string;
  date: string;
  rates: Record<string, number>;
}

export interface WeatherData {
  temp: string;
  condition: string;
  humidity: string;
  feelsLike: string;
  city?: string;
}

/** Taxa USD→BRL (Frankfurter, via proxy do backend). Cache 1h. */
export function useUsdBrlRate() {
  return useQuery<CurrencyData>({
    queryKey: ["/api/external/currency"],
    staleTime: 1000 * 60 * 60, // 1 hora
  });
}

/** Clima atual de uma cidade (wttr.in, via proxy do backend). Cache 30min. */
export function useCityWeather(city: string) {
  return useQuery<WeatherData>({
    queryKey: [`/api/external/weather/${city}`],
    staleTime: 1000 * 60 * 30, // 30 min
  });
}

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

/** Condição do clima vem em inglês da fonte; cliente PT/ES nunca lê
 * inglês cru (vigia 18/dez 16h: home mostrava "Light rain shower").
 * Condição desconhecida some (fail-closed), não vaza em inglês. */
const WEATHER_CONDITIONS: Record<string, { pt: string; es: string }> = {
  Sunny: { pt: "Ensolarado", es: "Soleado" },
  Clear: { pt: "Céu limpo", es: "Despejado" },
  "Partly cloudy": { pt: "Parcialmente nublado", es: "Parcialmente nublado" },
  Cloudy: { pt: "Nublado", es: "Nublado" },
  Overcast: { pt: "Encoberto", es: "Cubierto" },
  Mist: { pt: "Névoa", es: "Niebla" },
  Fog: { pt: "Nevoeiro", es: "Niebla" },
  "Patchy rain nearby": { pt: "Chuva fraca próxima", es: "Lluvia débil cercana" },
  "Patchy rain possible": { pt: "Possível chuva fraca", es: "Posible lluvia débil" },
  "Light rain": { pt: "Chuva fraca", es: "Lluvia débil" },
  "Light rain shower": { pt: "Pancada fraca", es: "Chubasco débil" },
  "Moderate rain": { pt: "Chuva moderada", es: "Lluvia moderada" },
  "Heavy rain": { pt: "Chuva forte", es: "Lluvia fuerte" },
  "Thundery outbreaks possible": { pt: "Possíveis trovoadas", es: "Posibles tormentas" },
  "Patchy light snow": { pt: "Neve fraca esparsa", es: "Nieve débil dispersa" },
  "Light snow": { pt: "Neve fraca", es: "Nieve débil" },
  "Moderate snow": { pt: "Neve moderada", es: "Nieve moderada" },
  "Heavy snow": { pt: "Neve forte", es: "Nieve fuerte" },
  "Patchy light drizzle": { pt: "Garoa fraca esparsa", es: "Llovizna débil dispersa" },
  "Light drizzle": { pt: "Garoa fraca", es: "Llovizna débil" },
  "Freezing fog": { pt: "Nevoeiro congelante", es: "Niebla helada" },
  Blizzard: { pt: "Nevasca", es: "Ventisca" },
  Thunderstorm: { pt: "Tempestade", es: "Tormenta" },
};
export function weatherConditionLabel(condition: string | undefined, language: string): string {
  if (!condition) return "";
  if (language === "en") return condition;
  const hit = WEATHER_CONDITIONS[condition.trim()];
  return hit ? hit[language === "es" ? "es" : "pt"] : "";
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

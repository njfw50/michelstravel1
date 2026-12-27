/* ────────────────────────────────────────────────────────────────────
   trip-scope — Fase 2 (patch 05). Classifica o voo p/ o balão de erro
   do formulário: internacional → passaporte; doméstico EUA → licença;
   Brasil → identidade/CPF. Fail-closed: sem certeza, "international"
   (o passaporte é aceito em todos os casos — nunca sugere documento
   errado). Listas de IATA: só os códigos usados pela agência; ampliar
   com aprovação, nunca adivinhar país por código desconhecido.
   ──────────────────────────────────────────────────────────────────── */
import type { TripScope } from "@/components/fase2/FormErrorBalloon";

const BR_AIRPORTS = new Set([
  "GRU", "CGH", "VCP", "GIG", "SDU", "BSB", "CNF", "SSA", "REC", "FOR",
  "POA", "CWB", "FLN", "VIX", "MAO", "BEL", "SLZ", "NAT", "MCP", "AJU",
  "CGB", "GYN", "THE", "PMW", "RAO", "UDI", "BPS", "IOS", "JOI", "NVT",
]);

const US_AIRPORTS = new Set([
  "EWR", "JFK", "LGA", "MCO", "MIA", "FLL", "TPA", "ATL", "BOS", "ORD",
  "MDW", "DFW", "DAL", "IAH", "LAX", "SFO", "SAN", "LAS", "PHX", "DEN",
  "SEA", "PDX", "MSP", "DTW", "CLT", "PHL", "BWI", "DCA", "IAD", "SLC",
  "AUS", "BNA", "MSY", "HNL", "ANC", "ABQ", "TUS", "SMF", "SJC", "OAK",
]);

export function getTripScope(origin?: string | null, destination?: string | null): TripScope {
  const o = (origin || "").trim().toUpperCase();
  const d = (destination || "").trim().toUpperCase();
  if (!o || !d) return "international";
  if (BR_AIRPORTS.has(o) && BR_AIRPORTS.has(d)) return "domestic-br";
  if (US_AIRPORTS.has(o) && US_AIRPORTS.has(d)) return "domestic-us";
  return "international";
}

/* Residência do comprador — fonte única cliente/servidor (lote
 * "conserta tudo", 27/dez/2026). País primeiro; estado só existe
 * para residência nos EUA e só vale se for estado real (50 + DC +
 * territórios com código postal dos EUA). "XX" nunca é estado. */

export const US_STATE_CODES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA",
  "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA",
  "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY",
  "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX",
  "UT", "VT", "VA", "WA", "WV", "WI", "WY",
  // Territórios dos EUA (endereço postal americano).
  "AS", "GU", "MP", "PR", "VI",
] as const;

const US_STATE_NAME_TO_CODE: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR",
  california: "CA", colorado: "CO", connecticut: "CT", delaware: "DE",
  "district of columbia": "DC", florida: "FL", georgia: "GA",
  hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
  kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME",
  maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE",
  nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
  "new mexico": "NM", "new york": "NY", "north carolina": "NC",
  "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC",
  "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT",
  vermont: "VT", virginia: "VA", washington: "WA",
  "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
  "american samoa": "AS", guam: "GU", "northern mariana islands": "MP",
  "puerto rico": "PR", "u.s. virgin islands": "VI",
  "us virgin islands": "VI", "virgin islands": "VI",
};

export function isUsStateCode(value: unknown): boolean {
  return typeof value === "string"
    && (US_STATE_CODES as readonly string[]).includes(value.trim().toUpperCase());
}

/** Código do estado (2 letras) a partir de código ou nome completo;
 *  null quando não é estado real dos EUA (ex.: "XX", "SP"). */
export function normalizeUsState(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();
  if ((US_STATE_CODES as readonly string[]).includes(upper)) return upper;
  return US_STATE_NAME_TO_CODE[raw.toLowerCase()] ?? null;
}

const COUNTRY_NAME_TO_CODE: Record<string, string> = {
  us: "US", usa: "US", "united states": "US",
  "united states of america": "US", "estados unidos": "US", eua: "US",
  "ee. uu.": "US", "eeuu": "US", america: "US",
  brasil: "BR", brazil: "BR", portugal: "PT", espana: "ES",
  "españa": "ES", spain: "ES", mexico: "MX", "méxico": "MX",
  canada: "CA", "canadá": "CA", argentina: "AR", colombia: "CO",
  chile: "CL", peru: "PE", "perú": "PE", uruguay: "UY",
  paraguay: "PY", bolivia: "BO", ecuador: "EC", venezuela: "VE",
  "costa rica": "CR", panama: "PA", "panamá": "PA",
  "dominican republic": "DO", "república dominicana": "DO",
  guatemala: "GT", honduras: "HN", france: "FR", germany: "DE",
  italy: "IT", "united kingdom": "GB", japan: "JP", australia: "AU",
  india: "IN", china: "CN", "south africa": "ZA", uae: "AE",
};

/** Código ISO-2 do país a partir de código ou nome conhecido;
 *  null quando ausente/não reconhecido (nunca presumido). */
export function normalizeCountryCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  const named = COUNTRY_NAME_TO_CODE[raw.toLowerCase()];
  if (named) return named;
  if (/^[A-Za-z]{2}$/.test(raw)) return raw.toUpperCase();
  return null;
}

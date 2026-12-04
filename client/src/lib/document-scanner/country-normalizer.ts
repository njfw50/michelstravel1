const ALPHA3_TO_ALPHA2: Record<string, string> = {
  ARG: "AR",
  AUS: "AU",
  AUT: "AT",
  BEL: "BE",
  BOL: "BO",
  BRA: "BR",
  CAN: "CA",
  CHE: "CH",
  CHL: "CL",
  CHN: "CN",
  COL: "CO",
  CRI: "CR",
  CUB: "CU",
  DEU: "DE",
  D: "DE",
  DOM: "DO",
  ECU: "EC",
  ESP: "ES",
  FRA: "FR",
  GBR: "GB",
  GTM: "GT",
  HND: "HN",
  IND: "IN",
  IRL: "IE",
  ISR: "IL",
  ITA: "IT",
  JPN: "JP",
  KOR: "KR",
  MEX: "MX",
  NIC: "NI",
  NLD: "NL",
  NOR: "NO",
  NZL: "NZ",
  PAN: "PA",
  PER: "PE",
  PHL: "PH",
  POL: "PL",
  PRT: "PT",
  PRY: "PY",
  SLV: "SV",
  SWE: "SE",
  URY: "UY",
  USA: "US",
  VEN: "VE",
  ZAF: "ZA",
};

const ALPHA2_TO_ALPHA3: Record<string, string> = Object.entries(ALPHA3_TO_ALPHA2).reduce(
  (acc, [a3, a2]) => {
    if (a3.length === 3 && !acc[a2]) {
      acc[a2] = a3;
    }
    return acc;
  },
  {} as Record<string, string>,
);

/**
 * Normalizes any ISO-3166-1 alpha-2 or alpha-3 (or ICAO MRZ 'D<<') code
 * into uppercase ISO-3166-1 alpha-2 so it binds directly to Booking.tsx COUNTRIES.
 */
export function normalizeCountryToAlpha2(raw: string | undefined | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/</g, "").trim().toUpperCase();
  if (!cleaned) return undefined;

  if (cleaned.length === 2 && /^[A-Z]{2}$/.test(cleaned)) {
    return cleaned;
  }

  if (ALPHA3_TO_ALPHA2[cleaned]) {
    return ALPHA3_TO_ALPHA2[cleaned];
  }

  return undefined;
}

/**
 * Converts alpha-2 to alpha-3 only when explicitly required at external boundaries.
 */
export function normalizeCountryToAlpha3(raw: string | undefined | null): string | undefined {
  const alpha2 = normalizeCountryToAlpha2(raw);
  if (!alpha2) return undefined;
  return ALPHA2_TO_ALPHA3[alpha2];
}

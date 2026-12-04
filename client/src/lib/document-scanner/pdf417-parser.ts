import { normalizeCountryToAlpha2 } from "./country-normalizer";
import type { ScannedGender, ScannedPassengerFields } from "./types";

function parseAamvaDate(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== 8) return undefined;

  const firstFour = parseInt(digits.slice(0, 4), 10);
  if (firstFour >= 1900 && firstFour <= 2100) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  }
  return `${digits.slice(4, 8)}-${digits.slice(0, 2)}-${digits.slice(2, 4)}`;
}

function parseAamvaGender(raw: string | undefined): ScannedGender | undefined {
  if (!raw) return undefined;
  const val = raw.trim().toUpperCase();
  if (val === "1" || val === "M") return "m";
  if (val === "2" || val === "F") return "f";
  return undefined;
}

/**
 * Parses AAMVA PDF417 payload from US/Canadian Driver's Licenses.
 * Never attempts QRCode fallback for MRZ.
 */
export function parseAamvaPdf417(rawText: string): ScannedPassengerFields | null {
  if (!rawText || !rawText.includes("ANSI ")) return null;

  const extractTag = (tag: string): string | undefined => {
    const match = rawText.match(new RegExp(`(?:^|\\r|\\n)${tag}([^\\r\\n]+)`));
    return match?.[1]?.trim();
  };

  const familyName = extractTag("DCS") || extractTag("DAB");
  const givenFirst = extractTag("DAC") || extractTag("DCT") || "";
  const givenMiddle = extractTag("DAD") || "";
  const givenName = `${givenFirst} ${givenMiddle}`.trim();
  const documentNumber = extractTag("DAQ");
  const bornOn = parseAamvaDate(extractTag("DBB"));
  const documentExpiryDate = parseAamvaDate(extractTag("DBA"));
  const gender = parseAamvaGender(extractTag("DBC"));
  const issuingCountry = normalizeCountryToAlpha2(extractTag("DCG") || "USA");

  if (!familyName && !givenName && !documentNumber) {
    return null;
  }

  return {
    documentType: "drivers_license",
    givenName: givenName || undefined,
    familyName: familyName || undefined,
    bornOn,
    gender,
    documentNumber: documentNumber || undefined,
    documentExpiryDate,
    documentIssuingCountry: issuingCountry,
    nationality: issuingCountry,
    sourceMethod: "camera_pdf417",
  };
}

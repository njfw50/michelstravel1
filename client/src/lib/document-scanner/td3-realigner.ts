import type { ScannedGender, Td3ValidationResult } from "./types";

const ICAO_WEIGHTS = [7, 3, 1];

const DIGIT_CONFUSION_MAP: Record<string, string> = {
  O: "0",
  Q: "0",
  D: "0",
  I: "1",
  L: "1",
  Z: "2",
  S: "5",
  G: "6",
  B: "8",
};

const ALPHA_CONFUSION_MAP: Record<string, string> = {
  "0": "O",
  "1": "I",
  "2": "Z",
  "5": "S",
  "6": "G",
  "8": "B",
};

function charValue(ch: string): number {
  if (ch >= "0" && ch <= "9") return ch.charCodeAt(0) - 48;
  if (ch >= "A" && ch <= "Z") return ch.charCodeAt(0) - 55;
  if (ch === "<") return 0;
  return 0;
}

export function computeIcaoCheckDigit(field: string): string {
  let sum = 0;
  for (let i = 0; i < field.length; i++) {
    sum += charValue(field[i]) * ICAO_WEIGHTS[i % 3];
  }
  return String(sum % 10);
}

function coerceNumericField(segment: string): string {
  return segment
    .split("")
    .map((ch) => (ch === "<" ? "<" : DIGIT_CONFUSION_MAP[ch] ?? ch))
    .join("");
}

function coerceAlphaField(segment: string): string {
  return segment
    .split("")
    .map((ch) => (ch === "<" ? "<" : ALPHA_CONFUSION_MAP[ch] ?? ch))
    .join("");
}

function normalizeMrzRawLine(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[«»‹›]/g, "<")
    .replace(/[^A-Z0-9<]/g, "<");
}

function padOrTrim44(line: string): string {
  if (line.length === 44) return line;
  if (line.length > 44) return line.slice(0, 44);
  return line.padEnd(44, "<");
}

function formatMrzDate(yymmdd: string, isExpiry: boolean): string | undefined {
  if (!/^\d{6}$/.test(yymmdd)) return undefined;
  const yy = parseInt(yymmdd.slice(0, 2), 10);
  const mm = parseInt(yymmdd.slice(2, 4), 10);
  const dd = parseInt(yymmdd.slice(4, 6), 10);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return undefined;

  const currentTwoDigitYear = new Date().getFullYear() % 100;
  const fullYear = isExpiry
    ? 2000 + yy
    : yy > currentTwoDigitYear
      ? 1900 + yy
      : 2000 + yy;

  return `${fullYear}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

function parseGenderLowercase(raw: string): ScannedGender | undefined {
  const ch = raw.toUpperCase();
  if (ch === "M") return "m";
  if (ch === "F") return "f";
  return undefined;
}

/**
 * Structurally realigns and repairs OCR candidate lines into a 2x44 TD3 MRZ
 * and verifies ICAO 9303 check digits before extracting passport fields.
 */
export function realignAndValidateTd3(ocrLines: string[]): Td3ValidationResult | null {
  const cleanedLines = ocrLines
    .map(normalizeMrzRawLine)
    .filter((l) => l.length >= 30);

  if (cleanedLines.length < 2) return null;

  for (let i = 0; i < cleanedLines.length - 1; i++) {
    const rawL1 = padOrTrim44(cleanedLines[i]);
    const rawL2 = padOrTrim44(cleanedLines[i + 1]);

    const docCode = coerceAlphaField(rawL1.slice(0, 2));
    if (!docCode.startsWith("P")) continue;

    const issuingCountryAlpha3 = coerceAlphaField(rawL1.slice(2, 5));
    const namesRaw = coerceAlphaField(rawL1.slice(5, 44));
    const alignedLine1 = `${docCode}${issuingCountryAlpha3}${namesRaw}`;

    let docNumField = rawL2.slice(0, 9);
    const docCheck = coerceNumericField(rawL2.slice(9, 10));
    const nationalityAlpha3 = coerceAlphaField(rawL2.slice(10, 13));
    const dobField = coerceNumericField(rawL2.slice(13, 19));
    const dobCheck = coerceNumericField(rawL2.slice(19, 20));
    const sexChar = rawL2.slice(20, 21).toUpperCase();
    const expField = coerceNumericField(rawL2.slice(21, 27));
    const expCheck = coerceNumericField(rawL2.slice(27, 28));
    const optionalField = rawL2.slice(28, 42);
    const optionalCheck = coerceNumericField(rawL2.slice(42, 43));
    const compositeCheck = coerceNumericField(rawL2.slice(43, 44));

    let repaired = alignedLine1 !== rawL1;

    if (computeIcaoCheckDigit(docNumField) !== docCheck) {
      const coercedDocNum = coerceNumericField(docNumField);
      if (computeIcaoCheckDigit(coercedDocNum) === docCheck) {
        docNumField = coercedDocNum;
        repaired = true;
      }
    }

    const docValid = computeIcaoCheckDigit(docNumField) === docCheck;
    const dobValid = computeIcaoCheckDigit(dobField) === dobCheck;
    const expValid = computeIcaoCheckDigit(expField) === expCheck;

    const compositeInput = `${docNumField}${docCheck}${dobField}${dobCheck}${expField}${expCheck}${optionalField}${optionalCheck}`;
    const compositeValid = computeIcaoCheckDigit(compositeInput) === compositeCheck;

    if (!docValid || !dobValid || !expValid || !compositeValid) {
      continue;
    }

    const bornOn = formatMrzDate(dobField, false);
    const documentExpiryDate = formatMrzDate(expField, true);
    if (!bornOn || !documentExpiryDate) continue;

    const [rawSurname = "", rawGiven = ""] = namesRaw.split("<<");
    const familyName = rawSurname.replace(/<+/g, " ").trim();
    const givenName = rawGiven.replace(/<+/g, " ").trim();
    const documentNumber = docNumField.replace(/<+/g, "").trim();

    if (!familyName || !givenName || !documentNumber) continue;

    const alignedLine2 = `${docNumField}${docCheck}${nationalityAlpha3}${dobField}${dobCheck}${sexChar}${expField}${expCheck}${optionalField}${optionalCheck}${compositeCheck}`;
    if (alignedLine2 !== rawL2) repaired = true;

    return {
      valid: true,
      line1: alignedLine1,
      line2: alignedLine2,
      repaired,
      documentCode: docCode,
      issuingCountryAlpha3,
      familyName,
      givenName,
      documentNumber,
      nationalityAlpha3,
      bornOn,
      gender: parseGenderLowercase(sexChar),
      documentExpiryDate,
    };
  }

  return null;
}

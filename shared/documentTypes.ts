/* Pacote de tipos de documento por país emissor (defeito do presidente
 * 18/dez/2026: mudou o país emissor no checkout e as opções de documento
 * continuaram as brasileiras — RG/CPF com emissor United States).
 *
 * Os valores gravados continuam os 5 de sempre (compatível com schema,
 * servidor e Duffel); o que acompanha o emissor é o PACOTE oferecido e o
 * RÓTULO de cada documento (nome próprio do documento daquele país —
 * é o nome que está na mão do cliente, igual em PT/EN/ES). Passaporte,
 * documento de viagem e outro usam os rótulos i18n existentes.
 *
 * País sem pacote próprio (ou emissor ainda não escolhido): pacote
 * genérico completo, rótulos genéricos — nunca RG/CPF fora do Brasil.
 * País sem documento nacional de identidade (GB, AU): national_id não
 * é oferecido; trocar o emissor para um deles reseta o tipo p/ passaporte
 * sem apagar número/validade já digitados. */

export type BookingDocumentType =
  | "passport"
  | "national_id"
  | "drivers_license"
  | "travel_document"
  | "other";

export const BOOKING_DOCUMENT_TYPES: BookingDocumentType[] = [
  "passport",
  "national_id",
  "drivers_license",
  "travel_document",
  "other",
];

export interface DocumentTypeOption {
  value: BookingDocumentType;
  /** Chave i18n do rótulo genérico (booking.doc_*). */
  labelKey: string;
  /** Nome próprio do documento no país emissor; vence o labelKey. */
  labelOverride?: string;
}

const GENERIC_LABEL_KEYS: Record<BookingDocumentType, string> = {
  passport: "booking.doc_passport",
  national_id: "booking.doc_national_id_generic",
  drivers_license: "booking.doc_drivers_license",
  travel_document: "booking.doc_travel_doc",
  other: "booking.doc_other",
};

/* Só national_id/drivers_license variam por país; ausência da chave =
 * documento não oferecido naquele país. passport/travel_document/other
 * existem em todo pacote. */
const COUNTRY_DOCUMENT_LABELS: Record<
  string,
  Partial<Record<"national_id" | "drivers_license", string | null>>
> = {
  BR: {
    national_id: "RG / CIN — Carteira de Identidade (CPF)",
    drivers_license: "CNH — Carteira Nacional de Habilitação",
  },
  US: {
    national_id: "State ID / REAL ID",
    drivers_license: "Driver License (REAL ID)",
  },
  PT: {
    national_id: "Cartão de Cidadão",
    drivers_license: "Carta de Condução",
  },
  ES: {
    national_id: "DNI — Documento Nacional de Identidad",
    drivers_license: "Permiso de Conducir",
  },
  MX: {
    national_id: "INE — Credencial para Votar",
    drivers_license: "Licencia de Conducir",
  },
  CO: {
    national_id: "Cédula de Ciudadanía",
    drivers_license: "Licencia de Conducción",
  },
  AR: { national_id: "DNI — Documento Nacional de Identidad", drivers_license: "Licencia Nacional de Conducir" },
  CL: { national_id: "Cédula de Identidad", drivers_license: "Licencia de Conducir" },
  PE: { national_id: "DNI — Documento Nacional de Identidad", drivers_license: "Licencia de Conducir" },
  UY: { national_id: "Cédula de Identidad", drivers_license: "Libreta de Conducir" },
  PY: { national_id: "Cédula de Identidad Civil", drivers_license: "Licencia de Conducir" },
  BO: { national_id: "Cédula de Identidad", drivers_license: "Licencia de Conducir" },
  EC: { national_id: "Cédula de Identidad", drivers_license: "Licencia de Conducir" },
  VE: { national_id: "Cédula de Identidad", drivers_license: "Licencia de Conducir" },
  DO: {
    national_id: "Cédula de Identidad y Electoral",
    drivers_license: "Licencia de Conducir",
  },
  GT: { national_id: "DPI — Documento Personal de Identificación", drivers_license: "Licencia de Conducir" },
  HN: { national_id: "DNI — Documento Nacional de Identificación", drivers_license: "Licencia de Conducir" },
  CR: { national_id: "Cédula de Identidad", drivers_license: "Licencia de Conducir" },
  PA: { national_id: "Cédula de Identidad Personal", drivers_license: "Licencia de Conducir" },
  CA: {
    national_id: "Provincial / Territorial ID Card",
    drivers_license: "Driver's Licence",
  },
  /* Reino Unido e Austrália não têm documento nacional de identidade:
   * national_id fora do pacote (trocar o emissor reseta p/ passaporte). */
  GB: { national_id: null, drivers_license: "Driving Licence" },
  AU: { national_id: null, drivers_license: "Driver Licence" },
  FR: { national_id: "Carte Nationale d'Identité", drivers_license: "Permis de Conduire" },
  DE: { national_id: "Personalausweis", drivers_license: "Führerschein" },
  IT: { national_id: "Carta d'Identità", drivers_license: "Patente di Guida" },
  JP: { national_id: "My Number Card", drivers_license: "Driver's License" },
  IN: { national_id: "Aadhaar / Voter ID", drivers_license: "Driving Licence" },
  CN: { national_id: "Resident Identity Card", drivers_license: "Driver's License" },
  ZA: { national_id: "Smart ID Card", drivers_license: "Driver's Licence" },
  AE: { national_id: "Emirates ID", drivers_license: "Driving Licence" },
};

/* Scanner/MRZ e prefill podem trazer alpha-3; normaliza p/ alpha-2. */
const ALPHA3_TO_ALPHA2: Record<string, string> = {
  BRA: "BR", USA: "US", PRT: "PT", ESP: "ES", MEX: "MX", COL: "CO",
  ARG: "AR", CHL: "CL", PER: "PE", URY: "UY", PRY: "PY", BOL: "BO",
  ECU: "EC", VEN: "VE", DOM: "DO", GTM: "GT", HND: "HN", CRI: "CR",
  PAN: "PA", CAN: "CA", GBR: "GB", AUS: "AU", FRA: "FR", DEU: "DE",
  ITA: "IT", JPN: "JP", IND: "IN", CHN: "CN", ZAF: "ZA", ARE: "AE",
};

export function normalizeIssuingCountry(
  raw: string | null | undefined,
): string {
  const code = String(raw || "").trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(code)) return code;
  return ALPHA3_TO_ALPHA2[code] || "";
}

export function getDocumentTypeOptions(
  issuingCountry: string | null | undefined,
): DocumentTypeOption[] {
  const country = normalizeIssuingCountry(issuingCountry);
  const labels = country ? COUNTRY_DOCUMENT_LABELS[country] : undefined;
  return BOOKING_DOCUMENT_TYPES.flatMap((value): DocumentTypeOption[] => {
    if (value === "national_id" || value === "drivers_license") {
      const override = labels?.[value];
      if (override === null) return [];
      return [
        {
          value,
          labelKey: GENERIC_LABEL_KEYS[value],
          ...(override ? { labelOverride: override } : {}),
        },
      ];
    }
    return [{ value, labelKey: GENERIC_LABEL_KEYS[value] }];
  });
}

export function isDocumentTypeValidForCountry(
  documentType: string | null | undefined,
  issuingCountry: string | null | undefined,
): boolean {
  if (!documentType) return false;
  return getDocumentTypeOptions(issuingCountry).some(
    (option) => option.value === documentType,
  );
}

/* Troca de emissor: mantém o tipo se ele existe no novo pacote; se não
 * existe, volta p/ passaporte (presente em todo pacote). Número e
 * validade digitados não são apagados — quem chama só troca o tipo. */
export function resolveDocumentTypeForCountry(
  currentType: string | null | undefined,
  issuingCountry: string | null | undefined,
): BookingDocumentType {
  return isDocumentTypeValidForCountry(currentType, issuingCountry)
    ? (currentType as BookingDocumentType)
    : "passport";
}

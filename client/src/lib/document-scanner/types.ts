export type ScannedDocumentType =
  | "passport"
  | "national_id"
  | "drivers_license"
  | "travel_document"
  | "other";

export type ScannedGender = "m" | "f";

export interface ScannedPassengerFields {
  documentType: ScannedDocumentType;
  givenName?: string;
  familyName?: string;
  bornOn?: string; // YYYY-MM-DD
  gender?: ScannedGender; // strictly lowercase 'm' | 'f'
  documentNumber?: string;
  documentExpiryDate?: string; // YYYY-MM-DD
  documentIssuingCountry?: string; // ISO-3166-1 alpha-2 (matches COUNTRIES)
  nationality?: string; // ISO-3166-1 alpha-2 (matches COUNTRIES)
  rawMrzValidated?: boolean;
  sourceMethod: "camera_mrz" | "file_mrz" | "camera_pdf417" | "file_pdf417" | "manual_mrz_paste";
}

export interface Td3ValidationResult {
  valid: boolean;
  line1: string;
  line2: string;
  repaired: boolean;
  documentCode: string;
  issuingCountryAlpha3: string;
  familyName: string;
  givenName: string;
  documentNumber: string;
  nationalityAlpha3: string;
  bornOn: string;
  gender?: ScannedGender;
  documentExpiryDate: string;
}

export interface OcrWorkerRequest {
  id: string;
  type: "RECOGNIZE_MRZ";
  imageData: ImageData;
}

export interface OcrWorkerResponse {
  id: string;
  ok: boolean;
  lines: string[];
  error?: string;
}

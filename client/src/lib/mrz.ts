// REMOVED: MRZ Parser is deprecated. The result type stays so document
// scan merging keeps a typed contract; parsing itself remains disabled.
export interface MRZResult {
  givenNames: string;
  surname: string;
  dateOfBirth: string;
  gender: "m" | "f" | "";
  documentNumber: string;
  expiryDate: string;
  nationality: string;
  issuingCountry: string;
  documentType: string;
  confidence: number;
  warnings: string[];
}

export const parseMRZ = (): MRZResult | null => null;

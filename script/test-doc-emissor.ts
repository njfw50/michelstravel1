/** Pacote de documentos por país emissor (defeito do presidente
 * 18/dez/2026: mudou o emissor p/ United States e as opções continuaram
 * Passaporte / Cédula de Identidade-RG-CPF / Carteira de Motorista...).
 * Rodar: npx tsx script/test-doc-emissor.ts */
import {
  getDocumentTypeOptions,
  isDocumentTypeValidForCountry,
  normalizeIssuingCountry,
  resolveDocumentTypeForCountry,
} from "../shared/documentTypes";
import { createBookingSchema } from "../client/src/lib/booking-schema";

let passed = 0, failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}`, detail !== undefined ? JSON.stringify(detail) : ""); }
}
const labels = (country: string) =>
  getDocumentTypeOptions(country).map((o) => o.labelOverride || o.labelKey);
const values = (country: string) => getDocumentTypeOptions(country).map((o) => o.value);

/* O caso exato do screenshot: emissor United States, nada de RG/CPF. */
const us = labels("US").join(" | ");
check("US sem RG/CPF", !/RG|CPF/.test(us), us);
check("US tem State ID/REAL ID", us.includes("State ID / REAL ID"), us);
check("US tem Driver License (REAL ID)", us.includes("Driver License (REAL ID)"), us);
check("US pacote completo (5)", values("US").length === 5, values("US"));

/* Brasil: documentos brasileiros com nome próprio. */
const br = labels("BR").join(" | ");
check("BR tem RG/CIN/CPF", br.includes("RG / CIN"), br);
check("BR tem CNH", br.includes("CNH"), br);

/* Clientela comum: nome próprio de cada país. */
check("PT Cartão de Cidadão", labels("PT").some((l) => l.includes("Cartão de Cidadão")));
check("ES DNI", labels("ES").some((l) => l.startsWith("DNI")));
check("MX INE", labels("MX").some((l) => l.startsWith("INE")));
check("CO Cédula de Ciudadanía", labels("CO").some((l) => l.includes("Cédula de Ciudadanía")));
check("DO Cédula Electoral", labels("DO").some((l) => l.includes("Electoral")));
check("CA Provincial ID", labels("CA").some((l) => l.includes("Provincial")));

/* GB/AU sem documento nacional: national_id fora do pacote. */
check("GB sem national_id", !values("GB").includes("national_id"), values("GB"));
check("AU sem national_id", !values("AU").includes("national_id"), values("AU"));
check("GB mantém passaporte/carteira/viagem/outro", values("GB").length === 4);

/* Sem emissor ou país desconhecido: genérico, nunca RG/CPF. */
for (const c of ["", "XX"]) {
  const generic = labels(c).join(" | ");
  check(`genérico (${c || "vazio"}) sem RG/CPF`, !/RG|CPF/.test(generic), generic);
  check(`genérico (${c || "vazio"}) completo`, values(c).length === 5);
}

/* Alpha-3 do scanner/MRZ normaliza. */
check("USA -> US", normalizeIssuingCountry("USA") === "US");
check("bra -> BR", normalizeIssuingCountry("bra") === "BR");
check("lixo -> vazio", normalizeIssuingCountry("United States") === "");

/* Troca de emissor: mantém tipo válido, reseta inválido p/ passaporte. */
check("BR national_id -> US mantém (vira State ID)",
  resolveDocumentTypeForCountry("national_id", "US") === "national_id");
check("BR national_id -> GB reseta p/ passaporte",
  resolveDocumentTypeForCountry("national_id", "GB") === "passport");
check("drivers_license -> AU mantém",
  resolveDocumentTypeForCountry("drivers_license", "AU") === "drivers_license");
check("tipo inválido -> passaporte",
  resolveDocumentTypeForCountry("rg", "BR") === "passport");
check("sem tipo -> passaporte",
  resolveDocumentTypeForCountry("", "BR") === "passport");

/* Validação coerente. */
check("national_id válido US", isDocumentTypeValidForCountry("national_id", "US"));
check("national_id inválido GB", !isDocumentTypeValidForCountry("national_id", "GB"));
check("passport válido em qualquer emissor",
  ["BR", "US", "GB", "XX", ""].every((c) => isDocumentTypeValidForCountry("passport", c)));

/* Schema do checkout barra tipo fora do pacote do emissor. */
const t = (key: string) => key;
const schema = createBookingSchema(true, t);
const pax = (over: Record<string, unknown> = {}) => ({
  title: "mr", givenName: "Michel", familyName: "Souza", bornOn: "1987-02-26",
  gender: "m", email: "michel@example.com", phoneNumber: "+18623501161",
  documentType: "passport", documentNumber: "AB1234567",
  documentExpiryDate: "2030-01-01", documentIssuingCountry: "US",
  nationality: "BR", type: "adult", ...over,
});
const base = (passengers: unknown[]) => ({
  passengers, contactEmail: "michel@example.com", contactPhone: "+18623501161",
  audioGuideConfirmed: true, termsAccepted: true,
});
check("schema: passaporte US + nacionalidade BR passa (caso do screenshot)",
  schema.safeParse(base([pax()])).success);
check("schema: national_id US (State ID) passa",
  schema.safeParse(base([pax({ documentType: "national_id" })])).success);
const incoerente = schema.safeParse(base([pax({ documentType: "national_id", documentIssuingCountry: "GB" })]));
check("schema: national_id GB barrado no campo documentType",
  !incoerente.success &&
  incoerente.error.issues.some((i) => i.path.join(".") === "passengers.0.documentType"),
  incoerente.success ? null : incoerente.error.issues);

console.log(`\n${passed}/${passed + failed}`);
process.exit(failed ? 1 : 0);

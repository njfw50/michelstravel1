/** N12 (17/dez/2026): contato obrigatório só do passageiro principal.
 * Rodar: npx tsx script/test-booking-n12.ts */
import { createBookingSchema } from "../client/src/lib/booking-schema";

let passed = 0, failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}`, detail !== undefined ? JSON.stringify(detail) : ""); }
}
const t = (key: string) => key;
const schema = createBookingSchema(false, t);
const schemaDoc = createBookingSchema(true, t);

const adult = (over: Record<string, unknown> = {}) => ({
  title: "mr", givenName: "Michel", familyName: "Souza", bornOn: "1987-02-26",
  gender: "m", email: "michel@example.com", phoneNumber: "+18623501161",
  documentType: "passport", type: "adult", ...over,
});
const base = (passengers: unknown[]) => ({
  passengers, contactEmail: "michel@example.com", contactPhone: "+18623501161",
  audioGuideConfirmed: true, termsAccepted: true,
});

// 2 passageiros, 2º sem contato (default "" do formulário) passa.
check("2pax 2o sem contato passa",
  schema.safeParse(base([adult(), adult({ givenName: "Ana", email: "", phoneNumber: "" })])).success);
// 2º sem os campos (undefined) também passa.
const semCampos = adult({ givenName: "Ana" }) as any;
delete semCampos.email; delete semCampos.phoneNumber;
check("2pax 2o sem campos de contato passa",
  schema.safeParse(base([adult(), semCampos])).success);
// 1º sem contato falha, com erro nos campos dele.
const semPrincipal = schema.safeParse(base([adult({ email: "", phoneNumber: "" }), adult({ givenName: "Ana", email: "", phoneNumber: "" })]));
check("1o sem contato falha",
  !semPrincipal.success
  && semPrincipal.error.issues.some((i) => i.path.join(".") === "passengers.0.email")
  && semPrincipal.error.issues.some((i) => i.path.join(".") === "passengers.0.phoneNumber"),
  semPrincipal.success ? null : semPrincipal.error.issues);
// 1º só sem e-mail / só sem telefone também falha.
check("1o sem e-mail falha", !schema.safeParse(base([adult({ email: "" })])).success);
check("1o sem telefone falha", !schema.safeParse(base([adult({ phoneNumber: "" })])).success);
// Criança (e bebê) sem contato passa.
check("crianca sem contato passa",
  schema.safeParse(base([adult(), adult({ givenName: "Kid", type: "child", email: "", phoneNumber: "" })])).success);
check("bebe sem contato passa",
  schema.safeParse(base([adult(), adult({ givenName: "Baby", type: "infant_without_seat", email: "", phoneNumber: "" })])).success);
// Acompanhante que preenche contato inválido continua barrado.
check("2o com e-mail invalido falha",
  !schema.safeParse(base([adult(), adult({ givenName: "Ana", email: "nao-e-email", phoneNumber: "" })])).success);
check("2o com telefone curto falha",
  !schema.safeParse(base([adult(), adult({ givenName: "Ana", email: "", phoneNumber: "123" })])).success);
// Com documento obrigatório, contato do 2º segue opcional (doc de todos).
const doc = { documentNumber: "X123", documentExpiryDate: "2030-01-01", documentIssuingCountry: "BR", nationality: "BR" };
check("doc obrigatorio: 2o sem contato passa",
  schemaDoc.safeParse(base([adult(doc), adult({ givenName: "Ana", email: "", phoneNumber: "", ...doc })])).success);
check("doc obrigatorio: 1o sem contato falha",
  !schemaDoc.safeParse(base([adult({ email: "", phoneNumber: "", ...doc })])).success);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

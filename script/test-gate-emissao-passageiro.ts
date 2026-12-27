/* Gate venda ponta a ponta (18/dez/2026, MT-UQ5KNM): id do
 * passageiro da oferta resolvido no servidor, erro de emissão
 * visível. Rodar: npx tsx script/test-gate-emissao-passageiro.ts */
import { resolveOfferPassengerId } from "../server/services/duffel";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean) => { cond ? pass++ : fail++; console.log(cond ? "ok  " : "FAIL", name); };

const offerPax = [{ passengerId: "pas_AAA", passengerType: "adult" }, { passengerId: "pas_BBB", passengerType: "child" }];

// Caso MT-UQ5KNM: detalhe sem passengerId -> resolve da oferta por índice
ok("sem id no detalhe resolve da oferta", resolveOfferPassengerId(offerPax, 0, { givenName: "Michel" }) === "pas_AAA");
ok("segundo passageiro por indice", resolveOfferPassengerId(offerPax, 1, {}) === "pas_BBB");
// Cliente real (Booking.tsx) já manda pas_ válido: respeita
ok("pas_ do cliente respeitado", resolveOfferPassengerId(offerPax, 0, { passengerId: "pas_CCC" }) === "pas_CCC");
// Id inventado do cliente (pax_0) NÃO passa: cai pra oferta
ok("pax_0 inventado ignorado", resolveOfferPassengerId(offerPax, 0, { passengerId: "pax_0" }) === "pas_AAA");
// Formato cru Duffel (id) também resolve
ok("formato cru id resolve", resolveOfferPassengerId([{ id: "pas_DDD" }], 0, {}) === "pas_DDD");
// Sem fonte nenhuma: undefined (falha fechada, nunca inventa)
ok("sem fonte = undefined", resolveOfferPassengerId(undefined, 0, {}) === undefined);
ok("indice fora = undefined", resolveOfferPassengerId(offerPax, 5, {}) === undefined);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

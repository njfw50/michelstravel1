import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isRegistrationComplete, missingRegistrationFields, sanitizeRegistration,
  requireCompleteRegistration, registrationGateMessage, completeProfileUrl,
} from "./registrationGate";

const COMPLETE = {
  email: "cliente@exemplo.com", phone: "+18625550100",
  addressLine1: "100 Ferry St", city: "Newark", stateProvince: "NJ",
  postalCode: "07105", country: "US",
};

function mockRes() {
  const r: any = { statusCode: 0, body: null };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: any) => { r.body = b; return r; };
  return r;
}


test("cadastro completo passa", () => {
    assert.equal(isRegistrationComplete(COMPLETE), true);
    assert.deepEqual(missingRegistrationFields(COMPLETE), []);
});

test("sem telefone ou endereço não compra", () => {
    assert.deepEqual(missingRegistrationFields({ ...COMPLETE, phone: "" }), ["phone"]);
    assert.deepEqual(missingRegistrationFields({ email: COMPLETE.email }),
      ["phone", "addressLine1", "city", "stateProvince", "postalCode", "country"]);
});

test("telefone exige código do país; e-mail exige formato válido", () => {
    assert.equal(isRegistrationComplete({ ...COMPLETE, phone: "8625550100" }), false);
    assert.equal(isRegistrationComplete({ ...COMPLETE, phone: "+1 (862) 555-0100" }), true);
    assert.equal(isRegistrationComplete({ ...COMPLETE, email: "sem-arroba" }), false);
});

test("sanitize aceita endereço aninhado e normaliza", () => {
    const s = sanitizeRegistration({
      email: " A@B.COM ", phone: "+55 21 99999-0000",
      address: { street: "Rua X, 10", city: "Rio", state: "RJ", zip: "20000-000", country: "br" },
    });
    assert.equal(isRegistrationComplete(s), true);
    assert.equal(s.country, "BR");
});

test("middleware: sem login 401, incompleto 403, completo next, erro 503 fail-closed", async () => {
    let next = 0;
    const run = async (load: any) => {
      const res = mockRes();
      await requireCompleteRegistration(load)({ body: {}, headers: {} }, res, () => next++);
      return res;
    };
    assert.equal((await run(async () => null)).statusCode, 401);
    const inc = await run(async () => ({ email: COMPLETE.email }));
    assert.equal(inc.statusCode, 403);
    assert.equal(inc.body.code, "registration_incomplete");
    assert.equal(inc.body.completeProfileUrl, "/profile?tab=personal&focus=phone");
    assert.equal(inc.body.focusField, "phone");
    await run(async () => COMPLETE);
    assert.equal(next, 1);
    assert.equal((await run(async () => { throw new Error("db"); })).statusCode, 503);
    assert.equal(next, 1);
});

test("mensagem honesta PT/EN/ES diz o que falta (Sênior idem, sem jargão)", () => {
    assert.match(registrationGateMessage(["phone"], "pt"), /telefone/);
    assert.match(registrationGateMessage(["city"], "en"), /city/);
    assert.match(registrationGateMessage(["country"], "es"), /país/);
});

test("link direto ao campo que falta (cliente nunca preso)", () => {
    assert.equal(completeProfileUrl(["addressLine1", "city"]),
      "/profile?tab=personal&focus=addressLine1");
    assert.equal(completeProfileUrl(["postalCode"]),
      "/profile?tab=personal&focus=postalCode");
});

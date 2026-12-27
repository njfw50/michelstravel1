import assert from "node:assert/strict";
import {
  sellerGate, resolveSellerResidence, validatePriceDisclosure, promise24h, refundDeadline,
  buildAcceptance, acceptanceCustomerCopy, bnplAllowed, BNPL_COPY,
  validateBnplCopy, validateFreeClaim, MARKETING_DISPATCH_HELD,
} from "./legalCompliance";

let n = 0;
const ok = (cond: boolean, name: string) => { assert.ok(cond, name); n++; };

// Seller of travel fail-closed
ok(!sellerGate("WA").allowed, "WA bloqueado");
ok(!sellerGate("MD").allowed, "MD bloqueado");
ok(!sellerGate("").allowed, "sem estado bloqueado");
ok(sellerGate("NJ").allowed, "NJ permitido");
ok(sellerGate("CA").allowed, "CA coberto Cruise Brothers");
ok(!sellerGate("CA", { SELLER_COVERAGE_CONFIRMED_STATES: "FL,HI" }).allowed, "CA sem cobertura confirmada bloqueado");
ok(sellerGate("FL", { SELLER_REGISTRATION_NUMBERS: "FL:ST-12345" }).registrationNumber === "ST-12345", "numero real exibido");
ok(sellerGate("FL").registrationNumber === null, "numero nunca inventado");
ok(!sellerGate("XX").allowed, "XX nao e estado real, bloqueado");
ok(sellerGate("New Jersey").allowed, "nome completo do estado vale");
ok(!sellerGate("Washington").allowed, "Washington por extenso bloqueado");

// Residência: perfil manda, declarado cruza, país primeiro (27/dez/2026)
const live = { testMode: false };
ok(resolveSellerResidence({ profile: { country: "US", state: "NJ" }, declared: { country: "US", state: "NJ" }, ...live }).allowed, "perfil NJ + declarado NJ vende");
ok(!resolveSellerResidence({ profile: { country: "US", state: "WA" }, declared: { country: "US", state: "NJ" }, ...live }).allowed, "perfil WA declarando NJ nao destrava");
ok(!resolveSellerResidence({ profile: { country: "US", state: "NJ" }, declared: { country: "US", state: "WA" }, ...live }).allowed, "declarado WA bloqueia");
ok(!resolveSellerResidence({ profile: { country: "US", state: "NJ" }, declared: { country: "BR" }, ...live }).allowed, "divergencia de pais em live fail-closed");
ok(resolveSellerResidence({ profile: { country: "BR", state: "SP" }, declared: { country: "BR" }, ...live }).allowed, "mora fora: sem estado EUA, vende");
ok(!resolveSellerResidence({ profile: { country: "US", state: "XX" }, declared: { country: "US", state: "NJ" }, ...live }).allowed, "perfil com XX em live nao vende");
ok(!resolveSellerResidence({ profile: {}, declared: {}, ...live }).allowed, "ausencia em live fail-closed");
ok(resolveSellerResidence({ profile: {}, declared: {}, testMode: true }).allowed, "ausencia em teste mantem tolerancia");
ok(!resolveSellerResidence({ profile: { country: "US", state: "WA" }, declared: { country: "US", state: "NJ" }, testMode: true }).allowed, "WA barra ate em teste");
ok(!resolveSellerResidence({ profile: { country: "US", state: "NJ" }, declared: { country: "US", state: "XX" }, testMode: true }).allowed, "XX declarado barra ate em teste");

// DOT/FTC disclosure
ok(validatePriceDisclosure({ totalCents: 110000, fareCents: 100000, taxesCents: 5000, agencyFeePerPassengerCents: 2500, passengers: 2, baggage: { carryOnIncluded: true, checkedIncluded: false, checkedFeeCents: 3500 } }).length === 0, "total itemizado fecha");
ok(validatePriceDisclosure({ totalCents: 109000, fareCents: 100000, taxesCents: 5000, agencyFeePerPassengerCents: 2500, passengers: 2, baggage: { carryOnIncluded: true, checkedIncluded: true, checkedFeeCents: null } }).length > 0, "total divergente rejeita");
ok(validatePriceDisclosure({ totalCents: 110000, fareCents: 100000, taxesCents: 5000, agencyFeePerPassengerCents: 2500, passengers: 2, baggage: { carryOnIncluded: true, checkedIncluded: false, checkedFeeCents: null } }).includes("checked_baggage_fee_must_be_disclosed"), "bagagem divulgada");
const now = new Date("2026-12-20T00:00:00Z");
ok(promise24h({ airlineOffers24h: true, departureAt: new Date("2027-01-20T00:00:00Z"), bookedAt: now }), "24h onde companhia da e 7+ dias");
ok(!promise24h({ airlineOffers24h: true, departureAt: new Date("2026-12-25T00:00:00Z"), bookedAt: now }), "24h nao promete <7 dias");
ok(!promise24h({ airlineOffers24h: false, departureAt: new Date("2027-01-20T00:00:00Z"), bookedAt: now }), "24h nao promete sem companhia");
ok(refundDeadline({ method: "card", route: "stripe_total", cancelledAt: now }).businessDays === 7, "reembolso cartao 7 dias uteis");
ok(refundDeadline({ method: "other", route: "stripe_total", cancelledAt: now }).businessDays === 20, "reembolso outros 20 dias");
ok(refundDeadline({ method: "card", route: "stripe_total", cancelledAt: now }).owedBy === "agency", "rota B dever da agencia");

// E-SIGN/UETA aceite
const rec = buildAcceptance({ acceptedText: "Confirmo o pagamento de US$ 100.00", termsVersion: "2026-12-20", ip: "203.0.113.1", userAgent: "test", amountCents: 10000, method: "card", now });
ok(rec.textHash.length === 64, "hash sha256 do texto");
ok(rec.retainUntil.startsWith("2031-"), "retencao 5 anos");
ok(acceptanceCustomerCopy(rec, "pt").includes("US$ 100.00"), "copia cliente PT");
assert.throws(() => buildAcceptance({ acceptedText: "", termsVersion: "v1", amountCents: 100, method: "card" })); n++;

// BNPL so EUA + copy honesta
ok(bnplAllowed({ method: "klarna", customerCountry: "US" }), "Klarna EUA");
ok(!bnplAllowed({ method: "klarna", customerCountry: "BR" }), "Klarna fora nao, integral USD");
ok(bnplAllowed({ method: "card", customerCountry: "BR" }), "cartao fora integral USD");
ok(validateBnplCopy(BNPL_COPY.pt) && validateBnplCopy(BNPL_COPY.en) && validateBnplCopy(BNPL_COPY.es), "copy BNPL honesta 3 linguas");
ok(!validateBnplCopy("Parcele sem juros!"), "sem juros pelado rejeita");

// NJ CFA gratis enganoso
ok(!validateFreeClaim("Bagagem grátis!"), "gratis pelado rejeita");
ok(validateFreeClaim("Cancelamento grátis até 24h"), "gratis com condicao ok");
ok(MARKETING_DISPATCH_HELD, "cadastro-disparo segurado");

console.log(`legalCompliance: ${n}/${n} ok`);

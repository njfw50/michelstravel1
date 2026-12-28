// Regressão 21/dez/2026 09:09 — presidente: "confirmar que foi feito
// o pagamento e a emissão". A MIA afirmava bilhete emitido/reserva
// confirmada em texto fixo, sem amarrar no status real. Agora só
// confirma os dois com pago/confirmado E ticketStatus issued.
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSync } from "esbuild";

let fail = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) fail++; };

// Executa a regra real (bundle do helper), não uma cópia.
const out = join(mkdtempSync(join(tmpdir(), "mia-status-")), "helper.mjs");
buildSync({ entryPoints: ["client/src/lib/mia-booking-status.ts"], bundle: true, format: "esm", outfile: out });
const { miaBookingState, miaBookingTextKey } = await import(out);

// Os três estados pedidos + atenção (nunca afirmar sem base).
check("pago/confirmado + issued = issued",
  miaBookingState({ status: "confirmed", stripePaymentStatus: "paid", ticketStatus: "issued" }) === "issued");
check("só stripe paid + issued = issued",
  miaBookingState({ status: "pending", stripePaymentStatus: "paid", ticketStatus: "issued" }) === "issued");
check("captured + issued = issued",
  miaBookingState({ status: "confirmed", stripePaymentStatus: "captured", ticketStatus: "issued" }) === "issued");
check("pagamento confirmado, emissão pendente = paid_pending_issuance",
  miaBookingState({ status: "confirmed", stripePaymentStatus: "paid", ticketStatus: "pending" }) === "paid_pending_issuance");
check("confirmado sem ticketStatus = paid_pending_issuance (nunca issued)",
  miaBookingState({ status: "confirmed", stripePaymentStatus: "paid" }) === "paid_pending_issuance");
check("pendente = awaiting",
  miaBookingState({ status: "pending", stripePaymentStatus: "pending", ticketStatus: "pending" }) === "awaiting");
check("issued sem pagamento NAO confirma = awaiting",
  miaBookingState({ status: "pending", stripePaymentStatus: "pending", ticketStatus: "issued" }) === "awaiting");
check("sem reserva = awaiting", miaBookingState(null) === "awaiting");
check("cancelada mesmo issued = attention (nao afirma)",
  miaBookingState({ status: "cancelled", stripePaymentStatus: "paid", ticketStatus: "issued" }) === "attention");
check("emissao failed = attention",
  miaBookingState({ status: "confirmed", stripePaymentStatus: "paid", ticketStatus: "failed" }) === "attention");
check("reembolsada = attention",
  miaBookingState({ status: "refunded", stripePaymentStatus: "refunded", ticketStatus: "issued" }) === "attention");

// Chave com localizador só quando emitido E localizador existe.
check("issued + localizador usa variante com localizador",
  miaBookingTextKey("eticket.mia_text", "issued", "ABC123") === "eticket.mia_text_issued_locator");
check("issued sem localizador nao inventa localizador",
  miaBookingTextKey("eticket.mia_text", "issued", null) === "eticket.mia_text_issued");
check("pendente nunca usa chave issued",
  miaBookingTextKey("confirm.mia_intro", "paid_pending_issuance", "ABC123") === "confirm.mia_intro_paid_pending_issuance");

// As duas telas usam a regra; texto fixo antigo fora.
const eticket = readFileSync("client/src/pages/ETicket.tsx", "utf8");
const confirm = readFileSync("client/src/pages/CheckoutSuccess.tsx", "utf8");
check("passo 7 MIA amarrada no status real",
  eticket.includes('miaBookingTextKey("eticket.mia_text", miaBookingState(booking), pnr)') &&
  !eticket.includes('t("eticket.mia_text")'));
check("confirmacao MIA amarrada no status real",
  confirm.includes('miaBookingTextKey("confirm.mia_intro", miaBookingState(booking)') &&
  !confirm.includes('t("confirm.mia_intro")') &&
  !confirm.includes("Sua reserva está confirmada aqui comigo"));

// Textos PT/EN/ES: emitido só no estado issued; pendente/aguardando
// dizem exatamente isso; chave fixa antiga removida dos três idiomas.
const affirm = {
  pt: /pagamento feito e bilhete emitido/i,
  en: /payment done and ticket issued/i,
  es: /pago hecho y billete emitido/i,
};
const pendingWord = { pt: /pendente/i, en: /pending/i, es: /pendiente/i };
const awaitingWord = { pt: /aguardando/i, en: /waiting/i, es: /esperando/i };
for (const lang of ["pt", "en", "es"]) {
  const loc = JSON.parse(readFileSync(`client/src/locales/${lang}.json`, "utf8"));
  for (const [section, base] of [["confirm", "mia_intro"], ["eticket", "mia_text"]]) {
    const sec = loc[section] || {};
    check(`${lang} ${section} sem chave fixa antiga`, !(base in sec));
    for (const suffix of ["issued_locator", "issued", "paid_pending_issuance", "awaiting", "attention"]) {
      check(`${lang} ${section}.${base}_${suffix} existe`, typeof sec[`${base}_${suffix}`] === "string" && sec[`${base}_${suffix}`].length > 20);
    }
    check(`${lang} ${section} issued afirma pagamento+emissao`, affirm[lang].test(sec[`${base}_issued`]) && affirm[lang].test(sec[`${base}_issued_locator`]));
    check(`${lang} ${section} issued_locator nomeia {locator}`, sec[`${base}_issued_locator`].includes("{locator}"));
    check(`${lang} ${section} pendente diz pendente e nao afirma emitido`,
      pendingWord[lang].test(sec[`${base}_paid_pending_issuance`]) && !affirm[lang].test(sec[`${base}_paid_pending_issuance`]));
    check(`${lang} ${section} aguardando diz aguardando e nao afirma emitido`,
      awaitingWord[lang].test(sec[`${base}_awaiting`]) && !affirm[lang].test(sec[`${base}_awaiting`]));
    check(`${lang} ${section} attention nao afirma emitido`, !affirm[lang].test(sec[`${base}_attention`]));
  }
}

process.exit(fail ? 1 : 0);

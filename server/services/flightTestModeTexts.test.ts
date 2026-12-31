import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* Guarda do bloqueante Léo / Marcos #1 (30/dez/2026), só voos:
   banner completo, botão de simulação e tela final sem localizador/QR. */
const read = (rel: string) =>
  readFileSync(new URL(`../../${rel}`, import.meta.url), "utf8");
const locale = (lang: string) =>
  JSON.parse(read(`client/src/locales/${lang}.json`)).site;

test("textos Marcos #1 exatos PT/EN/ES", () => {
  assert.equal(locale("pt").test_mode_banner,
    "Modo de teste — Esta é uma simulação. Nenhuma cobrança real será feita, nenhum assento será reservado e nenhum bilhete será emitido. Não use esta tela para viajar.");
  assert.equal(locale("en").test_mode_banner,
    "Test mode — This is a simulation. No real charge will be made, no seat will be reserved, and no ticket will be issued. Do not use this screen to travel.");
  assert.equal(locale("es").test_mode_banner,
    "Modo de prueba — Esto es una simulación. No se hará ningún cargo real, no se reservará ningún asiento y no se emitirá ningún boleto. No use esta pantalla para viajar.");
  assert.equal(locale("pt").test_mode_pay_button, "Simular pagamento — sem cobrança");
  assert.equal(locale("en").test_mode_pay_button, "Simulate payment — no charge");
  assert.equal(locale("es").test_mode_pay_button, "Simular pago — sin cargo");
  assert.equal(locale("pt").test_mode_simulation_title, "Simulação concluída.");
  assert.equal(locale("en").test_mode_simulation_title, "Simulation complete.");
  assert.equal(locale("es").test_mode_simulation_title, "Simulación completada.");
  for (const lang of ["pt", "en", "es"]) {
    assert.match(locale(lang).test_mode_simulation_body, /reserva|reservation/);
  }
});

test("banner só em telas de voo; hotel/pacote fora", () => {
  const app = read("client/src/App.tsx");
  assert.match(app, /telaDeVoo && <TestModeBanner \/>/);
  assert.match(app, /"\/checkout\/success"/);
  assert.doesNotMatch(app.match(/const telaDeVoo =[\s\S]*?;/)?.[0] ?? "", /hoteis|pacotes/);
});

test("botão de simulação só no checkout de voo em teste", () => {
  const form = read("client/src/components/PaymentForm.tsx");
  assert.match(form, /flightCheckout && testModeData\?\.testMode/);
  assert.match(form, /site\.test_mode_pay_button/);
  assert.match(read("client/src/pages/Booking.tsx"), /<PaymentForm\s+flightCheckout/);
  assert.doesNotMatch(read("client/src/pages/Experiencias.tsx"), /flightCheckout/);
});

test("tela final de teste substitui a confirmação inteira", () => {
  const page = read("client/src/pages/CheckoutSuccess.tsx");
  const sim = page.slice(page.indexOf("function SimulationCompleteScreen"),
    page.indexOf("export default function CheckoutSuccess"));
  assert.doesNotMatch(sim, /referenceCode|duffelBookingReference|ticketNumber|QR|eticket|recibo/i);
  assert.ok(page.indexOf("if (booking && isTestBooking)") <
    page.indexOf('data-testid="card-success-header"'),
    "simulação retorna antes de qualquer código/localizador");
});

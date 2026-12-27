/* Gate 18/dez/2026: cheapestRate moeda (campo Duffel é
 * cheapest_rate_currency, não cheapest_rate_total_currency).
 * Rodar: npx tsx script/test-stays-cheapest-rate.ts */
import { normalizeResult } from "../server/services/duffelStays";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean) => { cond ? pass++ : fail++; console.log(cond ? "ok  " : "FAIL", name); };

// Shape busca: só amount+currency, sem rate
const busca = normalizeResult({ id: "sr_1", cheapest_rate_total_amount: "123.45", cheapest_rate_currency: "USD", accommodation: { name: "H" } });
ok("busca amount+currency", busca.cheapestRate?.total.amount === "123.45" && busca.cheapestRate?.total.currency === "USD");
ok("busca rateId null honesto", busca.cheapestRate?.rateId === null);

// Shape rates: menor total vence, com rateId
const rates = normalizeResult({ id: "sr_2", accommodation: { name: "H", rooms: [{ rates: [
  { id: "rat_b", total_amount: "200.00", total_currency: "USD" },
  { id: "rat_a", total_amount: "150.00", total_currency: "USD" },
] }] } });
ok("rates menor vence", rates.cheapestRate?.rateId === "rat_a" && rates.cheapestRate?.total.amount === "150.00");

// Sem preço: null honesto, nunca inventado
const vazio = normalizeResult({ id: "sr_3", accommodation: { name: "H" } });
ok("sem preco = null", vazio.cheapestRate === null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

// Gate selecionar->book (trava 28/dez): oferta indisponivel nunca vira voo.
// Falha se Booking.tsx aceitar resposta sem validacao de oferta.
import { readFileSync } from "node:fs";
const s = readFileSync(new URL("../client/src/pages/Booking.tsx", import.meta.url), "utf8");
const checks = [
  ["valida code offer_unavailable", s.includes("!data.code")],
  ["valida departureTime parseavel", s.includes("Date.parse(data.departureTime)")],
  ["valida price/currency", s.includes('typeof data.price === "number"')],
  ["fallback filtra ofertas validas", s.includes("validAlt")],
  ["sem setFlight direto sem guarda", !/if \(data\.error\) \{\s*throw/.test(s)],
];
let fail = 0;
for (const [name, ok] of checks) { console.log(ok ? "PASS" : "FAIL", name); if (!ok) fail++; }
if (fail) process.exit(1);
console.log("gate-book-offer: OK");

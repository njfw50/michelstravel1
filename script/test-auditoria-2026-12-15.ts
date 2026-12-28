/** Regressão auditoria site 15/dez/2026. Rodar: npx tsx script/test-auditoria-2026-12-15.ts */
import { isPreviewOrAdminPanel } from "../client/src/lib/previewGate";
import { apiFallbackDecision } from "../server/apiFallback";
import { normalizeResult } from "../server/services/duffelStays";
import pt from "../client/src/locales/pt.json";
import en from "../client/src/locales/en.json";
import es from "../client/src/locales/es.json";

let passed = 0, failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}`, detail !== undefined ? JSON.stringify(detail) : ""); }
}

// 1 Universal CTA é string nos 3 locales; Cruzeiros segue objeto.
for (const [lang, d] of [["pt", pt], ["en", en], ["es", es]] as const) {
  check(`universal cta string ${lang}`, typeof (d as any).fase2.universal.cta === "string");
  check(`cruzeiros cta objeto ${lang}`, typeof (d as any).fase2.cruzeiros.cta?.label === "string");
  check(`nav.hotels ${lang}`, typeof (d as any).nav.hotels === "string" && (d as any).nav.hotels.length > 0);
}
// 2 Gate Stays/painel: produção não, preview/admin sim.
check("gate produção michelstravel.com = não", !isPreviewOrAdminPanel("www.michelstravel.com", ""));
check("gate preview workers.dev = sim", isPreviewOrAdminPanel("auditoria-michelstravel1.njfw50.workers.dev", ""));
check("gate localhost = sim", isPreviewOrAdminPanel("localhost", ""));
check("gate ?painel=admin removido = não (27/dez/2026)", !isPreviewOrAdminPanel("www.michelstravel.com", "?painel=admin"));
// 9 API fallback 404/405
const routes = [
  { path: "/api/test-mode", methods: ["get"] },
  { path: "/api/bookings/:id", methods: ["get"] },
  { path: "/api/chatbot/message", methods: ["post"] },
];
check("api desconhecida 404", apiFallbackDecision(routes, "GET", "/api/unknown").status === 404);
check("api método errado 405", apiFallbackDecision(routes, "POST", "/api/test-mode").status === 405);
check("api param método errado 405", apiFallbackDecision(routes, "DELETE", "/api/bookings/1").status === 405);
// 11 cheapestRate derivado do menor rate presente; sem rates = null honesto
const withRates = normalizeResult({ id: "sr1", accommodation: { name: "H", rooms: [
  { rates: [{ id: "r2", total_amount: "300.00", total_currency: "USD" }] },
  { rates: [{ id: "r1", total_amount: "200.00", total_currency: "USD" }] },
] } });
check("cheapestRate derivado menor total", withRates.cheapestRate?.rateId === "r1" && withRates.cheapestRate?.total.amount === "200.00", withRates.cheapestRate);
const noRates = normalizeResult({ id: "sr2", accommodation: { name: "H", rooms: [] } });
check("sem rates cheapestRate null (sem inventar)", noRates.cheapestRate === null);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

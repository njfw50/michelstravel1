// Regressão 21/dez/2026 09:11 — presidente: "A memória existe. A
// MIA só tem que ter a capacidade de buscá-la, lê-la e exibir na
// tela." A memória vive no perfil (customer_profiles); a MIA busca
// em /api/mia/memory (só logado), exibe no painel e usa na conversa.
// Nunca documento/cartão/número de fidelidade/endereço/nascimento.
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSync } from "esbuild";

let fail = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) fail++; };

// Executa a regra real (bundle do serviço), não uma cópia.
const out = join(mkdtempSync(join(tmpdir(), "mia-memoria-")), "svc.mjs");
buildSync({ entryPoints: ["server/services/miaClientMemory.ts"], bundle: true, format: "esm", outfile: out });
const { buildMiaClientMemory, miaMemoryContext } = await import(out);

// Perfil com memória real + dados sensíveis que nunca podem sair.
const profile = {
  preferredLanguage: "pt", preferredAirport: "EWR",
  preferredDestinations: ["Rio de Janeiro", "Lisboa"],
  travelPreferences: { seat: "window", meal: "vegetarian", cabin: "business", currency: "BRL", homeAirport: "EWR", seniorMode: false, accessibility: "", language: "pt" },
  bagsPreference: "checked", connectionTolerance: "direct",
  accessibilityNeeds: null, seniorAssistantEnabled: false, experienceMode: "standard",
  savedPassengers: [{ firstName: "Maria", lastName: "Souza", documentNumber: "DOCSECRETO123", dateOfBirth: "1990-01-01" }],
  loyaltyPrograms: [{ program: "United MileagePlus", memberNumber: "MPSECRETO999" }],
  priceAlerts: [{ origin: "EWR", destination: "GIG", maxPrice: 700, active: true }, { origin: "EWR", destination: "LIS", maxPrice: 500, active: false }],
  documents: [{ type: "passport", number: "PASSSECRETO" }],
  paymentMethodsMasked: [{ brand: "visa", last4: "4242" }],
  addressLine1: "Rua Secreta 123", dateOfBirth: "1987-02-26",
  emergencyContactPhone: "+1 555 0000",
};
const memory = buildMiaClientMemory(profile, "Michel Silva de Souza");
const serialized = JSON.stringify(memory);
check("memória lida do perfil existente (hasMemory)", memory.hasMemory === true);
check("aeroporto/destinos/cabine/assento/refeição lidos",
  memory.homeAirport === "EWR" && memory.preferredDestinations.length === 2 &&
  memory.cabin === "business" && memory.seat === "window" && memory.meal === "vegetarian");
check("viajante salvo só pelo nome", memory.travelers[0] === "Maria Souza");
check("fidelidade só pelo programa", memory.loyaltyPrograms[0] === "United MileagePlus");
check("alerta inativo fora, ativo dentro",
  memory.priceAlerts.length === 1 && memory.priceAlerts[0].destination === "GIG");
check("NUNCA documento/cartão/fidelidade-número/endereço/nascimento na memória",
  !/DOCSECRETO|MPSECRETO|PASSSECRETO|4242|Rua Secreta|1987-02-26|1990-01-01|555 0000/.test(serialized));

// Perfil vazio/default não é memória (nada exibido, nada injetado).
const empty = buildMiaClientMemory({
  preferredLanguage: "pt", preferredAirport: null, preferredDestinations: [],
  travelPreferences: {}, bagsPreference: "flexible", connectionTolerance: "balanced",
  savedPassengers: [], loyaltyPrograms: [], priceAlerts: [],
}, "Cliente Novo");
check("perfil default = sem memória", empty.hasMemory === false);
check("sem memória = sem contexto na conversa", miaMemoryContext(empty) === null);
check("sem perfil = sem memória", buildMiaClientMemory(null).hasMemory === false);

// Isolamento: memória é função só do perfil daquele cliente.
const other = buildMiaClientMemory({ preferredAirport: "MIA", preferredDestinations: ["Orlando"], travelPreferences: {} }, "Outra Pessoa");
check("isolamento entre clientes", other.homeAirport === "MIA" && !JSON.stringify(other).includes("Lisboa"));

// Contexto da conversa: fatos do perfil, ordem de confirmar, sem sensível.
const ctx = miaMemoryContext(memory);
check("contexto usa a memória e manda confirmar antes de assumir",
  typeof ctx === "string" && ctx.includes("EWR") && ctx.includes("confirmando") && !/SECRETO|4242/.test(ctx));

// Ligação na tela e no servidor (tradição: resto intocado).
const routes = readFileSync("server/profileComplexRoutes.ts", "utf8");
check("rota /api/mia/memory exige login (requireUser/401)",
  routes.includes('app.get("/api/mia/memory"') && routes.includes("const userId = requireUser(req, res)"));
const serverRoutes = readFileSync("server/routes.ts", "utf8");
check("conversa injeta memória só com usuário logado",
  serverRoutes.includes("miaMemoryContext(") && serverRoutes.includes("getRequestUserId((req as any).user)"));
const chat = readFileSync("client/src/components/MichelChat.tsx", "utf8");
check("MIA busca e exibe a memória na tela (cartão + editar no perfil)",
  chat.includes('fetch("/api/mia/memory"') && chat.includes('data-testid="card-mia-memory"') &&
  chat.includes("/profile?tab=preferences"));
check("exibição PT/EN/ES", chat.includes("O que eu lembro de você") &&
  chat.includes("What I remember about you") && chat.includes("Lo que recuerdo de ti"));

console.log(fail ? `\n${fail} FAIL` : "\nALL PASS");
process.exit(fail ? 1 : 0);

// Portão de entrada no passo 4 (defeito presidente 21/dez/2026
// 09:16): busca sem login OK; escolher o voo e cair em "detalhes
// para contato" tem que chamar entrada/cadastro no mesmo passo,
// voo preservado; logado não é interrompido, contato vem do
// perfil; compra sem login segue barrada no servidor.
import { readFileSync } from "fs";
const read = (p) => readFileSync(p, "utf8");
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}`); };

const booking = read("client/src/pages/Booking.tsx");
const dialog = read("client/src/components/LoginDialog.tsx");
const layout = read("client/src/components/Layout.tsx");
const authUtils = read("client/src/lib/auth-utils.ts");
const profile = read("client/src/pages/Profile.tsx");
const routes = read("server/routes.ts");

for (const lang of ["pt", "en", "es"]) {
  const d = JSON.parse(read(`client/src/locales/${lang}.json`));
  check(`${lang} textos do portao`, !!d.booking?.auth_gate_mia && !!d.booking?.auth_gate_title && !!d.booking?.complete_registration_button && !!d.booking?.return_to_flight_button);
}

// Anônimo é chamado a entrar/cadastrar no passo 4
check("cartao do portao no passo 4", booking.includes('data-testid="card-auth-gate-step4"') && booking.includes("!authLoading && !user"));
check("abre entrada automaticamente uma vez", booking.includes("authGateOpenedRef") && booking.includes('initialStep: "email-signin"'));
check("botao entrar abre login", booking.includes('data-testid="button-auth-gate-signin"'));
check("botao criar conta abre cadastro guiado", booking.includes('data-testid="button-auth-gate-register"') && booking.includes('initialStep: "email-register"'));
check("dialogo aceita passo inicial + senior", dialog.includes("initialStep") && dialog.includes("initialSenior") && dialog.includes("setSenior(Boolean(initialSenior))"));
check("layout repassa passo inicial", layout.includes("loginInitialStep") && layout.includes("initialStep={loginInitialStep}"));
check("auth-utils carrega passo inicial", authUtils.includes("LoginDialogInitialStep") && authUtils.includes("initialStep: options?.initialStep"));
check("cadastro guiado completo no dialogo", dialog.includes("registerStep") && dialog.includes("/api/auth/register") && dialog.includes("phone") && dialog.includes("addressLine1"));
check("senior no portao (letras grandes)", booking.includes("senior: isEasyMode") && booking.includes("isEasyMode ? \"text-lg \""));

// Voo preservado: diálogo sobre a mesma página, sem navegar pra fora
check("sem navegacao pra fora no portao", !/setLocation\(.*login/.test(booking) && booking.includes("auth_gate_flight_kept"));
check("submit sem login reabre portao, nao compra", /const onSubmit[\s\S]{0,220}if \(!user\) \{[\s\S]{0,160}openLoginDialog/.test(booking));

// Logado não é interrompido; contato vem do perfil/memória
check("logado sem cartao do portao", booking.includes("!authLoading && !user && (") && booking.includes("user && registrationMissing.length > 0"));
check("contato preenchido do perfil", booking.includes('fetch("/api/profile/full"') && booking.includes('fillIfEmpty("contactEmail"') && booking.includes('fillIfEmpty("contactPhone"'));
check("passageiro preenchido do perfil", booking.includes('fillIfEmpty("passengers.0.givenName"') && booking.includes('fillIfEmpty("passengers.0.phoneNumber"'));
check("nao sobrescreve o que cliente digitou", booking.includes("fillIfEmpty") && booking.includes('!String(form.getValues(field) || "").trim()'));

// Cadastro incompleto: completa e volta pro mesmo voo
check("cadastro incompleto chamado no passo 4", booking.includes('data-testid="card-complete-registration-step4"'));
check("retorno pro voo preservado no perfil", booking.includes("&return=${encodeURIComponent(window.location.pathname") && profile.includes('data-testid="button-return-to-booking"') && profile.includes("/^\\/book\\//"));

// Servidor segue barrando compra sem login completo
check("purchaseGate no servidor (bookings+checkout)", routes.includes("app.post('/api/bookings', purchaseGate") && routes.includes("app.post('/api/checkout', purchaseGate"));
check("busca segue sem login", routes.includes("app.get('/api/flights/search'") && !/app\.get\('\/api\/flights\/search',\s*purchaseGate/.test(routes));

console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);

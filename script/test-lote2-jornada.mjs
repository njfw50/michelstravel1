// Lote 2 jornada única (21/dez/2026): entrada reconhecida, cadastro
// guiado, selo no pagamento, aceite claro, progresso ponta a ponta.
import { readFileSync } from "fs";
const read = (p) => readFileSync(p, "utf8");
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}`); };
const login = read("client/src/components/LoginDialog.tsx");
const payment = read("client/src/components/PaymentForm.tsx");
const booking = read("client/src/pages/Booking.tsx");
const journey = read("client/src/components/JourneyProgress.tsx");
for (const lang of ["pt", "en", "es"]) {
  const d = JSON.parse(read(`client/src/locales/${lang}.json`));
  check(`${lang} journey+login_extra+payment_extra`, !!d.journey?.step_7 && !!d.login_extra?.mia_step_review && !!d.payment_extra?.acceptance);
}
check("cadastro guiado 4 passos", login.includes("registerStep") && login.includes("register-review") && login.includes("register-next"));
check("MIA dentro do fluxo login", login.includes('data-testid="mia-guide"'));
check("entrada reconhecida", login.includes("mt-known-email") && login.includes("login_extra.remembered"));
check("senior letras grandes", login.includes("senior_mode") && login.includes("setSenior"));
check("sem exposicao admin no login", !/ACESSO ADMINISTRATIVO|Admin Token|ADMIN TERMINAL/.test(login));
// Defeito presidente 21/dez/2026 02:32: botao de logar escondido fora da viewport.
check("login cabe na viewport com rolagem interna", login.includes("max-h-[calc(100dvh-1.5rem)]") && login.includes('data-testid="login-scroll"') && login.includes("overflow-y-auto"));
check("botao ENTRAR sempre visivel (acoes fixas)", login.includes('data-testid="login-actions"') && login.includes("sticky bottom-0") && login.includes('data-testid="login-submit"'));
check("selo teste na tela de pagamento", payment.includes("payment-test-mode-seal") && payment.includes("/api/test-mode"));
check("aceite eletronico trava pagamento", payment.includes("payment-acceptance") && payment.includes("!accepted"));
check("total itemizado", payment.includes("payment-itemized") && payment.includes("item_fare"));
check("progresso pagamento+reserva", payment.includes("JourneyProgress current={5}") && booking.includes("JourneyProgress"));
check("breakdown ligado", booking.includes("breakdown={{ fare:"));
check("jornada 7 passos radius 5", journey.includes("[1, 2, 3, 4, 5, 6, 7]") && journey.includes("rounded-[5px]"));
// Vigia 21/dez/2026 04:03: esqueci-senha visivel + campos enquadrados.
check("esqueci-senha nas acoes fixas (sempre visivel)", login.includes('data-testid="login-forgot"') && login.indexOf('data-testid="login-forgot"') > login.indexOf('data-testid="login-actions"'));
check("login compacto abre enquadrado", login.includes("p-4 sm:p-6") && login.includes("h-12 bg-white/5") && !login.includes("h-14 bg-white/5"));
console.log(`\n${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);

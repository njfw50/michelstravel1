// Estilo único da jornada + MIA no mesmo lugar (ordens do
// presidente 21/dez/2026 01:50): todos os passos num único estilo
// visual; MIA sempre no mesmo lugar, ao clicar carrega pra baixo
// na viewport toda.
import { readFileSync } from "node:fs";
let fail = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) fail++; };
const read = (p) => readFileSync(p, "utf8");

const css = read("client/src/styles/journey.css");
check("sistema unico importado", read("client/src/index.css").includes("styles/journey.css"));
check("radius unico 5px (circulos/logo fora)", css.includes('.mt-journey [class*="rounded-"]:not(.rounded-full):not(.mt-logo)') && css.includes("border-radius: 5px !important"));
check("sem branco dominante: paineis claros viram royal", css.includes(".mt-journey .bg-white") && css.includes("--mt-panel"));
check("texto unico sobre royal", css.includes(".mt-journey .text-gray-900") && css.includes(".mt-journey .text-gray-500"));
check("campos unicos foco dourado", css.includes(".mt-journey input") && css.includes("outline: 2px solid rgba(251, 191, 36"));
check("senior letras grandes alvos altos", css.includes(".mt-journey--senior") && css.includes("min-height: 3.5rem"));
check("impressao papel branco", css.includes("@media print"));

const dock = read("client/src/components/MiaDock.tsx");
check("MIA ancora fixa mesmo lugar", dock.includes('data-testid="button-mia-anchor"') && dock.includes("fixed right-3 top-"));
check("MIA carrega pra baixo viewport toda", dock.includes('data-testid="mia-dock-panel"') && dock.includes("fixed inset-0") && dock.includes("clipPath") && dock.includes("100dvh"));
check("MIA fecha volta mesma tela (sem desmontar pagina)", dock.includes("button-mia-close") && dock.includes("Escape"));
check("logo oficial integral no painel MIA", dock.includes("/logo-3d-2027.png") && !/logo-3d-2027[^>]*rounded/.test(dock));
check("chat MIA preenche viewport (fill)", dock.includes("<MichelChat embedded fill />"));

const layout = read("client/src/components/Layout.tsx");
const app = read("client/src/App.tsx");
// Defeitos do teste visual ao vivo 21/dez/2026 02:06:
// 1. MIA sumia no e-ticket (fora do Layout) — mora no App.
check("MiaDock montado uma vez no App (todas as telas)", app.includes("<MiaDock anchorOnMobile=") && !layout.includes("<MiaDock"));
check("MIA fora so do painel admin", app.includes('location.startsWith("/admin")'));
check("rota eticket existe e recebe MIA pelo App", app.includes('path="/eticket/:reference"'));
check("MIA nao imprime no bilhete/recibo", dock.includes("print:hidden"));
// 2. Ancora cobria o fim do progresso — faixa reservada de 60px
// onde ha ancora. No celular com barra inferior a pilula duplica
// e a faixa vira espaco vago (foto presidente 21/dez 09:54):
// saem as duas, MIA fica na barra (test-mia-sem-duplicar-celular).
check("faixa reservada onde ha ancora, sem faixa vaga no celular", app.includes("pt-[60px]") && app.includes("pt-0 md:pt-[60px]") && dock.includes('"hidden md:flex"'));
// 3. Home abaixo do hero voltava creme — home inteira no sistema.
check("home inteira no estilo unico", read("client/src/pages/Home.tsx").includes('className="mt-journey min-h-screen'));
check("creme/tinta antiga viram royal na jornada", css.includes('[class*="bg-[#FBF7EF]"]') && css.includes(".mt-journey .mt-card"));
check("layout sem fundo creme dominante", !layout.includes("bg-[#FBF7EF]"));
// 4. Pagina nova abria no meio da rolagem — sempre no topo.
check("pagina nova abre no topo", app.includes("scrollRestoration") && app.includes("window.scrollTo"));
check("MIA cabecalho e barra inferior mesma ancora", layout.includes('data-testid="button-header-mia"') && layout.includes('data-testid="button-mobile-mia"') && layout.includes("onClick={openMia}"));

const steps = {
  "entrada/cadastro (LoginDialog)": "client/src/components/LoginDialog.tsx",
  "busca (SearchResults)": "client/src/pages/SearchResults.tsx",
  "passageiro (Booking)": "client/src/pages/Booking.tsx",
  "pagamento (PaymentForm)": "client/src/components/PaymentForm.tsx",
  "confirmacao (CheckoutSuccess)": "client/src/pages/CheckoutSuccess.tsx",
  "bilhete (ETicket)": "client/src/pages/ETicket.tsx",
  "minhas reservas (MyTrips)": "client/src/pages/MyTrips.tsx",
  "perfil (Profile)": "client/src/pages/Profile.tsx",
  "recibo (Receipt)": "client/src/pages/Receipt.tsx",
};
for (const [name, p] of Object.entries(steps)) {
  check(`passo no estilo unico: ${name}`, read(p).includes("mt-journey"));
}
check("progresso+MIA busca passo 3", read(steps["busca (SearchResults)"]).includes("<JourneyHeader step={3}"));
check("progresso+MIA passageiro/pagamento 4/5", read(steps["passageiro (Booking)"]).includes("JourneyHeader step={paymentStep ? 5 : 4}"));
check("progresso+MIA confirmacao passo 6", read(steps["confirmacao (CheckoutSuccess)"]).includes("<JourneyHeader step={6}"));
check("progresso+MIA bilhete passo 7", read(steps["bilhete (ETicket)"]).includes("<JourneyHeader step={7}"));
check("progresso+MIA minhas reservas", read(steps["minhas reservas (MyTrips)"]).includes('miaKey="journey.mia_trips"'));
check("MIA perfil mesma ancora", read(steps["perfil (Profile)"]).includes("onClick={openMia}") && !read(steps["perfil (Profile)"]).includes('setLocation("/mia")'));
check("MIA bilhete mesma ancora (sem sair da pagina)", read(steps["bilhete (ETicket)"]).includes("button-mia-eticket") && !read(steps["bilhete (ETicket)"]).includes('href="/mia"'));
check("confirmacao sem MIA embutida em outro canto", !read(steps["confirmacao (CheckoutSuccess)"]).includes("card-mia-embedded"));

const chat = read("client/src/components/MichelChat.tsx");
check("chat MIA royal radius 5 sem branco", chat.includes("rounded-[5px]") && !chat.includes("rounded-3xl") && !chat.includes("bg-[#FBF7EF]"));

for (const lang of ["pt", "en", "es"]) {
  const d = JSON.parse(read(`client/src/locales/${lang}.json`));
  check(`${lang} MIA por passo completa`, [1,2,3,4,5,6,7].every((n) => !!d.journey?.[`mia_${n}`]) && !!d.journey?.mia_open && !!d.journey?.mia_trips && !!d.journey?.mia_profile);
}

// Vigia 21/dez/2026 04:03: preco home escuro-sobre-escuro.
check("preco oferta home legivel no royal (dourado)", css.includes(".mt-journey .mt-price") && css.includes("color: var(--mt-gold)"));
check("procedencia/selo cartao legiveis no royal", css.includes(".mt-journey .mt-provenance") && css.includes('[class*="text-[#3D4EAB]"]'));
// Vigia 21/dez/2026 04:03: intro pacotes sem preco nao promete fechado.
const pkgs = read("client/src/pages/Packages.tsx");
check("intro pacotes acompanha frescor (fail-closed honesto)", pkgs.includes("anyFreshPrice") && pkgs.includes("packages.subtitle_reconfirm") && pkgs.includes("packages.provenance_reconfirm"));
for (const lang of ["pt", "en", "es"]) {
  const d = JSON.parse(read(`client/src/locales/${lang}.json`));
  check(`${lang} pacotes reconfirmacao sem preco fechado`, !!d.packages?.subtitle_reconfirm && !!d.packages?.provenance_reconfirm && !/preço fechado|fixed price|precio cerrado/.test(d.packages?.seo_desc || ""));
}
console.log(fail ? `\n${fail} FAIL` : "\nALL PASS");
process.exit(fail ? 1 : 0);

/**
 * Regressão permanente — incidente 14/dez/2026 (print do presidente):
 * item BLOG do menu superior sobreposto/trepado no botão PT (idioma).
 * Causa: 11 itens whitespace-nowrap em xl (1280px) estouravam a largura
 * e o bloco idioma/Entrar (shrink-0) desenhava por cima do fim do nav.
 *
 * Gate (skill gestao-visual-layout): nenhum deploy com elemento trepado.
 * Este teste é o fiscal estático do header:
 *  1) estrutura anti-sobreposição presente no Layout.tsx;
 *  2) orçamento de largura do nav por breakpoint × idioma × logado,
 *     com modelo de largura de caractere conservador (extrabold uppercase).
 * Rodar: npx tsx script/test-header-layout.ts
 */
import { readFileSync } from "fs";

let passed = 0, failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}`, detail !== undefined ? JSON.stringify(detail) : ""); }
}

const layout = readFileSync("client/src/components/Layout.tsx", "utf8");

// 1) Estrutura: nav nunca trepa — min-w-0 + flex-1 + overflow-hidden,
//    itens shrink-0, secundários (Sobre/Blog) recolhidos abaixo de 2xl
//    (1920px se logado) com botão de menu digno no lugar.
check("nav overflow-hidden + min-w-0 + flex-1",
  /data-testid="header-nav" className="hidden min-w-0 flex-1 items-center overflow-hidden xl:flex"/.test(layout));
check("itens do nav shrink-0 nowrap (sem espremer texto)",
  layout.includes("relative shrink-0 whitespace-nowrap rounded-2xl px-1.5"));
check("Sobre/Blog recolhidos abaixo de 2xl (deslogado)",
  layout.includes('i >= 8 && (user ? "hidden min-[1920px]:block" : "hidden 2xl:block")'));
check("botão de menu xl→2xl abre overlay completo (Blog acessível)",
  layout.includes('data-testid="button-header-more"') && layout.includes("setIsMobileMenuOpen(true)"));
check("wordmark escondido xl→1920 (não rouba largura do nav)",
  layout.includes("block min-w-0 xl:hidden min-[1920px]:block"));

// Minhas Viagens fora do menu (ordem presidente 14/dez/2026): só no
// perfil — dropdown do usuário logado + página /profile. Rota intacta.
check("Minhas Viagens fora do navLinks/menu principal",
  !layout.includes('{ href: "/my-trips"'));
check("Minhas Viagens fora da aba mobile inferior",
  !layout.includes('nav.mobile_trips'));
check("Minhas Viagens dentro do perfil (dropdown logado)",
  layout.includes('data-testid="button-my-trips"'));
{
  const profile = readFileSync("client/src/pages/Profile.tsx", "utf8");
  const app = readFileSync("client/src/App.tsx", "utf8");
  check("Minhas Viagens na página de perfil", profile.includes('data-testid="button-goto-trips"'));
  check("rota /my-trips continua existindo", app.includes('path="/my-trips"'));
}

// 2) Orçamento de largura. Modelo conservador: caractere extrabold
//    uppercase ≈ 0.68×fontSize + tracking; padding horizontal por item.
type Cfg = { font: number; trackingEm: number; padX: number };
const labelW = (label: string, c: Cfg) =>
  label.length * (0.68 * c.font + c.trackingEm * c.font) + 2 * c.padX;

const locales = ["pt", "en", "es"] as const;
function labels(lang: string): string[] {
  const d = JSON.parse(readFileSync(`client/src/locales/${lang}.json`, "utf8"));
  return [
    d.nav.flights, d.nav.packages, d.fase2.destinos.badge, d.fase2.cruzeiros.badge,
    d.fase2.universal.badge, d.nav.hotels || "Hotéis", d.nav.senior, "MIA",
    d.footer.about, d.nav.blog,
  ];
}
// largura fixa fora do nav: padding 64 + logo 64 + gap 32 + bloco direito
// (idioma ~104 + gap 16 + Entrar ~128 / logado mensagens+usuário ~260 + pl 16)
const fixedOut = 64 + 64 + 32 + 104 + 16 + 128 + 16;
const fixedIn = 64 + 64 + 32 + 104 + 16 + 260 + 16;
const MENU_BTN = 48; // 44 + ml-1

const scenarios: Array<{ name: string; vw: number; cfg: Cfg; items: number; fixed: number; menu: boolean }> = [
  { name: "xl 1280 deslogado (8 itens + menu)", vw: 1280, cfg: { font: 10, trackingEm: 0.05, padX: 6 }, items: 8, fixed: fixedOut, menu: true },
  { name: "xl 1280 logado (8 itens + menu)", vw: 1280, cfg: { font: 10, trackingEm: 0.05, padX: 6 }, items: 8, fixed: fixedIn, menu: true },
  { name: "2xl 1536 deslogado (10 itens, Blog visível)", vw: 1536, cfg: { font: 11, trackingEm: 0.10, padX: 10 }, items: 10, fixed: fixedOut, menu: false },
  { name: "2xl 1536 logado (8 itens + menu)", vw: 1536, cfg: { font: 11, trackingEm: 0.10, padX: 10 }, items: 8, fixed: fixedIn, menu: true },
  { name: "1920 logado (10 itens + wordmark ~210)", vw: 1920, cfg: { font: 11, trackingEm: 0.15, padX: 12 }, items: 10, fixed: fixedIn + 210, menu: false },
];
for (const lang of locales) {
  const all = labels(lang);
  for (const sc of scenarios) {
    const need = all.slice(0, sc.items).reduce((a, l) => a + labelW(l, sc.cfg), 0) + (sc.menu ? MENU_BTN : 0);
    const avail = sc.vw - sc.fixed;
    check(`${lang.toUpperCase()} ${sc.name}: nav ${Math.round(need)}px ≤ ${avail}px`, need <= avail,
      { need: Math.round(need), avail });
  }
}

// 3) O cenário do print (antes da correção) reprova neste modelo:
//    10 itens px-3 tracking 0.15em fonte 11 em 1280 deslogado.
{
  const all = labels("pt");
  const need = [...all, "Minhas Viagens"].reduce((a, l) => a + labelW(l, { font: 11, trackingEm: 0.15, padX: 12 }), 0);
  check(`modelo detecta o defeito original (PT 10 itens em 1280: ${Math.round(need)}px > ${1280 - fixedOut}px)`,
    need > 1280 - fixedOut);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

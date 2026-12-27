// Regressão defeito presidente 21/dez/2026 08:48 (foto celular):
// Universal título branco sobre branco, botão laranja gigante,
// guirlanda cortando o logo, seção branca dominante. Varredura
// das telas vizinhas no sistema único, cada defeito travado.
import { readFileSync } from "node:fs";
let fail = 0;
const check = (n, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${n}`); if (!ok) fail++; };
const read = (p) => readFileSync(p, "utf8");
const css = read("client/src/styles/journey.css");
const screens = {
  Universal: "client/src/pages/Universal.tsx",
  Pacotes: "client/src/pages/Packages.tsx",
  Destinos: "client/src/pages/Destinos.tsx",
  Hoteis: "client/src/pages/Hotels.tsx",
  Cruzeiros: "client/src/pages/Cruzeiros.tsx",
  Blog: "client/src/pages/BlogList.tsx",
  "Blog post": "client/src/pages/BlogPost.tsx",
  Home: "client/src/pages/Home.tsx",
};
for (const [name, p] of Object.entries(screens)) {
  const src = read(p);
  check(`${name} raiz no sistema unico`, src.includes("mt-journey"));
  check(`${name} sem raiz branca/creme`, !/className="[^"]*(min-h-screen bg-white|min-h-screen bg-\[#FBF7EF\])/.test(src));
  check(`${name} sem botao pilula gigante`, !src.includes("rounded-full bg-amber-500") && !src.includes("px-10 py-7") && !src.includes("px-12 py-7"));
  check(`${name} sem faixa laranja dominante`, !src.includes('className="bg-amber-500 py-14"'));
}
check("botao/selo radius 5px no sistema", css.includes("button.rounded-full") && css.includes("border-radius: 5px !important"));
check("dourado identidade no lugar do laranja", css.includes(".mt-journey .bg-amber-500") && css.includes("#07163d"));
check("secao chamada royal filete dourado", css.includes(".mt-cta-section") && css.includes("border-top: 2px solid var(--mt-gold)"));
check("tintas antigas contraste sobre royal", css.includes(".text-amber-700") && css.includes(".text-emerald-700") && css.includes(".text-slate-950"));
check("guirlanda atras do cabecalho (logo livre)", read("client/src/components/ChristmasBorder.tsx").includes("z-[35]") && read("client/src/components/Layout.tsx").includes("fixed inset-x-0 top-0 z-40"));
check("hoteis sem tinta navy sobre royal", !read(screens.Hoteis).includes("style={{ color: NAVY }}"));

// Parecer Léo 21/dez/2026 08:53 — 4 ressalvas provadas em número.
// Contraste WCAG calculado dos hex reais do CSS (gradiente nos
// dois extremos + hover; superfícies compostas sobre a base navy).
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (c) => c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; })
  .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const over = (fg, alpha, bg) => fg.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha)));
const navyText = rgb("#07163d"), base = rgb("#07163d");
for (const [name, bg] of [["topo #fcd34d", "#fcd34d"], ["base #fbbf24", "#fbbf24"], ["hover #fde68a", "#fde68a"]]) {
  const r = ratio(navyText, rgb(bg));
  console.log(`CONTRASTE botao dourado ${name} x navy #07163d = ${r.toFixed(2)}:1`);
  check(`contraste botao dourado ${name} >= 4.5:1`, r >= 4.5 && css.includes(bg));
}
const surfaces = {
  secao: over(rgb("#0a1f4d"), 0.72, base),
  "cartao topo": over(rgb("#123a8f"), 0.42, base),
  "cartao base": over(rgb("#0a1f4d"), 0.82, base),
};
surfaces.inset = over(rgb("#04122e"), 0.62, surfaces["cartao topo"]);
for (const [name, bg] of Object.entries(surfaces)) {
  for (const [inkName, ink] of [["branco", "#ffffff"], ["slate-200", "#e2e8f0"], ["dourado", "#fbbf24"]]) {
    const r = ratio(rgb(ink), bg);
    console.log(`CONTRASTE ${inkName} sobre ${name} = ${r.toFixed(2)}:1`);
    check(`contraste ${inkName}/${name} >= 4.5:1`, r >= 4.5);
  }
}
check("superficies tonais fundo/secao/cartao/inset", css.includes("--mt-section: rgba(10, 31, 77, 0.72)") && css.includes("--mt-inset: rgba(4, 18, 46, 0.62)") && css.includes(".mt-journey .shadcn-card") && css.includes("section.bg-white"));
check("hover/foco/toque radius 5 visiveis sobre royal", css.includes("@media (hover: hover)") && css.includes("button:focus-visible") && css.includes("outline: 2px solid #ffffff !important") && css.includes("box-shadow: 0 0 0 4px rgba(251, 191, 36, 0.92)") && css.includes(":active { transform: translateY(1px); }"));
const xmas = read("client/src/components/ChristmasBorder.tsx");
const layout = read("client/src/components/Layout.tsx");
check("guirlanda celular discreta atras de menu/logo/MIA", xmas.includes("z-[35]") && xmas.includes("@media (max-width: 639px)") && xmas.includes(".mt-xmas-garland{height:24px;opacity:.52}") && xmas.includes(".mt-xmas-side{width:3px;opacity:.5}") && layout.includes("fixed inset-x-0 top-0 z-40") && layout.includes("fixed inset-x-0 bottom-0 z-50") && read("client/src/components/MiaDock.tsx").includes("z-[80]"));
if (fail) { console.error(`${fail} FAIL`); process.exit(1); }
console.log("ALL PASS telas vizinhas estilo unico");

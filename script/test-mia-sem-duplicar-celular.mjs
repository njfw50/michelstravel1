// Defeito de design (foto do presidente, 21/dez/2026 09:54,
// Destinos no celular): pilula MIA no topo duplicando a MIA da
// barra inferior + faixa reservada de 60px virando espaco vago.
// Regra: no celular, telas com barra inferior sem pilula e sem
// faixa (conteudo sobe); computador com a ancora no mesmo
// lugar; telas sem barra inferior (bilhete/recibo/senior/
// checkout) mantem a ancora tambem no celular.
import { readFileSync } from "node:fs";
let fail = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) fail++; };
const read = (p) => readFileSync(p, "utf8");

const dock = read("client/src/components/MiaDock.tsx");
const app = read("client/src/App.tsx");
const layout = read("client/src/components/Layout.tsx");

// Celular: ancora some so onde duplica; computador: mesmo lugar.
check("ancora escondida no celular so quando duplica", dock.includes('anchorOnMobile ? "flex" : "hidden md:flex"'));
check("ancora computador no mesmo lugar (md top-86 right-5)", dock.includes("md:right-5 md:top-[86px]") && dock.includes('data-testid="button-mia-anchor"'));
check("painel MIA intacto (viewport toda, fecha volta)", dock.includes('data-testid="mia-dock-panel"') && dock.includes("100dvh") && dock.includes("button-mia-close"));

// App decide por rota: Layout (barra inferior) x fora do Layout.
check("App decide duplicacao por rota do Layout", app.includes("comBarraInferior") && app.includes("miaDuplicadaNoCelular") && app.includes("<MiaDock anchorOnMobile={!miaDuplicadaNoCelular} />"));
for (const rota of ["/destinos", "/pacotes", "/universal", "/cruzeiros", "/hoteis", "/blog", "/profile", "/my-trips", "/search", "/mia"]) {
  check(`rota com barra inferior na lista: ${rota}`, app.includes(`"${rota}"`));
}
check("busca/reserva na lista (book/blog com slug)", app.includes('location.startsWith("/book/")') && app.includes('location.startsWith("/blog/")'));
for (const rota of ["/senior", "/eticket/:reference", "/recibo/:reference", "/checkout/success"]) {
  check(`rota sem barra fora da lista (ancora fica): ${rota}`, app.includes(`path="${rota}"`) && !app.split("comBarraInferior")[1].split("miaDuplicadaNoCelular")[0].includes(`"${rota.split(":")[0]}"`));
}

// Faixa vaga: sai no celular duplicado, fica no computador e
// nas telas sem barra (ancora nao cobre conteudo).
check("sem faixa vaga no celular duplicado (pt-0)", app.includes('"bg-[#04122e] pt-0 md:pt-[60px] print:bg-white print:pt-0"'));
check("faixa reservada mantida onde ha ancora", app.includes('"bg-[#04122e] pt-[60px] print:bg-white print:pt-0"'));

// Barra inferior intacta: MIA no centro, so celular, openMia.
check("barra inferior intacta com MIA no centro", layout.includes('data-testid="button-mobile-mia"') && layout.includes("md:hidden") && layout.includes("onClick={openMia}"));
check("MIA fora so do admin", app.includes('location.startsWith("/admin")') && app.includes("{!isAdmin && <MiaDock"));

console.log(fail ? `\n${fail} FAIL` : "\nALL PASS");
process.exit(fail ? 1 : 0);

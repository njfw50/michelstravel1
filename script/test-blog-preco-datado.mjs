// Regressão vigia 21/dez/2026 08:03 EST: blog voltou a mostrar
// preço Lisboa US$235,15 sem data. Regra: preço sem base/data
// nunca aparece — ou com data verificada visível, ou fora
// (fail-closed). O Pulso do blog consome /api/flight-board.
import { readFileSync } from "node:fs";
let fail = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) fail++; };
const read = (p) => readFileSync(p, "utf8");

const routes = read("server/routes.ts");
check("quadro carimba verifiedAt", routes.includes("r.verifiedAt = verifiedAt"));
check("quadro carimba departureDate", routes.includes("r.departureDate = date"));
check("cache velho fail-closed 36h", routes.includes("36 * 60 * 60 * 1000") && routes.includes("fresh ? flightBoardCache.data : []"));

const blog = read("client/src/pages/BlogList.tsx");
check("blog exige base datada fresca", blog.includes("fareDated") && blog.includes("36 * 60 * 60 * 1000"));
check("blog exige departureDate", blog.includes("!!flight.departureDate"));
check("preco so entra com base", blog.includes("if (fareDated && newData[dest.id])"));
check("base visivel junto do preco", blog.includes('t("blog.fare_basis"'));

for (const lang of ["pt", "en", "es"]) {
  const d = JSON.parse(read(`client/src/locales/${lang}.json`));
  const v = d.blog?.fare_basis || "";
  check(`fare_basis ${lang} com rota/partida/verificado`, v.includes("{route}") && v.includes("{departure}") && v.includes("{verified}"));
}
check("gate pre-deploy roda esta regressao", read("script/gate-pre-deploy.mjs").includes("test-blog-preco-datado.mjs"));

// Item 5 do lote 22/dez/2026: capas corretas na origem (seed/SEO),
// sidebar fail-closed sem inventar preço.
import { existsSync } from "node:fs";
const cover = read("shared/blogCover.ts");
check("fonte unica de capas", cover.includes('BLOG_COVER_DISNEY = "/images/pacotes/orlando.jpg"') && cover.includes('BLOG_COVER_UNIVERSAL = "/images/blog/universal-globe.jpg"') && cover.includes('BLOG_COVER_ORLANDO = "/images/blog/orlando-coaster.jpg"'));
for (const f of ["client/public/images/pacotes/orlando.jpg", "client/public/images/blog/universal-globe.jpg", "client/public/images/blog/orlando-coaster.jpg"]) {
  check(`capa existe no repo: ${f}`, existsSync(f));
}
const seed = read("server/blogSeed.ts");
check("seed usa a fonte unica", seed.includes('from "@shared/blogCover"'));
check("sync nao reescreve createdAt", !seed.includes("set(values)") && seed.includes("diverged"));
check("lista usa a fonte unica", blog.includes('from "@shared/blogCover"') && !blog.includes("hero-globe"));
const post = read("client/src/pages/BlogPost.tsx");
check("artigo usa a fonte unica", post.includes('from "@shared/blogCover"') && !post.includes("hero-globe"));
const seo = read("server/seoHtml.ts");
check("SEO og:image = capa do tema", seo.includes("blogThemeCover") && seo.includes("imagePath"));
check("sidebar exige preco presente", blog.includes("flight.price != null"));
check("sidebar rejeita verificacao futura", blog.includes("fareAgeMs >= 0"));

if (fail) { console.error(`Blog preco datado: ${fail} falha(s)`); process.exit(1); }
console.log("Blog preco datado: ALL PASS");

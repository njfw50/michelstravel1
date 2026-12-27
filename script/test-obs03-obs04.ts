/** OBS-03 título duplicado + OBS-04 asset 404 sem HTML (17/dez/2026).
 * Rodar: npx tsx script/test-obs03-obs04.ts */
import { seoFullTitle } from "../client/src/lib/seo-title";
import { isMissingAssetPath } from "../server/static";

let passed = 0, failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}`, detail !== undefined ? JSON.stringify(detail) : ""); }
}

// OBS-03: sufixo uma vez só, nos 3 idiomas e nas variantes com apóstrofo.
check("titulo limpo ganha sufixo", seoFullTitle("Resultados da busca") === "Resultados da busca | Michels Travel");
check("titulo com sufixo nao duplica", seoFullTitle("Resultados da busca | Michels Travel") === "Resultados da busca | Michels Travel");
check("en nao duplica", seoFullTitle("Search results | Michels Travel") === "Search results | Michels Travel");
check("es nao duplica", seoFullTitle("Resultados de búsqueda | Michels Travel") === "Resultados de búsqueda | Michels Travel");
check("apostrofo nao duplica", seoFullTitle("Hotéis | Michel's Travel") === "Hotéis | Michels Travel");
check("sem titulo usa padrao", seoFullTitle(undefined).startsWith("Michels Travel | "));
check("marca no meio nao e cortada",
  seoFullTitle("Destinos | Michel's Travel — Brasil e Caribe") === "Destinos | Michel's Travel — Brasil e Caribe | Michels Travel");

// OBS-04: asset inexistente é 404 sem HTML; página não é asset.
check("/assets/* e asset", isMissingAssetPath("/assets/index-abc123.js"));
check("/assets sem barra e asset", isMissingAssetPath("/assets"));
check("extensao de arquivo e asset", isMissingAssetPath("/images/nao-existe.png") && isMissingAssetPath("/foo.css") && isMissingAssetPath("/sitemap.xml"));
check("pagina desconhecida nao e asset", !isMissingAssetPath("/pagina-que-nao-existe"));
check("rota conhecida nao e asset", !isMissingAssetPath("/search") && !isMissingAssetPath("/") && !isMissingAssetPath("/book/abc123"));
check("slug com ponto nao vira asset", !isMissingAssetPath("/blog/meu.post"));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

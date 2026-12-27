export const SEO_SITE_NAME = "Michels Travel";

/* OBS-03 (17/dez/2026): o sufixo da marca é anexado aqui, uma vez só.
 * Título que já vem com "| Michels Travel" (ou Michel's) no fim tem o
 * sufixo removido antes, p/ nunca sair duplicado em nenhuma página. */
export function seoFullTitle(title?: string): string {
  const clean = (title ?? "")
    .replace(/\s*[|—–-]\s*Michel'?s Travel(?=\s*[|—–-]|\s*$)/gi, "")
    .replace(/^Michel'?s Travel\s*[|—–-]\s*/i, "")
    .trim();
  return clean
    ? `${clean} | ${SEO_SITE_NAME}`
    : `${SEO_SITE_NAME} | Passagens aéreas com suporte profissional`;
}

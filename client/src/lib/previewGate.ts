/** Gate preview (lote "conserta tudo", 27/dez/2026): superfícies
 * internas/de teste só aparecem em hostname de preview
 * (workers.dev/localhost). O parâmetro ?painel=admin foi REMOVIDO —
 * ele expunha o fluxo de teste em produção para qualquer visitante
 * que digitasse a URL. Teste em produção, só atrás de /admin
 * autenticado. O nome da função fica (chamadores existentes). */
export function isPreviewOrAdminPanel(
  hostname?: string,
  // search mantido na assinatura p/ compatibilidade; ignorado.
  _search?: string,
): boolean {
  const h =
    hostname ??
    (typeof window !== "undefined" ? window.location.hostname : "");
  return (
    h.endsWith(".workers.dev") ||
    h === "localhost" ||
    h === "127.0.0.1"
  );
}

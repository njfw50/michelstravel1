/** Gate preview/admin (auditoria 15/dez/2026): superfícies internas/de
 * teste só aparecem em hostname de preview (workers.dev/localhost) ou
 * com ?painel=admin — nunca para o cliente em produção. Mesmo critério
 * de teste, agora compartilhado. Painel interno nunca em página
 * pública: só atrás de /admin autenticado (22/dez/2026). */
export function isPreviewOrAdminPanel(
  hostname?: string,
  search?: string,
): boolean {
  const h =
    hostname ??
    (typeof window !== "undefined" ? window.location.hostname : "");
  const q =
    search ?? (typeof window !== "undefined" ? window.location.search : "");
  return (
    h.endsWith(".workers.dev") ||
    h === "localhost" ||
    h === "127.0.0.1" ||
    new URLSearchParams(q).get("painel") === "admin"
  );
}

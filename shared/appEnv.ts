// Ambiente preview fail-closed (exigencia Leo 30/dez/2026, rota Neon
// 01/jan/2027): so e preview com APP_ENV=preview E host na allowlist
// do preview. Flag sozinha em producao/outro host nao vira preview, e
// host sozinho (header forjavel) tambem nao. Qualquer duvida = false.
const PREVIEW_HOSTS = new Set([
  "redesign-2027-fase0-michelstravel1.njfw50.workers.dev",
  "localhost",
  "127.0.0.1",
]);

export function isPreviewEnvironment(
  appEnv: string | undefined | null,
  host: string | undefined | null,
): boolean {
  if (appEnv !== "preview") return false;
  const h = String(host ?? "").split(",")[0].split(":")[0].trim().toLowerCase();
  return PREVIEW_HOSTS.has(h);
}

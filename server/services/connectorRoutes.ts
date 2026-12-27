// Conector Michel's Travel — rotas /api/connector/v1/* (ESQUELETO, não ligado em produção)
// Leitura apenas. Escrita/pagamento só no checkout do site. Preço só verificado/datado.
// Textos ao cliente: placeholders — cópia final é do Marcos, Marina aplica, Léo confere.
import { hasScope, verifyKey, RateLimiter, type ApiKeyRecord, type Scope } from "./connectorAuth.ts";

export interface ConnectorDeps {
  listKeys: () => Promise<ApiKeyRecord[]>;
  searchFlights: (q: URLSearchParams) => Promise<unknown>; // ligar na busca Duffel existente
  listPackages: () => Promise<unknown>; // ligar em packages.json com verifiedAt/fail-closed
  searchHotels: (q: URLSearchParams) => Promise<unknown>; // ligar em Duffel Stays
  listTrips: (ownerId: string) => Promise<unknown>; // filtrar SEMPRE pelo dono da chave
  getTrip: (ownerId: string, code: string) => Promise<unknown | null>; // outro dono = null (404)
  adminPending: () => Promise<unknown>; // fila MIA/escaladas (interno)
  mode: "test" | "live";
}

const limiter = new RateLimiter(60);

function json(status: number, body: unknown) {
  return { status, body };
}
function error(status: number, code: string) {
  // [Marcos] mensagem final ao cliente por código; aqui só o código estável.
  return json(status, { error: { code } });
}

async function authorize(req: { headers: Record<string, string | undefined> }, deps: ConnectorDeps, scope: Scope) {
  const auth = req.headers["authorization"];
  const presented = auth?.startsWith("Bearer ") ? auth.slice(7) : undefined;
  const record = verifyKey(presented, await deps.listKeys());
  if (!record) return { fail: error(401, "unauthorized") };
  if (!hasScope(record, scope)) return { fail: error(403, "insufficient_scope") };
  if (!limiter.allow(record.id)) return { fail: error(429, "rate_limited") };
  return { record };
}

/** Handler puro (sem framework) para testar isolado; Marina liga no Express do site no preview. */
export async function handleConnector(
  method: string,
  path: string,
  query: URLSearchParams,
  headers: Record<string, string | undefined>,
  deps: ConnectorDeps,
) {
  if (method !== "GET") return error(405, "read_only"); // fase 1-2: nenhuma escrita
  if (path === "/api/connector/v1/health") {
    return json(200, { ok: true, version: "v1", mode: deps.mode });
  }
  const routes: Record<string, { scope: Scope; run: (r: ApiKeyRecord) => Promise<unknown> }> = {
    "/api/connector/v1/search/flights": { scope: "read:search", run: () => deps.searchFlights(query) },
    "/api/connector/v1/packages": { scope: "read:search", run: () => deps.listPackages() },
    "/api/connector/v1/search/hotels": { scope: "read:search", run: () => deps.searchHotels(query) },
    "/api/connector/v1/my-trips": { scope: "read:trips", run: (r) => deps.listTrips(r.ownerId) },
    "/api/connector/v1/admin/pending": { scope: "admin:read", run: () => deps.adminPending() },
  };
  const tripMatch = path.match(/^\/api\/connector\/v1\/my-trips\/([A-Za-z0-9-]+)$/);
  if (tripMatch) {
    const a = await authorize({ headers }, deps, "read:trips");
    if (a.fail) return a.fail;
    const trip = await deps.getTrip(a.record!.ownerId, tripMatch[1]);
    return trip ? json(200, { mode: deps.mode, trip }) : error(404, "not_found");
  }
  const route = routes[path];
  if (!route) return error(404, "not_found");
  const a = await authorize({ headers }, deps, route.scope);
  if (a.fail) return a.fail;
  return json(200, { mode: deps.mode, data: await route.run(a.record!) });
}

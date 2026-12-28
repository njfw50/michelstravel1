/** Higiene de API (auditoria 15/dez/2026): /api/* desconhecida é 404
 * JSON e método errado em rota conhecida é 405 JSON — nunca o HTML
 * 200 do fallback SPA. Registrado depois de todas as rotas. */
import type { Express, Request, Response } from "express";

export interface KnownRoute { path: string; methods: string[] }

export function collectKnownRoutes(app: Express): KnownRoute[] {
  const stack: any[] = (app as any).router?.stack ?? (app as any)._router?.stack ?? [];
  const routes: KnownRoute[] = [];
  for (const layer of stack) {
    const route = layer?.route;
    if (!route?.path) continue;
    const paths = Array.isArray(route.path) ? route.path : [route.path];
    const methods = Object.keys(route.methods ?? {}).filter((m) => route.methods[m]);
    for (const path of paths) if (typeof path === "string") routes.push({ path, methods });
  }
  return routes;
}

function patternMatches(pattern: string, path: string): boolean {
  const p = pattern.split("/").filter(Boolean);
  const a = path.split("/").filter(Boolean);
  if (p.length !== a.length) return false;
  return p.every((seg, i) => seg.startsWith(":") || seg === a[i]);
}

/** 405 se o caminho existe com outro método; senão 404. */
export function apiFallbackDecision(
  routes: KnownRoute[], method: string, path: string,
): { status: 404 | 405; allow: string[] } {
  const allow = new Set<string>();
  for (const r of routes) {
    if (patternMatches(r.path, path)) r.methods.forEach((m) => allow.add(m.toUpperCase()));
  }
  if (allow.size && !allow.has(method.toUpperCase()))
    return { status: 405, allow: [...allow] };
  return { status: 404, allow: [] };
}

export function registerApiFallback(app: Express) {
  const routes = collectKnownRoutes(app);
  app.use("/api", (req: Request, res: Response) => {
    const path = `/api${req.path === "/" ? "" : req.path}`;
    const { status, allow } = apiFallbackDecision(routes, req.method, path);
    if (status === 405) res.setHeader("Allow", allow.join(", "));
    res.status(status).json({ error: status === 405 ? "Method not allowed" : "Not found", code: status === 405 ? "method_not_allowed" : "not_found" });
  });
}

import express, { type Express, type Request } from "express";
import fs from "fs";
import path from "path";
import { renderSeoHtml } from "./seoHtml";

/* OBS-04 residual (17/dez/2026): caminho de arquivo (/assets/* ou com
 * extensão de arquivo) que chegou ao fallback não existe no disco —
 * 404 sem HTML, nunca a SPA disfarçada de asset. Página desconhecida
 * segue 404 + HTML (NotFound) e rota conhecida 200. */
const FILE_EXT = /\.(?:js|mjs|cjs|css|map|json|png|jpe?g|gif|svg|ico|webp|avif|woff2?|ttf|eot|otf|txt|xml|pdf|mp4|webm|mp3|wav|zip|gz|webmanifest)$/i;
export function isMissingAssetPath(pathOnly: string): boolean {
  return pathOnly === "/assets" || pathOnly.startsWith("/assets/") || FILE_EXT.test(pathOnly);
}

export const SPA_ROUTE_SET = new Set([
    "/", "/voos", "/easy", "/senior", "/senior-assistance", "/mia", "/search", "/about",
    "/agencia-de-viagens-ironbound-newark",
    "/passagens-para-o-brasil-saindo-de-newark", "/blog", "/pacotes",
    "/hoteis", "/experiencias", "/universal", "/cruzeiros", "/destinos", "/seguranca",
    "/my-trips", "/help", "/terms", "/privacy", "/termos",
    "/privacidade", "/messages", "/profile", "/travel-guide",
    "/insurance", "/toolbox", "/visa-support", "/vip-services",
    "/assistance", "/checkout/success", "/checkout/cancel",
    "/admin", "/admin/live-chat", "/admin-app",
    "/apps/michels-travel", "/apps/michels-travel-senior",
  ]);

export function serveStatic(app: Express) {
  const distPath = path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  app.use(express.static(distPath, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".html")) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        res.setHeader("Pragma", "no-cache");
        res.setHeader("Expires", "0");
      } else if (filePath.match(/[-.][A-Za-z0-9_-]{8,}\.(js|css|png|jpe?g|gif|svg|webp|woff2?)$/)) {
        // Hash do Vite (index-CvmHKr1P.js): immutable de verdade.
        // A regra antiga exigia ".hash." e nunca casava — JS/CSS
        // revalidavam a cada visita (caro no hotspot do presidente).
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      } else if (filePath.endsWith(".js") || filePath.endsWith(".css")) {
        res.setHeader("Cache-Control", "no-cache, must-revalidate");
      } else if (filePath.match(/\.(png|jpg|jpeg|gif|svg|ico|webp|woff2?|ttf|eot)$/)) {
        res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=86400");
      } else {
        res.setHeader("Cache-Control", "no-cache, must-revalidate");
      }
    },
  }));

  // Rota inexistente: 404 real (auditoria 15/dez/2026), servindo o
  // mesmo HTML para a SPA mostrar a página NotFound. Só caminhos fora
  // das rotas registradas em client/src/App.tsx (+ /apps/* do SEO).
  const SPA_ROUTES = SPA_ROUTE_SET;
  const SPA_PREFIXES = ["/book/", "/blog/", "/eticket/", "/recibo/", "/live/"];
  app.use("/{*path}", (req, res) => {
    const rawPath = (req.originalUrl || req.path).split("?")[0];
    const pathOnly = rawPath.length > 1 && rawPath.endsWith("/") ? rawPath.slice(0, -1) : rawPath;
    const known = SPA_ROUTES.has(pathOnly) || SPA_PREFIXES.some((p) => pathOnly.startsWith(p));
    if (!known && isMissingAssetPath(pathOnly)) {
      res.status(404).set({ "Content-Type": "text/plain" }).end("Not Found");
      return;
    }
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    // Painel encapsulado: fora de índice de busca, sem anunciar no robots.
    if (pathOnly === "/admin" || pathOnly.startsWith("/admin/") || pathOnly === "/admin-app") {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
    }
    const htmlPath = path.resolve(distPath, "index.html");
    let html = fs.readFileSync(htmlPath, "utf-8");
    html = renderSeoHtml(html, req);
    res.status(known ? 200 : 404).set({ "Content-Type": "text/html" }).end(html);
  });
}

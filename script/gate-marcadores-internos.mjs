#!/usr/bin/env node
// Gate pré-deploy (ordem presidente 19/dez/2026; ampliado 22/dez/2026,
// Código Canônico item 3): marcador interno NUNCA aparece pro cliente —
// nem em produção nem no preview (preview é link compartilhável, não é
// autenticação; painel interno só atrás de /admin autenticado).
// Varre o bundle publicado (dist/public) e FALHA (exit 1) se achar texto
// interno renderizável: setor/dot de intercalação, painel MIA Fase 2,
// habilidades 101-200, Banco Vivo, [MARCOS]/[LEO], TODO/FIXME visível,
// placeholder/lorem e promessa de "preços ao vivo" sem base (preço honesto
// é o reconfirmado para as datas do cliente, antes de fechar).
// Padrões são frases específicas: o bundle único também carrega o /admin
// (ex.: "Dot de IA" interno autenticado) e texto legal (DOT = Departamento
// de Transportes dos EUA), que NÃO podem dar falso positivo.
// Uso: node script/gate-marcadores-internos.mjs [dir]  (default dist/public)
// Prova: node script/test-gate-marcadores-internos.mjs
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const root = process.argv[2] || "dist/public";
const patterns = [
  // marcadores de revisão / rascunho
  /\[MARCOS\]/, /\[LEO\]/, /\bTODO\b/, /\bFIXME\b/, /lorem ipsum/i, /njfw50/i,
  /(?<!data-)\[placeholder\]/i,
  // setor/dot interno (botão DOT, responsável do setor, intercalação)
  /Setor (Pacotes|Busca|Hotéis|Hoteis)/i,
  /(Packages|Search & Results) sector/i,
  /Sector (Paquetes|Búsqueda)/i,
  /respons[áa]vel do setor/i, /sector owner/i, /responsable del sector/i,
  /(neste|en este) setor|in this sector/i,
  /intercala[çc][ãa]o|intercalation|intercalaci[óo]n/i,
  /data-dot-owner/, /"Dot"/,
  // painel interno MIA / codinomes internos
  /MIA Fase 2/, /\bFase 2\b/, /habilidades 101/i, /Banco Vivo/i,
  /cadastro\s*(→|->)\s*disparo/i, /Textos finais pendentes/i,
  /mia-fase2-panel/, /provedor pendente/i,
  // fornecedor/teste nomeado pro cliente (white-label)
  /modo teste Duffel/i, /Duffel Test Hotel/i,
  // promessa "preços ao vivo" sem base (pt/en/es)
  /pre[çc]os? ao vivo/i, /tarifas ao vivo/i, /busca ao vivo/i,
  /confirmad[oa] ao vivo/i, /compare ao vivo/i, /voos? ao vivo/i,
  /live (prices?|fares?|search)/i, /price live/i, /confirmed live/i,
  /compare live/i, /flights? live/i,
  /precios? en vivo/i, /b[úu]squeda en vivo/i, /confirmado en vivo/i,
  /compara en vivo/i, /vuelos en vivo/i,
  // voos "em tempo real" (mesma promessa, outra roupa)
  /voos em tempo real/i, /flights in real time/i, /vuelos en tiempo real/i,
];
const exts = new Set([".js", ".css", ".html", ".json"]);
let hits = 0, files = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (exts.has(extname(p))) {
      files++;
      const text = readFileSync(p, "utf8");
      for (const re of patterns) {
        // flags do padrão preservadas: TODO/FIXME/"Dot" são maiúsculos de
        // propósito ("todo" é espanhol; "dot" é indicador de gráfico).
        const m = text.match(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"));
        if (m) { hits += m.length; console.error(`GATE FALHOU: ${m.length}x ${re} em ${p}`); }
      }
    }
  }
}
walk(root);
if (hits) { console.error(`Gate marcadores internos: ${hits} ocorrência(s) — deploy BLOQUEADO.`); process.exit(1); }
console.log(`Gate marcadores internos: OK (${files} arquivos varridos em ${root}, zero marcador visível).`);

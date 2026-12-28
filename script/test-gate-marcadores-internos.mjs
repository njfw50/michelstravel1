#!/usr/bin/env node
// Prova do gate de texto interno (Código Canônico item 3, 22/dez/2026):
// bundle temporário limpo passa; cada marcador interno injetado bloqueia;
// texto legítimo (DOT legal, Dot de IA do /admin, confirmar) NÃO bloqueia.
// Rodar: node script/test-gate-marcadores-internos.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "gate-marcadores-"));
let passed = 0, failed = 0;
function runGate(content) {
  writeFileSync(join(dir, "bundle.js"), content);
  try {
    execFileSync("node", ["script/gate-marcadores-internos.mjs", dir], { stdio: "pipe" });
    return 0;
  } catch (e) { return e.status ?? 1; }
}
function check(name, content, expectExit) {
  const got = runGate(content);
  if (got === expectExit) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}: exit ${got}, esperado ${expectExit}`); }
}

const legit = `const a="Preço reconfirmado para as suas datas, antes de fechar.";
const b="regra do Departamento de Transportes dos EUA (DOT)"; const c="Dot de IA · copiloto";
const d="Confirmar reserva"; const e="setor de aviação";`;
check("bundle limpo passa", legit, 0);

const markers = [
  "SETOR PACOTES", "RESPONSÁVEL DO SETOR: CONFIRMAR",
  "Dot liga/desliga entra na fase de intercalação",
  '"Dot"', "MIA Fase 2", "habilidades 101–200", "Banco Vivo",
  "cadastro→disparo", "[MARCOS]", "[LEO]", "TODO visível", "FIXME",
  "preços ao vivo", "busca ao vivo", "live prices", "precio en vivo",
  "voos em tempo real", "modo teste Duffel", "Textos finais pendentes do Marcos",
];
for (const m of markers) check(`bloqueia: ${m}`, m === '"Dot"' ? `${legit}\nconst x="Dot";` : `${legit}\nconst x=${JSON.stringify(m)};`, 1);

rmSync(dir, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

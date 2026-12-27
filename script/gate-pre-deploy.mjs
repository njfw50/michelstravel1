#!/usr/bin/env node
// Gate pre-deploy unico (aprovado presidente 19/dez/2026, Codigo Canonico):
// 1) marcadores internos no bundle; 2) orcamento de tamanho do dist e,
// se uma imagem docker for passada, layers/tamanho da imagem (squash/base
// limpa — nunca empilhar dist); 3) smoke das rotas-chave (SMOKE_URL) ou
// presenca/sintaxe do bundle do servidor. Qualquer falha = exit 1, sem deploy.
// Uso: node script/gate-pre-deploy.mjs [imagem-docker]
import { execSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
let fail = 0;
try { execSync("node script/test-retiro-terra-santa.mjs", { stdio: "inherit" }); }
catch { fail++; console.error("GATE: Retiro Terra Santa fora da janela ordenada"); }
try { execSync("npx tsx script/test-manifesto-preco.ts", { stdio: "inherit" }); }
catch { fail++; console.error("GATE: preco de vitrine sem manifesto/gate quebrado"); }
try { execSync("node script/test-blog-preco-datado.mjs", { stdio: "inherit" }); }
catch { fail++; console.error("GATE: blog com preco sem data"); }
try { execSync("node script/test-telas-vizinhas-estilo.mjs", { stdio: "inherit" }); }
catch { fail++; console.error("GATE: telas vizinhas fora do estilo unico"); }
try { execSync("node script/test-mia-confirmacao-status.mjs", { stdio: "inherit" }); }
catch { fail++; console.error("GATE: MIA afirmando pagamento/emissao sem status real"); }
try { execSync("node script/test-mia-memoria-cliente.mjs", { stdio: "inherit" }); }
catch { fail++; console.error("GATE: memoria do cliente da MIA quebrada ou vazando dado sensivel"); }
try { execSync("node script/test-portao-entrada-passo4.mjs", { stdio: "inherit" }); }
catch { fail++; console.error("GATE: passo 4 sem portao de entrada/cadastro"); }
try { execSync("node script/test-mia-sem-duplicar-celular.mjs", { stdio: "inherit" }); }
catch { fail++; console.error("GATE: MIA duplicada/faixa vaga no celular"); }
try { execSync("npx tsx script/test-vigia-20261221-1003.ts", { stdio: "inherit" }); }
catch { fail++; console.error("GATE: defeitos vigia 21/dez 10:03 de volta"); }
try { execSync("node script/test-gate-marcadores-internos.mjs", { stdio: "inherit" }); }
catch { fail++; console.error("GATE: prova do gate de marcadores internos FALHOU"); }
try { execSync("node script/gate-marcadores-internos.mjs dist/public", { stdio: "inherit" }); }
catch { fail++; console.error("GATE: marcadores internos FALHOU"); }
function size(dir) { let t = 0; for (const n of readdirSync(dir)) { const p = join(dir, n); const st = statSync(p); t += st.isDirectory() ? size(p) : st.size; } return t; }
if (!existsSync("dist/public/index.html") || !existsSync("dist/index.cjs")) { fail++; console.error("GATE: dist incompleto (build antes do deploy)"); }
else {
  const mb = size("dist") / 1048576;
  console.log(`GATE: dist ${mb.toFixed(1)}MB (orcamento 300MB)`);
  if (mb > 300) { fail++; console.error("GATE: dist acima do orcamento — nao empilhar"); }
  try { execSync("node --check dist/index.cjs", { stdio: "pipe" }); console.log("GATE: sintaxe servidor OK"); }
  catch { fail++; console.error("GATE: dist/index.cjs com erro de sintaxe"); }
}
const image = process.argv[2];
if (image) {
  try {
    const out = execSync(`docker image inspect ${image} --format '{{.Size}} {{len .RootFS.Layers}}'`, { encoding: "utf8" }).trim().split(/\s+/);
    const [bytes, layers] = [Number(out[0]), Number(out[1])];
    console.log(`GATE: imagem ${image} ${(bytes/1048576).toFixed(0)}MB, ${layers} layers (orcamento 900MB / 15 layers)`);
    if (bytes > 900*1048576 || layers > 15) { fail++; console.error("GATE: imagem fora do orcamento — squash/base limpa obrigatorio"); }
  } catch { fail++; console.error(`GATE: nao consegui inspecionar imagem ${image}`); }
}
const smoke = process.env.SMOKE_URL;
if (smoke) {
  for (const route of ["/", "/pacotes", "/cruzeiros", "/universal", "/my-trips"]) {
    try {
      const r = await fetch(smoke.replace(/\/$/, "") + route, { signal: AbortSignal.timeout(15000) });
      console.log(`GATE smoke ${route}: ${r.status}`);
      if (r.status !== 200) fail++;
    } catch (e) { fail++; console.error(`GATE smoke ${route}: ${e.message}`); }
  }
}
if (fail) { console.error(`Gate pre-deploy: ${fail} falha(s) — deploy BLOQUEADO.`); process.exit(1); }
console.log("Gate pre-deploy unico: OK.");

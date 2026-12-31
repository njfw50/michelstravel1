// Trava preview Nuitee — registro EXTERNO ao commit (E3: arquivo não contém hash do próprio commit).
// Uso: MT_LOTE_MANIFEST=/caminho/manifest.json node script/deploy-preview.mjs --check
// Manifest: {branch, commitLote, hostnamePreviewEsperado, producaoAntes:{versao, lidoEmISO}, baseWrangler, aprovadoPor}
// Recusa (exit 2) sem manifest, branch errada, HEAD!=commitLote, hostname divergente,
// producaoAntes >30min, diff no bloco de produção do wrangler.jsonc vs baseWrangler.
// Nunca faz deploy/push: só valida e imprime o alvo.
import {execSync} from "node:child_process"; import {readFileSync} from "node:fs";
const fail=m=>{console.error("RECUSA:",m);process.exit(2)};
const path=process.env.MT_LOTE_MANIFEST; if(!path) fail("manifest externo ausente (MT_LOTE_MANIFEST)");
let m; try{m=JSON.parse(readFileSync(path,"utf8"))}catch{fail("manifest ilegível")}
for(const k of ["branch","commitLote","hostnamePreviewEsperado","producaoAntes","baseWrangler","aprovadoPor"]) if(!m[k]) fail("campo ausente: "+k);
const git=c=>execSync("git "+c,{encoding:"utf8"}).trim();
if(git("branch --show-current")!==m.branch) fail("branch divergente");
if(!git("rev-parse HEAD").startsWith(m.commitLote)) fail("HEAD != commitLote do manifest");
const host=s=>{try{return new URL(s.includes("://")?s:"https://"+s).hostname}catch{return s}};
const wr=readFileSync("wrangler.jsonc","utf8");
const appUrl=(wr.match(/"APP_URL"\s*:\s*"([^"]+)"/g)||[]).map(x=>x.split('"')[3]);
if(!appUrl.some(u=>host(u)===host(m.hostnamePreviewEsperado))) fail("hostname preview divergente de APP_URL");
const idade=(Date.now()-Date.parse(m.producaoAntes.lidoEmISO||""))/60000;
if(!(idade>=0&&idade<=30)) fail("producaoAntes fora da janela de 30min");
let diff=""; try{diff=git(`diff ${m.baseWrangler} -- wrangler.jsonc`)}catch{fail("baseWrangler inválida")}
if(/^[+-].*(michelstravel\.com|MichelsTravelContainerV2|michelstravel1-v2)/m.test(diff)) fail("diff toca bloco de produção do wrangler.jsonc");
console.log("OK alvo preview:",host(m.hostnamePreviewEsperado),"commit",m.commitLote,"aprovadoPor",m.aprovadoPor,"— nenhum deploy executado");

import { miaMemorySave, miaMemoryForget, miaMemoryUsable, miaBancoVivoFresh, miaDispatchEligible, MIA_ABILITIES_101_200 } from "../server/services/miaFase2";
import { miaSemanticTurn } from "../server/services/miaSemantic";
let p=0,f=0; const c=(n:string,ok:boolean,d?:unknown)=>{ok?p++:f++;console.log(ok?"ok  ":"FAIL",n,ok?"":JSON.stringify(d))};
const NOW=new Date("2026-12-14T17:00:00Z");
// regressão verbatim presidente
const r=miaSemanticTurn("Eu vou saindo de Newark um voo so de ida pra chegar no Rio de Janeiro e vou pra curitiba dois dias depois a saida aqui de newark vai ser dia 25 de dezembro um adulto com 1 mala uma cary a uma mochila",null,{now:new Date("2026-12-13T15:00:00Z")}).decision;
c("verbatim multi-trecho EWR-RIO-CWB", JSON.stringify(r).includes("EWR")&&JSON.stringify(r).includes("CWB")&&r.state.tripType==="one-way",r.state);
// memória
c("sem consentimento não salva", !miaMemorySave({consent:false},{homeAirport:"EWR"},NOW).saved);
const m=miaMemorySave({consent:true,expiresAt:"2027-01-01"},{homeAirport:"EWR",language:"pt"},NOW);
c("com consentimento salva", m.saved&&m.memory.homeAirport==="EWR");
c("sensível descartado", !(miaMemorySave({consent:true},{homeAirport:"cartao 1234"} as any,NOW).memory as any).homeAirport);
c("expirada não usável", !miaMemoryUsable({consent:true,expiresAt:"2026-01-01"},NOW));
c("forget apaga", !miaMemoryForget(m.memory).consent);
// banco vivo
const fresh={destination:"Rio",priceUsd:695,verifiedAt:"2026-12-14T10:00:00Z",internalLink:"/search"};
c("preço fresco 36h", miaBancoVivoFresh(fresh,NOW));
c("preço velho bloqueado", !miaBancoVivoFresh({...fresh,verifiedAt:"2026-12-10T10:00:00Z"},NOW));
c("link externo bloqueado", !miaBancoVivoFresh({...fresh,internalLink:"https://x.com"},NOW));
c("sem preço bloqueado", !miaBancoVivoFresh({...fresh,priceUsd:undefined},NOW));
// disparo
const sub={email:"a@b.com",destination:"Rio",consent:true};
const e=miaDispatchEligible(sub,fresh,new Set(),NOW);
c("disparo elegível", e.eligible);
c("dedupe bloqueia", !miaDispatchEligible(sub,fresh,new Set([e.key!]),NOW).eligible);
c("sem consentimento bloqueia", !miaDispatchEligible({...sub,consent:false},fresh,new Set(),NOW).eligible);
c("descadastro bloqueia", !miaDispatchEligible({...sub,unsubscribed:true},fresh,new Set(),NOW).eligible);
c("destino diferente bloqueia", !miaDispatchEligible({...sub,destination:"Lisboa"},fresh,new Set(),NOW).eligible);
// habilidades
c("100 habilidades 101-200", MIA_ABILITIES_101_200.length===100&&MIA_ABILITIES_101_200[0].id===101&&MIA_ABILITIES_101_200[99].id===200);
c("estados honestos", MIA_ABILITIES_101_200.some(a=>a.status==="pending_marcos_text")&&MIA_ABILITIES_101_200.some(a=>a.status==="implemented_isolated"));
console.log(`\n${p} passed, ${f} failed`); if(f)process.exit(1);

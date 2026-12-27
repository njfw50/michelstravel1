/**
 * Regressão — defeito produção 13/dez/2026 /destinos: cliente escreveu
 * "BRASIL", dot escalou pra humano. País/cidade = sugestão MIA com
 * link interno; humano só se pedido; preço datado BV intacto.
 * Rodar: npx tsx script/test-mia-sector-dot.ts
 */
import { miaBancoVivoReply, miaDestinationReply } from "../server/services/miaEngine";

let passed = 0, failed = 0;
function check(name: string, cond: boolean, detail?: unknown) {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}`, detail !== undefined ? JSON.stringify(detail) : ""); }
}
const noHuman = (s: string | null) => !!s && !/humano|whatsapp|862/i.test(s);

const brasil = miaBancoVivoReply("BRASIL");
check("BRASIL -> cidades + link interno, sem humano", noHuman(brasil) && brasil!.includes("Rio de Janeiro") && brasil!.includes("destination=GIG") && brasil!.includes("/destinos"), brasil);
const brasilFrase = miaBancoVivoReply("Quero viajar para o Brasil em março");
check("Brasil frase -> sugestões", noHuman(brasilFrase) && brasilFrase!.includes("São Paulo"), brasilFrase);
const brazilEn = miaBancoVivoReply("Brazil");
check("Brazil EN -> suggestions EN", noHuman(brazilEn) && /Great choice/.test(brazilEn!), brazilEn);
const portugal = miaBancoVivoReply("Portugal");
check("Portugal -> Lisboa/Porto", noHuman(portugal) && portugal!.includes("Lisboa") && portugal!.includes("destination=OPO"), portugal);
const rio = miaBancoVivoReply("Rio de Janeiro");
check("Cidade Rio -> confirma + datas + link", noHuman(rio) && rio!.includes("destination=GIG"), rio);
const orlando = miaBancoVivoReply("Quero ir pra Orlando");
check("Orlando -> confirma + link", noHuman(orlando) && orlando!.includes("destination=MCO"), orlando);
// Frescor 36h (auditoria 15/dez/2026): fresco cita, vencido não.
const precoRio = miaBancoVivoReply("Quanto custa Newark pro Rio?", { now: new Date("2026-12-12T12:00:00Z") });
check("Preço Rio fresco -> BV datado intacto US$770", !!precoRio && precoRio.includes("US$ 770"), precoRio);
const precoRioStale = miaBancoVivoReply("Quanto custa Newark pro Rio?", { now: new Date("2026-12-15T12:00:00Z") });
check("Preço Rio vencido -> sem número", !!precoRioStale && !/US\$/.test(precoRioStale), precoRioStale);
const precoBrasil = miaBancoVivoReply("Quanto custa passagem pro Brasil?");
check("Preço Brasil país -> cidades sem número inventado", noHuman(precoBrasil) && !/US\$|R\$/.test(precoBrasil!) && precoBrasil!.includes("Rio"), precoBrasil);
const humano = miaBancoVivoReply("Quero falar com um humano");
check("Humano pedido -> WhatsApp uma vez", !!humano && humano.includes("(862) 350-1161"), humano);
const outro = miaDestinationReply("Qual o horário de funcionamento?");
check("Assunto fora -> null (LLM/KB)", outro === null, outro);

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);

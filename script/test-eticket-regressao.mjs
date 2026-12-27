// Regressão 21/dez/2026 — MT-47V4BL/MT-JALLHM: reserva confirmada e
// emitida, mas /eticket caía no ErrorBoundary ("nada foi cobrado")
// porque useState/useEffect vinham DEPOIS dos returns condicionais.
import { readFileSync } from "node:fs";
let fail = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) fail++; };

const src = readFileSync("client/src/pages/ETicket.tsx", "utf8");
const firstReturn = src.indexOf("if (isLoading)");
const lastHook = Math.max(src.lastIndexOf("useState"), src.lastIndexOf("useEffect"), src.lastIndexOf("useQuery"));
check("hooks antes de qualquer return condicional", lastHook > -1 && lastHook < firstReturn);
check("lookup com encodeURIComponent", src.includes("encodeURIComponent(reference"));
check("sem frase 'nada foi cobrado' na pagina", !src.includes("nada foi cobrado"));
// Foto do presidente 21/dez/2026 01:07: botão branco vazio, número
// falso "1", logo em caixinha, tela desconectada da jornada.
check("botao imprimir com cor de texto explicita", /btn-eticket-print[\s\S]{0,200}text-\[#0a1f4d\]/.test(src));
check("numero de bilhete so real (10+ digitos)", src.includes("realTicketNumbers") && src.includes("\\d{10,}"));
check("sem numero falso: estado emitido usa localizador", src.includes("issued_use_locator"));
check("progresso da jornada passo 7", src.includes("JourneyHeader step={7}") || src.includes("JourneyProgress current={7}"));
check("MIA dentro do fluxo", src.includes("card-mia-eticket"));
check("logo integral grande sem caixinha", src.includes("h-28 w-28") && !/logo-3d-2027[^>]*rounded/.test(src));
check("codigo MT separado do PNR da companhia", src.includes("agency_code") && src.includes("airline_locator") && src.includes("text-airline-pnr"));
check("sem mistura PT/EN solta (Passenger/Flight Details/Origin)", !/\(Passenger\)|\(Flight Details\)|> Origin<|> Destination</.test(src));
const acc = readFileSync("server/services/accountAccess.ts", "utf8");
check("servidor nao entrega numero falso no lookup", acc.includes("ticketNumber") && acc.includes("\\d{10,}"));

for (const lang of ["pt", "en", "es"]) {
  const loc = JSON.parse(readFileSync(`client/src/locales/${lang}.json`, "utf8"));
  const desc = loc.error_boundary?.desc || "";
  check(`error_boundary ${lang} nunca afirma nao-cobranca`, !/nada foi cobrado|no se le cobró|nothing was charged/i.test(desc) && desc.includes("(862) 350-1161"));
}


// Imprimir = PDF, um so botao (ordem presidente 21/dez/2026 02:21).
check("um so botao imprimir/PDF no bilhete", (src.match(/window\.print/g)||[]).length===1 && !src.includes("btn-eticket-pdf"));
const receiptSrc = readFileSync("client/src/pages/Receipt.tsx", "utf8");
check("recibo um so botao imprimir/PDF", (receiptSrc.match(/window\.print/g)||[]).length===1);

// Impresso proprio (ordem presidente 21/dez/2026 02:13): documento de
// papel, nao copia da tela; pagina toda aproveitada, tudo informado.
const printSrc = readFileSync("client/src/components/ETicketPrint.tsx", "utf8");
const printCss = readFileSync("client/src/styles/eticket-print.css", "utf8");
check("tela some no papel, documento proprio imprime", src.includes("print:hidden") && src.includes("<ETicketPrint"));
check("documento escondido na tela, visivel no papel", printCss.includes(".eticket-print { display: none; }") && printCss.includes("@media print"));
check("folha Letter pagina toda sem vazio", printCss.includes("size: Letter") && printCss.includes("min-height: 258mm"));
check("logo oficial integral no documento", printSrc.includes("/logo-3d-2027.png") && printCss.includes(".etp-logo"));
check("MT + localizador em destaque no papel", printSrc.includes("etp-code--pnr") && printSrc.includes("agency_code"));
check("itinerario completo com conexoes e terminais", printSrc.includes("print_itinerary") && printSrc.includes("print_layover") && printSrc.includes("originTerminal"));
check("bagagem real ou confirmar, nunca inventada", printSrc.includes("print_not_included") && printSrc.includes("print_baggage_confirm"));
check("tarifa itemizada fecha na soma", printSrc.includes("print_fare_base") && printSrc.includes("print_agency_service") && printSrc.includes("total - base - tax - extrasTotal"));
check("politicas e recomendacoes no papel", printSrc.includes("fare_rules") && printSrc.includes("before_travel") && printSrc.includes("important_info"));
check("QR real My Trips so com URL da companhia", printSrc.includes("manageUrl && qrDataUrl"));
check("sem numero inventado no papel", printSrc.includes("ticketNumbers.length") && printSrc.includes("issued_use_locator"));
for (const lang of ["pt", "en", "es"]) {
  const loc = JSON.parse(readFileSync(`client/src/locales/${lang}.json`, "utf8"));
  const keys = Object.keys(loc.eticket || {}).filter((k) => k.startsWith("print_"));
  check(`textos impresso ${lang} completos (30)`, keys.length === 30);
}

// Presidente 21/dez/2026 09:08 (celular, passo 7): segundo voo cortado
// em "detalhes do voo" — letra grande demais p/ a largura. Correcao SO
// nesta div no celular; sm+ e o resto do bilhete intocados (tradicao).
const fdStart = src.indexOf('data-testid="card-flight-details"');
const fdEnd = src.indexOf('fare_rules', fdStart);
const fd = src.slice(fdStart, fdEnd);
check("detalhes do voo identificados p/ regressao", fdStart > -1 && fdEnd > fdStart);
check("codigo aeroporto menor no celular, 4xl so sm+", (fd.match(/text-\[22px\][^"]*sm:text-4xl/g) || []).length === 2 && !/className="text-4xl/.test(fd));
check("cidade/aeroporto/data menores e quebrando linha no celular", fd.includes("text-xs leading-snug break-words sm:text-sm") && fd.includes("text-[11px] leading-snug break-words sm:text-xs") && (fd.match(/text-\[11px\] leading-snug sm:text-base/g) || []).length === 2);
check("sem nowrap nem linha fixa larga cortando no celular", !fd.includes("whitespace-nowrap") && !fd.includes("w-24") && fd.includes("w-10 sm:w-36"));
check("colunas encolhem sem overflow horizontal (min-w-0)", (fd.match(/min-w-0 flex-1/g) || []).length === 2 && fd.includes("min-w-0 shrink"));
check("resto do bilhete intocado (logo/titulo/PNR nos tamanhos de antes)", src.includes("h-28 w-28 sm:h-32 sm:w-32") && src.includes('text-3xl font-black tracking-wide text-white">Michel') && src.includes("text-3xl font-black tracking-[0.2em]"));
const confirmSrc = readFileSync("client/src/pages/CheckoutSuccess.tsx", "utf8");
check("confirmacao vizinha intacta (SegmentCard letra pequena)", confirmSrc.includes('className="text-lg font-bold text-gray-900">{formatTime(segment.departureTime)}'));
const tripsSrc = readFileSync("client/src/pages/MyTrips.tsx", "utf8");
check("Minhas Reservas vizinha intacta (itinerario text-sm)", tripsSrc.includes('className="text-sm">') && tripsSrc.includes("Voo de Ida"));

// Casos reais: lookup publico das duas reservas confirmadas/emitidas.
for (const ref of ["MT-47V4BL", "MT-JALLHM"]) {
  try {
    const r = await fetch(`https://michelstravel.com/api/bookings/lookup?reference=${ref}&email=${encodeURIComponent("michelstravelus@gmail.com")}`);
    const d = await r.json();
    check(`${ref} lookup 200 confirmed/issued com PNR`, r.status === 200 && d.status === "confirmed" && d.ticketStatus === "issued" && !!d.duffelBookingReference);
    const page = await fetch(`https://michelstravel.com/eticket/${ref}?email=${encodeURIComponent("michelstravelus@gmail.com")}`);
    check(`${ref} /eticket HTTP 200`, page.status === 200);
  } catch (e) { check(`${ref} lookup`, false); }
}
process.exit(fail ? 1 : 0);

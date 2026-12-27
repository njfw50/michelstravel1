import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { buildWhatsAppHref, buildWhatsAppMessage } from "@/lib/contact";

/* Senior Assistance — Fase 0 (aprovada pelo presidente 27/dez/2026).
   A Mia conduz visível, uma pergunta por cartão, letras grandes e alto
   contraste, até a escolha do voo. Para ANTES de documento/cartão.
   Busca real do site (/api/flights/search); sem oferta real, fail-closed
   "a reconfirmar" — nenhum preço inventado. Jornada normal intacta. */

type Lang = "pt" | "en" | "es";
type Step = "consent" | "origin" | "destination" | "dates" | "passengers" | "searching" | "offers" | "chosen" | "error";
type Place = { iataCode: string; cityName?: string; name?: string };

const T: Record<Lang, Record<string, string>> = {
  pt: {
    title: "Senior Assistance", mia: "Olá, eu sou a Mia. Eu conduzo tudo com você, um passo de cada vez. Você vê cada passo e pode parar quando quiser.",
    consentQ: "Posso ajudar você a procurar seu voo?", consentBody: "Eu faço as perguntas, procuro os voos e explico as opções. Documento e cartão são só seus, no final, com a sua confirmação. Nada é cobrado sem você aprovar.",
    agree: "Sim, pode me ajudar", callMichel: "Chamar o Michel no WhatsApp", back: "Voltar", next: "Continuar",
    originQ: "De onde você vai sair?", destQ: "Para onde você quer ir?", typeCity: "Escreva a cidade ou o aeroporto",
    datesQ: "Quando você quer viajar?", depart: "Dia da ida", returnD: "Dia da volta (se tiver)", oneWay: "Só ida, sem volta",
    paxQ: "Quantas pessoas vão viajar?", adult: "pessoa", adults: "pessoas", search: "Procurar meus voos",
    searching: "Estou procurando os voos para você. Um instante…",
    offersQ: "Achei estas opções. Toque na que você gostar:", perPerson: "por pessoa", total: "total", stops: "parada(s)", nonstop: "direto, sem parada",
    noOffers: "Não achei voo confirmado para essas datas agora. O preço fica a reconfirmar com o Michel — ele procura para você sem compromisso.",
    error: "Não consegui consultar os voos agora. Nada foi cobrado. Tente de novo ou fale com o Michel.",
    chosenQ: "Ótima escolha. Aqui eu paro.", chosenBody: "Para continuar, você entra na sua conta e confirma documento e pagamento na tela segura — eu nunca peço seu cartão aqui. Se preferir, o Michel termina com você no WhatsApp.",
    google: "Continuar com Google", reconfirm: "Preço a reconfirmar", step: "Passo",
  },
  en: {
    title: "Senior Assistance", mia: "Hello, I'm Mia. I'll walk with you through everything, one step at a time. You see every step and can stop whenever you like.",
    consentQ: "May I help you find your flight?", consentBody: "I ask the questions, search the flights and explain the options. Your documents and card stay yours, at the end, with your confirmation. Nothing is charged without your approval.",
    agree: "Yes, please help me", callMichel: "Message Michel on WhatsApp", back: "Back", next: "Continue",
    originQ: "Where are you leaving from?", destQ: "Where do you want to go?", typeCity: "Type the city or airport",
    datesQ: "When do you want to travel?", depart: "Departure day", returnD: "Return day (if any)", oneWay: "One way, no return",
    paxQ: "How many people are travelling?", adult: "person", adults: "people", search: "Search my flights",
    searching: "I'm searching flights for you. One moment…",
    offersQ: "I found these options. Tap the one you like:", perPerson: "per person", total: "total", stops: "stop(s)", nonstop: "nonstop",
    noOffers: "I couldn't confirm a flight for those dates right now. The price is to be reconfirmed with Michel — he'll search for you with no obligation.",
    error: "I couldn't check flights right now. Nothing was charged. Please try again or talk to Michel.",
    chosenQ: "Great choice. This is where I stop.", chosenBody: "To continue, you sign in and confirm documents and payment on the secure screen — I never ask for your card here. If you prefer, Michel finishes it with you on WhatsApp.",
    google: "Continue with Google", reconfirm: "Price to be reconfirmed", step: "Step",
  },
  es: {
    title: "Senior Assistance", mia: "Hola, soy Mia. Le acompaño en todo, un paso a la vez. Usted ve cada paso y puede parar cuando quiera.",
    consentQ: "¿Puedo ayudarle a buscar su vuelo?", consentBody: "Yo hago las preguntas, busco los vuelos y explico las opciones. Su documento y su tarjeta son solo suyos, al final, con su confirmación. Nada se cobra sin su aprobación.",
    agree: "Sí, ayúdeme", callMichel: "Hablar con Michel por WhatsApp", back: "Volver", next: "Continuar",
    originQ: "¿Desde dónde sale?", destQ: "¿A dónde quiere ir?", typeCity: "Escriba la ciudad o el aeropuerto",
    datesQ: "¿Cuándo quiere viajar?", depart: "Día de ida", returnD: "Día de vuelta (si hay)", oneWay: "Solo ida, sin vuelta",
    paxQ: "¿Cuántas personas viajan?", adult: "persona", adults: "personas", search: "Buscar mis vuelos",
    searching: "Estoy buscando vuelos para usted. Un momento…",
    offersQ: "Encontré estas opciones. Toque la que le guste:", perPerson: "por persona", total: "total", stops: "escala(s)", nonstop: "directo, sin escalas",
    noOffers: "No pude confirmar un vuelo para esas fechas ahora. El precio queda por reconfirmar con Michel — él busca para usted sin compromiso.",
    error: "No pude consultar los vuelos ahora. No se cobró nada. Inténtelo de nuevo o hable con Michel.",
    chosenQ: "Excelente elección. Aquí me detengo.", chosenBody: "Para continuar, usted entra en su cuenta y confirma documento y pago en la pantalla segura — nunca le pido su tarjeta aquí. Si prefiere, Michel lo termina con usted por WhatsApp.",
    google: "Continuar con Google", reconfirm: "Precio por reconfirmar", step: "Paso",
  },
};

const btn = "w-full rounded-[5px] bg-[#0b3d91] px-6 py-5 text-2xl font-black text-white focus:outline focus:outline-4 focus:outline-amber-400 disabled:opacity-40";
const card = "rounded-[5px] border-4 border-slate-900 bg-white p-6 text-slate-950 shadow-xl";

export default function SeniorAssistance() {
  const { language, setLanguage } = useI18n();
  const lang = (["pt", "en", "es"].includes(language) ? language : "pt") as Lang;
  const t = T[lang];
  const [step, setStep] = useState<Step>("consent");
  const [origin, setOrigin] = useState<Place | null>(null);
  const [dest, setDest] = useState<Place | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [date, setDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [oneWay, setOneWay] = useState(false);
  const [pax, setPax] = useState(1);
  const [offers, setOffers] = useState<any[]>([]);
  const [chosen, setChosen] = useState<any>(null);
  const [googleOk, setGoogleOk] = useState(false);

  useEffect(() => {
    fetch("/api/auth/providers", { credentials: "include" })
      .then((r) => r.json()).then((d) => setGoogleOk(!!d?.google)).catch(() => setGoogleOk(false));
  }, []);

  useEffect(() => {
    if ((step !== "origin" && step !== "destination") || query.trim().length < 2) { setResults([]); return; }
    const id = setTimeout(() => {
      fetch(`/api/places/search?query=${encodeURIComponent(query.trim())}`)
        .then((r) => r.json()).then((d) => setResults(Array.isArray(d) ? d.slice(0, 6) : [])).catch(() => setResults([]));
    }, 350);
    return () => clearTimeout(id);
  }, [query, step]);

  const whatsapp = buildWhatsAppHref(buildWhatsAppMessage({
    language: lang, topic: "Senior Assistance",
    details: [
      origin && dest ? `${origin.iataCode} → ${dest.iataCode}` : null,
      date ? `${date}${returnDate && !oneWay ? ` → ${returnDate}` : ""}` : null,
      chosen?.price ? `US$ ${chosen.price} ${t.total}` : null,
    ],
  }));

  async function search() {
    if (!origin || !dest || !date) return;
    setStep("searching");
    try {
      const tripType = oneWay || !returnDate ? "one-way" : "round-trip";
      let url = `/api/flights/search?passengers=${pax}&adults=${pax}&children=0&infants=0&cabinClass=economy&tripType=${tripType}&origin=${origin.iataCode}&destination=${dest.iataCode}&date=${date}`;
      if (tripType === "round-trip") url += `&returnDate=${returnDate}`;
      const res = await fetch(url);
      const payload = await res.json();
      if (!res.ok || payload?.status === "provider_error" || payload?.status === "invalid_query") { setStep("error"); return; }
      const flights = Array.isArray(payload) ? payload : Array.isArray(payload?.offers) ? payload.offers : [];
      setOffers(flights.filter((f: any) => f?.price).sort((a: any, b: any) => parseFloat(a.price) - parseFloat(b.price)).slice(0, 3));
      setStep("offers");
    } catch { setStep("error"); }
  }

  const placePicker = (onPick: (p: Place) => void) => (
    <div>
      <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.typeCity}
        className="w-full rounded-[5px] border-4 border-slate-900 px-5 py-5 text-2xl font-bold text-slate-950" />
      <div className="mt-4 space-y-3">
        {results.map((p) => (
          <button key={p.iataCode} onClick={() => { onPick(p); setQuery(""); }} className={btn + " text-left"}>
            {p.cityName || p.name} ({p.iataCode})
          </button>
        ))}
      </div>
    </div>
  );

  const stepNo = ["consent", "origin", "destination", "dates", "passengers", "offers", "chosen"].indexOf(step) + 1;

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-white">
      <div className="mx-auto max-w-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h1 className="text-3xl font-black">{t.title}</h1>
          <div className="flex gap-2" role="group" aria-label="Language">
            {(["pt", "en", "es"] as Lang[]).map((l) => (
              <button key={l} onClick={() => setLanguage(l)} aria-pressed={lang === l}
                className={`rounded-[5px] px-4 py-3 text-xl font-black ${lang === l ? "bg-amber-400 text-slate-950" : "bg-white text-slate-950"}`}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <section aria-live="polite" className="mb-6 rounded-[5px] border-4 border-amber-400 bg-slate-900 p-6">
          <p className="text-sm font-black uppercase tracking-widest text-amber-300">Mia · {t.step} {Math.max(stepNo, 1)}</p>
          <p className="mt-2 text-2xl font-bold leading-snug">{t.mia}</p>
          {(origin || dest || date) && (
            <p className="mt-3 text-xl font-bold text-amber-200">
              {[origin?.iataCode, dest?.iataCode].filter(Boolean).join(" → ")}{date ? ` · ${date}` : ""}{returnDate && !oneWay ? ` → ${returnDate}` : ""}
            </p>
          )}
        </section>

        <section className={card}>
          {step === "consent" && (<>
            <h2 className="text-3xl font-black">{t.consentQ}</h2>
            <p className="my-5 text-2xl leading-snug">{t.consentBody}</p>
            <button className={btn} onClick={() => setStep("origin")}>{t.agree}</button>
          </>)}
          {step === "origin" && (<>
            <h2 className="mb-5 text-3xl font-black">{t.originQ}</h2>
            {placePicker((p) => { setOrigin(p); setStep("destination"); })}
          </>)}
          {step === "destination" && (<>
            <h2 className="mb-5 text-3xl font-black">{t.destQ}</h2>
            {placePicker((p) => { setDest(p); setStep("dates"); })}
            <button className={btn + " mt-4 bg-slate-700"} onClick={() => setStep("origin")}>{t.back}</button>
          </>)}
          {step === "dates" && (<>
            <h2 className="mb-5 text-3xl font-black">{t.datesQ}</h2>
            <label className="block text-2xl font-bold">{t.depart}
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-2 w-full rounded-[5px] border-4 border-slate-900 px-5 py-5 text-2xl font-bold" /></label>
            {!oneWay && (
              <label className="mt-5 block text-2xl font-bold">{t.returnD}
                <input type="date" value={returnDate} min={date} onChange={(e) => setReturnDate(e.target.value)} className="mt-2 w-full rounded-[5px] border-4 border-slate-900 px-5 py-5 text-2xl font-bold" /></label>
            )}
            <label className="mt-5 flex items-center gap-4 text-2xl font-bold">
              <input type="checkbox" checked={oneWay} onChange={(e) => setOneWay(e.target.checked)} className="h-8 w-8" />{t.oneWay}</label>
            <button className={btn + " mt-6"} disabled={!date} onClick={() => setStep("passengers")}>{t.next}</button>
            <button className={btn + " mt-3 bg-slate-700"} onClick={() => setStep("destination")}>{t.back}</button>
          </>)}
          {step === "passengers" && (<>
            <h2 className="mb-5 text-3xl font-black">{t.paxQ}</h2>
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <button key={n} onClick={() => setPax(n)} aria-pressed={pax === n}
                  className={btn + (pax === n ? " bg-amber-400 !text-slate-950" : "")}>{n} {n === 1 ? t.adult : t.adults}</button>
              ))}
            </div>
            <button className={btn + " mt-6"} onClick={search}>{t.search}</button>
            <button className={btn + " mt-3 bg-slate-700"} onClick={() => setStep("dates")}>{t.back}</button>
          </>)}
          {step === "searching" && <p className="text-3xl font-black" role="status">{t.searching}</p>}
          {step === "offers" && (<>
            <h2 className="mb-5 text-3xl font-black">{offers.length ? t.offersQ : t.noOffers}</h2>
            <div className="space-y-4">
              {offers.map((f, i) => (
                <button key={f.id || i} onClick={() => { setChosen(f); setStep("chosen"); }} className={btn + " text-left"}>
                  <span className="block">{f.airline || f.carrier || ""} {origin?.iataCode} → {dest?.iataCode}</span>
                  <span className="block text-xl font-bold">
                    {f.stops === 0 || f.nonstop ? t.nonstop : `${f.stops ?? ""} ${t.stops}`}
                  </span>
                  <span className="block">US$ {Number(f.price).toFixed(2)} {t.total} · US$ {(Number(f.price) / pax).toFixed(2)} {t.perPerson}</span>
                </button>
              ))}
            </div>
            <button className={btn + " mt-4 bg-slate-700"} onClick={() => setStep("dates")}>{t.back}</button>
          </>)}
          {step === "error" && (<>
            <h2 className="text-3xl font-black">{t.error}</h2>
            <p className="my-5 text-2xl font-bold">{t.reconfirm}</p>
            <button className={btn} onClick={() => setStep("passengers")}>{t.back}</button>
          </>)}
          {step === "chosen" && (<>
            <h2 className="text-3xl font-black">{t.chosenQ}</h2>
            <p className="my-5 text-2xl leading-snug">{t.chosenBody}</p>
            {chosen?.price && <p className="mb-5 text-3xl font-black">US$ {Number(chosen.price).toFixed(2)} {t.total}</p>}
            {googleOk && (
              <button className={btn} onClick={() => { window.location.href = "/api/auth/google"; }}>{t.google}</button>
            )}
          </>)}
        </section>

        <a href={whatsapp} target="_blank" rel="noreferrer"
          className="mt-6 block rounded-[5px] bg-emerald-600 px-6 py-5 text-center text-2xl font-black text-white focus:outline focus:outline-4 focus:outline-amber-400">
          {t.callMichel}
        </a>
      </div>
    </main>
  );
}

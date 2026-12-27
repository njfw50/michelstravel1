import MichelChat from "@/components/MichelChat";
import { useI18n } from "@/lib/i18n";
import { buildWhatsAppHref } from "@/lib/contact";

/**
 * MIA — página separada (ordem do presidente 2026-12-11 23:09 EST):
 * restaurar a MIA ao site como página própria, não balão na tela principal.
 * Textos: Marcos. Aplicação: Marina. Design: Léo.
 */
const COPY = {
  pt: {
    title: "MIA — Michel's Intelligent Assistant",
    subtitle:
      "Atendimento da Michel's Travel, treinado na nossa base de conhecimento. Fale em frases inteiras: origem, destino, datas e quem viaja. Eu confirmo antes de buscar.",
    human: "Falar com humano no WhatsApp",
    footer:
      "A MIA orienta, pesquisa e prepara. Fechamento, reserva e pagamento são humanos ou do fluxo oficial do site. Preço só o reconfirmado para as suas datas, antes de fechar.",
  },
  en: {
    title: "MIA — Michel's Intelligent Assistant",
    subtitle:
      "Michel's Travel service, trained on our knowledge base. Speak in full sentences: origin, destination, dates and who is traveling. I confirm before searching.",
    human: "Talk to a human on WhatsApp",
    footer:
      "MIA guides, searches and prepares. Closing, booking and payment are human or through the site's official flow. Prices only as reconfirmed for your dates, before booking.",
  },
  es: {
    title: "MIA — Michel's Intelligent Assistant",
    subtitle:
      "Atención de Michel's Travel, entrenada en nuestra base de conocimiento. Habla en frases completas: origen, destino, fechas y quién viaja. Confirmo antes de buscar.",
    human: "Hablar con un humano por WhatsApp",
    footer:
      "MIA orienta, busca y prepara. Cierre, reserva y pago son humanos o del flujo oficial del sitio. Precios solo reconfirmados para tus fechas, antes de reservar.",
  },
} as const;


export default function Mia() {
  const { language } = useI18n();
  const copy = COPY[language as keyof typeof COPY] ?? COPY.pt;
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-extrabold text-[#0B1B3A]">{copy.title}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-700">{copy.subtitle}</p>
      <div className="mt-5">
        <MichelChat embedded />
      </div>
      <a
        href={buildWhatsAppHref()}
        target="_blank"
        rel="noreferrer"
        className="mt-4 block text-center text-sm font-semibold text-[#0B1B3A] underline decoration-[#E8B65D] decoration-2 underline-offset-4"
      >
        {copy.human} · (862) 350-1161
      </a>
      <p className="mt-3 text-center text-xs leading-relaxed text-slate-600">{copy.footer}</p>
    </main>
  );
}

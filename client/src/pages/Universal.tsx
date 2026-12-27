import { motion } from "framer-motion";
import { useI18n } from "@/lib/i18n";
import { SEO } from "@/components/SEO";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { CheckCircle2, PhoneCall, Clock, Ticket, BedDouble, Sparkles, Sun, Palmtree } from "lucide-react";
import { buildWhatsAppHref, buildWhatsAppMessage } from "@/lib/contact";
import { Fase2PhotoFigure } from "@/components/Fase2Photo";
import { FASE2_PHOTOS } from "@/data/fase2Photos";
import UniversalTickets from "@/components/UniversalTickets";

// Fase 2 — /universal. Textos: Marcos (11/dez/2026), chaves fase2.universal.*.
// Fotos: Wikimedia Commons verificadas (ver client/src/data/fase2Photos.ts).
// Aventura e Cabana Bay ficam SEM foto — nenhuma foto verificada existe;
// nunca usar foto de outro hotel no lugar. Volcano Bay: só "a confirmar".

// Contraste (ordem do presidente 11/dez/2026): todo Card claro leva
// bg-white + text-slate-900 explícitos — sem isso o Card nasce azul
// (bg-card #0F2057 do tema antigo) com corpo slate-700 a 1,49:1.

const HOTELS = [
  { key: "portofino", photo: "portofino", express: true },
  { key: "hardrock", photo: "hard-rock", express: true },
  { key: "royalpacific", photo: "royal-pacific", express: true },
  { key: "sapphirefalls", photo: "sapphire-falls", express: false },
  { key: "aventura", photo: null, express: false, icon: Sun, gradient: "from-sky-900 to-slate-950" },
  { key: "cabanabay", photo: null, express: false, icon: Palmtree, gradient: "from-teal-900 to-slate-950" },
  { key: "surfside", photo: "endless-summer", captionKey: "fase2.photos.endless-summer-surfside.caption", imgClassName: "w-full h-60 object-cover object-[position:right_center]", express: false },
  { key: "dockside", photo: "endless-summer", captionKey: "fase2.photos.endless-summer-dockside.caption", imgClassName: "w-full h-60 object-cover object-[position:left_center]", express: false },
] as const;

const PARKS = [
  { key: "studios", photo: "usf-gateway" },
  { key: "ioa", photo: "ioa-lighthouse", imgClassName: "w-full h-64 object-cover object-[position:50%_75%]" },
  { key: "epic", photo: "celestial-park" },
  { key: "volcano", photo: "volcano-bay" },
] as const;

// Galeria extra dos parques (fotos verificadas, sem inventar assunto)
const GALLERY = [
  "hogsmeade",
  "hogwarts",
  "velocicoaster",
  "hulk",
  "super-nintendo-world",
  "epic-entrance",
  "citywalk",
  "diagon-alley",
] as const;

export default function Universal() {
  const { t, language } = useI18n();

  const whatsAppHref = buildWhatsAppHref(
    buildWhatsAppMessage({
      language: (language || "pt") as any,
      topic: "Universal Orlando Resort",
      details: [t("fase2.universal.cta")],
    })
  );

  const faqs = [1, 2, 3, 4].map((n) => ({
    q: t(`fase2.universal.faq.q${n}`),
    a: t(`fase2.universal.faq.a${n}`),
  }));

  return (
    <div className="mt-journey min-h-screen">
      <SEO
        title="Universal Orlando Resort | Michels Travel"
        description={t("fase2.universal.hero.subtitle")}
        path="/universal"
        image={FASE2_PHOTOS["hero-globe"].src}
        imageAlt={t("fase2.photos.hero-globe.caption")}
      />

      {/* Hero */}
      <section className="relative pt-20 pb-24 overflow-hidden bg-slate-950 text-white">
        <div className="absolute inset-0">
          <img
            src={FASE2_PHOTOS["hero-globe"].src}
            alt={t("fase2.photos.hero-globe.caption")}
            className="w-full h-full object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/60 to-transparent" />
        </div>
        <div className="container mx-auto px-4 relative z-10">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl">
            <Badge className="bg-amber-500 text-black px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest mb-6">
              Orlando · Flórida
            </Badge>
            <h1 className="text-4xl md:text-6xl font-display font-black tracking-tighter leading-[0.95] mb-6">
              {t("fase2.universal.hero.title")}
            </h1>
            <p className="text-lg md:text-xl text-slate-200 font-medium leading-relaxed max-w-3xl mb-8">
              {t("fase2.universal.hero.subtitle")}
            </p>
            <div className="flex flex-wrap gap-4">
              <a href={whatsAppHref} target="_blank" rel="noreferrer">
                <Button className="rounded-[5px] bg-amber-500 text-black px-6 py-4 w-full sm:w-auto text-sm font-black uppercase tracking-widest hover:bg-amber-600 shadow-xl shadow-amber-500/20">
                  {t("fase2.universal.cta")} <PhoneCall className="ml-2 h-5 w-5" />
                </Button>
              </a>
              <a href="#ingressos">
                <Button variant="outline" className="rounded-[5px] border-2 border-white/70 bg-white/10 text-white px-6 py-4 w-full sm:w-auto text-sm font-black uppercase tracking-widest hover:bg-white hover:text-slate-950">
                  {t("fase2.universal.tickets.anchor")} <Ticket className="ml-2 h-5 w-5" />
                </Button>
              </a>
            </div>
            <p className="mt-4 text-xs text-slate-300">
              <a href={FASE2_PHOTOS["hero-globe"].commons} target="_blank" rel="noreferrer" className="hover:text-white">
                {t("fase2.photos.hero-globe.credit")}
              </a>
            </p>
          </motion.div>
        </div>
      </section>

      {/* Hotéis — introdução + benefícios de todos */}
      <section className="container mx-auto px-4 py-16">
        <h2 className="text-3xl md:text-4xl font-display font-black tracking-tight mb-4">
          {t("fase2.universal.hotels.intro.title")}
        </h2>
        <p className="text-lg text-slate-200 leading-relaxed max-w-4xl mb-10">
          {t("fase2.universal.hotels.intro.text")}
        </p>
        <Card className="mb-12 border-amber-200 bg-amber-50/60 text-slate-900">
          <CardContent className="pt-6">
            <h3 className="text-xl font-bold mb-3 flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-amber-600" />
              {t("fase2.universal.hotels.benefits_all.title")}
            </h3>
            <p className="text-slate-700 leading-relaxed">
              {t("fase2.universal.hotels.benefits_all.text")}
            </p>
          </CardContent>
        </Card>

        {/* Hotéis, hotel por hotel */}
        <div className="grid md:grid-cols-2 gap-6">
          {HOTELS.map((hotel) => {
            const HotelIcon = "icon" in hotel && hotel.icon ? hotel.icon : BedDouble;
            const placeholderGradient = "gradient" in hotel && hotel.gradient ? hotel.gradient : "from-slate-800 to-slate-950";
            return (
            <Card key={hotel.key} className="overflow-hidden flex flex-col bg-white text-slate-900">
              {hotel.photo ? (
                <Fase2PhotoFigure
                  id={hotel.photo}
                  captionKey={"captionKey" in hotel ? hotel.captionKey : undefined}
                  imgClassName={"imgClassName" in hotel ? hotel.imgClassName : "w-full h-60 object-cover"}
                />
              ) : (
                <div className={`w-full h-60 bg-gradient-to-br ${placeholderGradient} flex flex-col items-center justify-center text-white px-6 text-center`}>
                  <HotelIcon className="h-10 w-10 text-amber-500 mb-3" />
                  <span className="text-lg font-bold leading-snug">
                    {t(`fase2.universal.hotels.${hotel.key}.name`)}
                  </span>
                  <span className="text-xs text-slate-200 mt-2">
                    {t(`fase2.universal.hotels.${hotel.key}.category`)}
                  </span>
                </div>
              )}
              <CardContent className="pt-5 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-3 mb-1">
                  <h3 className="text-xl font-bold leading-tight">
                    {t(`fase2.universal.hotels.${hotel.key}.name`)}
                  </h3>
                  {hotel.express && (
                    <Badge className="bg-amber-500 text-black shrink-0 text-[10px] font-black uppercase">
                      <Sparkles className="h-3 w-3 mr-1" /> Express
                    </Badge>
                  )}
                </div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 mb-3">
                  {t(`fase2.universal.hotels.${hotel.key}.category`)}
                </p>
                <p className="text-slate-700 leading-relaxed text-[15px]">
                  {t(`fase2.universal.hotels.${hotel.key}.text`)}
                </p>
              </CardContent>
            </Card>
            );
          })}
        </div>

        {/* Comparador */}
        <Card className="mt-12 border-slate-200 bg-white text-slate-900">
          <CardContent className="pt-6">
            <h3 className="text-2xl font-bold mb-3">{t("fase2.universal.hotels.compare.title")}</h3>
            <p className="text-slate-700 leading-relaxed text-lg mb-6">
              {t("fase2.universal.hotels.compare.text")}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-[15px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600">
                    <th className="py-3 pr-4 font-bold">{t("fase2.universal.hotels.compare.table.hotel")}</th>
                    <th className="py-3 pr-4 font-bold">{t("fase2.universal.hotels.compare.table.category")}</th>
                    <th className="py-3 pr-4 font-bold whitespace-nowrap">{t("fase2.universal.hotels.compare.table.express")}</th>
                    <th className="py-3 font-bold">{t("fase2.universal.hotels.compare.table.profileHeader")}</th>
                  </tr>
                </thead>
                <tbody>
                  {HOTELS.map((hotel) => (
                    <tr key={hotel.key} className="border-b border-slate-100 align-top">
                      <td className="py-3 pr-4 font-bold leading-snug whitespace-nowrap">
                        {t(`fase2.universal.hotels.${hotel.key}.name`)}
                      </td>
                      <td className="py-3 pr-4 text-slate-700 leading-snug">
                        {t(`fase2.universal.hotels.${hotel.key}.category`)}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        {hotel.express ? (
                          <span className="font-bold text-emerald-700">{t("fase2.universal.hotels.compare.table.yes")}</span>
                        ) : (
                          <span className="text-slate-600">{t("fase2.universal.hotels.compare.table.no")}</span>
                        )}
                      </td>
                      <td className="py-3 text-slate-700 leading-snug">
                        {t(`fase2.universal.hotels.compare.table.profile.${hotel.key}`)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Os parques */}
      <section className="bg-slate-50 py-16">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl md:text-4xl font-display font-black tracking-tight mb-10">
            {t("fase2.universal.parks.title")}
          </h2>
          <div className="grid md:grid-cols-2 gap-6 mb-6">
            {PARKS.map((park) => (
              <Card key={park.key} className="overflow-hidden flex flex-col bg-white text-slate-900">
                <Fase2PhotoFigure id={park.photo} imgClassName={"imgClassName" in park ? park.imgClassName : "w-full h-64 object-cover"} />
                <CardContent className="pt-5 flex-1">
                  <h3 className="text-xl font-bold mb-2 flex items-center gap-2">
                    {park.key === "volcano" && <Clock className="h-5 w-5 text-amber-600 shrink-0" />}
                    {t(`fase2.universal.parks.${park.key}.title`)}
                  </h3>
                  <p className="text-slate-700 leading-relaxed text-[15px]">
                    {t(`fase2.universal.parks.${park.key}.text`)}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
          {/* Galeria dos parques */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {GALLERY.map((id) => (
              <Card key={id} className="overflow-hidden bg-white text-slate-900">
                <Fase2PhotoFigure id={id} imgClassName="w-full h-52 object-cover" />
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Como montamos o pacote */}
      <section className="container mx-auto px-4 py-16">
        <Card className="border-slate-900 bg-slate-950 text-white overflow-hidden">
          <CardContent className="pt-8 pb-8">
            <h2 className="text-3xl font-display font-black tracking-tight mb-4 flex items-center gap-3">
              <Ticket className="h-8 w-8 text-amber-500 shrink-0" />
              {t("fase2.universal.package.title")}
            </h2>
            <p className="text-slate-300 leading-relaxed text-lg max-w-4xl">
              {t("fase2.universal.package.text")}
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Ingressos — conferência e seleção (emissão do presidente) */}
      <UniversalTickets />

      {/* FAQ */}
      <section className="container mx-auto px-4 pb-16">
        <h2 className="text-3xl font-display font-black tracking-tight mb-6">FAQ</h2>
        <Accordion type="single" collapsible className="w-full max-w-4xl">
          {faqs.map((faq, i) => (
            <AccordionItem key={i} value={`faq-${i}`}>
              <AccordionTrigger className="gap-3 pr-1 text-left text-lg font-semibold leading-snug text-white"><span>{faq.q}</span>{" "}</AccordionTrigger>
              <AccordionContent className="pt-1 text-slate-200 leading-relaxed text-[15px]">
                {faq.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* CTA */}
      <section className="mt-cta-section py-14">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl md:text-4xl font-display font-black tracking-tight text-black mb-3">
            {t("fase2.universal.cta")}
          </h2>
          <p className="text-black/80 text-lg font-medium max-w-2xl mx-auto mb-8">
            {t("fase2.universal.subtitle")}
          </p>
          <a href={whatsAppHref} target="_blank" rel="noreferrer">
            <Button className="rounded-[5px] bg-black text-white px-8 py-4 text-sm font-black uppercase tracking-widest hover:bg-slate-900 shadow-xl">
              {t("fase2.universal.cta")} <PhoneCall className="ml-2 h-5 w-5" />
            </Button>
          </a>
        </div>
      </section>
    </div>
  );
}
